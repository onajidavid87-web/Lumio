"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { MarketAsset, MarketPair } from "@/lib/markets";
import {
  TESTNET_EXPLORER_URL,
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import {
  SwapAssetOption,
  SwapRouteQuote,
  buildSwapStrictSendXdr,
  computeMinimumReceived,
  extractSwapErrorMessage,
  findStrictSendRoute,
  getAvailableBalanceForAsset,
  hasTrustlineForAsset,
} from "@/lib/swap";
import { buildLimitOfferXdr, extractTradeErrorMessage } from "@/lib/trade";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

interface TradeFormProps {
  pair: MarketPair;
  price: string;
  onPriceChange: (value: string) => void;
  onOrderSubmitted: () => Promise<void>;
}

type OrderStage = "idle" | "building" | "signing" | "submitting";
const MARKET_SLIPPAGE_PCT = 1;

function toSwapOption(asset: MarketAsset): SwapAssetOption {
  return {
    id: asset.isNative ? "native" : `${asset.code}:${asset.issuer}`,
    code: asset.code,
    name: asset.name,
    issuer: asset.issuer,
    isNative: asset.isNative,
  };
}

export function TradeForm({
  pair,
  price,
  onPriceChange,
  onOrderSubmitted,
}: TradeFormProps) {
  const {
    address,
    isConnected,
    isConnecting,
    network,
    snapshot,
    connect,
    refreshBalances,
  } = useWallet();

  const [orderType, setOrderType] = useState<"limit" | "market">("limit");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amountInput, setAmountInput] = useState<string>("50");
  const [stage, setStage] = useState<OrderStage>("idle");
  const [addingCode, setAddingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(null));
  const [success, setSuccess] = useState<{
    text: string;
    hash: string;
  } | null>(null);

  // Live market route quote when orderType === "market"
  const [marketQuote, setMarketQuote] = useState<SwapRouteQuote | null>(null);
  const [isQuotingMarket, setIsQuotingMarket] = useState<boolean>(false);
  const [marketQuoteChecked, setMarketQuoteChecked] = useState<boolean>(false);

  const baseOpt = useMemo(() => toSwapOption(pair.base), [pair.base]);
  const counterOpt = useMemo(() => toSwapOption(pair.counter), [pair.counter]);

  // For market orders: Buy spends counter -> receives base; Sell spends base -> receives counter
  const marketSendOpt = side === "buy" ? counterOpt : baseOpt;
  const marketReceiveOpt = side === "buy" ? baseOpt : counterOpt;

  const availableBase = useMemo(
    () => getAvailableBalanceForAsset(snapshot, baseOpt),
    [snapshot, baseOpt]
  );
  const availableCounter = useMemo(
    () => getAvailableBalanceForAsset(snapshot, counterOpt),
    [snapshot, counterOpt]
  );

  const missingTrustAssets = useMemo(() => {
    if (!isConnected || !snapshot?.isFunded) return [] as MarketAsset[];
    const missing: MarketAsset[] = [];
    if (!hasTrustlineForAsset(snapshot, baseOpt)) missing.push(pair.base);
    if (!hasTrustlineForAsset(snapshot, counterOpt)) missing.push(pair.counter);
    return missing;
  }, [isConnected, snapshot, baseOpt, counterOpt, pair.base, pair.counter]);

  const numericPrice = Number(price);
  const numericAmount = Number(amountInput);

  const validLimitInputs =
    Number.isFinite(numericPrice) &&
    numericPrice > 0 &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0;

  const validMarketInput = Number.isFinite(numericAmount) && numericAmount > 0;

  // Debounced Horizon route quote in Market mode
  useEffect(() => {
    if (orderType !== "market" || !validMarketInput) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsQuotingMarket(true);
      try {
        const res = await findStrictSendRoute({
          sourceAsset: marketSendOpt,
          sourceAmount: amountInput,
          destAsset: marketReceiveOpt,
        });
        if (!cancelled) {
          setMarketQuote(res);
          setMarketQuoteChecked(true);
        }
      } catch {
        if (!cancelled) {
          setMarketQuote(null);
          setMarketQuoteChecked(true);
        }
      } finally {
        if (!cancelled) setIsQuotingMarket(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orderType, validMarketInput, amountInput, marketSendOpt, marketReceiveOpt]);

  const activeMarketQuote =
    orderType === "market" && validMarketInput ? marketQuote : null;

  const marketMinReceived = useMemo(() => {
    if (!activeMarketQuote) return null;
    return computeMinimumReceived(
      activeMarketQuote.destinationAmount,
      MARKET_SLIPPAGE_PCT
    );
  }, [activeMarketQuote]);

  const totalCounter = validLimitInputs ? numericPrice * numericAmount : 0;

  const isLowBalance = useMemo(() => {
    if (!isConnected || !snapshot?.isFunded) return false;
    if (orderType === "limit") {
      if (!validLimitInputs) return false;
      if (side === "buy") {
        return availableCounter === null || totalCounter > availableCounter;
      }
      return availableBase === null || numericAmount > availableBase;
    } else {
      if (!validMarketInput) return false;
      const spendAvail = side === "buy" ? availableCounter : availableBase;
      return spendAvail === null || numericAmount > spendAvail;
    }
  }, [
    isConnected,
    snapshot,
    orderType,
    validLimitInputs,
    validMarketInput,
    side,
    availableCounter,
    availableBase,
    totalCounter,
    numericAmount,
  ]);

  const handlePercent = (pct: number) => {
    if (orderType === "market") {
      const avail = side === "buy" ? availableCounter : availableBase;
      const isNativeSpend =
        side === "buy" ? pair.counter.isNative : pair.base.isNative;
      if (!avail || avail <= 0) return;
      const safe = Math.max(0, avail - (isNativeSpend ? 0.05 : 0)) * pct;
      setAmountInput(safe > 0 ? safe.toFixed(4).replace(/\.?0+$/, "") : "");
      return;
    }

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return;
    if (side === "buy") {
      if (!availableCounter || availableCounter <= 0) return;
      const reserveBuffer = pair.counter.isNative ? 0.6 : 0;
      const budget = Math.max(0, availableCounter - reserveBuffer) * pct;
      const qty = budget / numericPrice;
      setAmountInput(qty > 0 ? qty.toFixed(2).replace(/\.?0+$/, "") : "");
    } else {
      if (!availableBase || availableBase <= 0) return;
      const qty = availableBase * pct;
      setAmountInput(qty > 0 ? qty.toFixed(2).replace(/\.?0+$/, "") : "");
    }
  };

  const handleAddMissingAsset = async (asset: MarketAsset) => {
    if (!address || !asset.issuer) return;
    setAddingCode(asset.code);
    setError(null);
    try {
      const unsignedXdr = await buildChangeTrustXdr({
        accountAddress: address,
        assetCode: asset.code,
        issuer: asset.issuer,
      });
      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(unsignedXdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }
      await submitSignedXdr(signedXdr);
      await refreshBalances();
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setAddingCode(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;

    setError(null);
    setSuccess(null);

    try {
      setStage("building");
      let unsignedXdr: string;

      if (orderType === "limit") {
        if (!validLimitInputs) return;
        unsignedXdr = await buildLimitOfferXdr({
          accountAddress: address,
          pair,
          side,
          price,
          amountBase: amountInput,
        });
      } else {
        if (!activeMarketQuote || !marketMinReceived) return;
        unsignedXdr = await buildSwapStrictSendXdr({
          accountAddress: address,
          sourceAsset: marketSendOpt,
          sendAmount: amountInput,
          destAsset: marketReceiveOpt,
          destMin: marketMinReceived,
          path: activeMarketQuote.path,
        });
      }

      setStage("signing");
      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(unsignedXdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      setStage("submitting");
      const result = await submitSignedXdr(signedXdr);
      await Promise.all([refreshBalances(), onOrderSubmitted()]);

      if (orderType === "limit") {
        setSuccess({
          text: `Limit ${side} placed: ${formatStellarAmount(amountInput)} ${pair.base.code} at ${numericPrice.toFixed(4)} ${pair.counter.code}`,
          hash: result.hash,
        });
      } else if (activeMarketQuote) {
        setSuccess({
          text: `Market ${side} filled: ${formatStellarAmount(amountInput)} ${marketSendOpt.code} → ${formatStellarAmount(activeMarketQuote.destinationAmount)} ${marketReceiveOpt.code}`,
          hash: result.hash,
        });
      }
    } catch (err) {
      setError(
        orderType === "market"
          ? extractSwapErrorMessage(err)
          : extractTradeErrorMessage(err)
      );
    } finally {
      setStage("idle");
    }
  };

  const isBusy = stage !== "idle" || addingCode !== null;
  const noMarketRoute =
    orderType === "market" &&
    validMarketInput &&
    !isQuotingMarket &&
    marketQuoteChecked &&
    !activeMarketQuote;

  const canSubmit =
    isConnected &&
    Boolean(snapshot?.isFunded) &&
    missingTrustAssets.length === 0 &&
    !isLowBalance &&
    !isBusy &&
    (orderType === "limit"
      ? validLimitInputs
      : validMarketInput && Boolean(activeMarketQuote) && !isQuotingMarket);

  const loadingText =
    stage === "building"
      ? orderType === "limit"
        ? "Preparing limit offer..."
        : "Preparing market order..."
      : stage === "signing"
        ? "Approve in your wallet..."
        : stage === "submitting"
          ? `Confirming on ${network === "mainnet" ? "Mainnet" : "Testnet"}...`
          : "";

  const spendLabel =
    orderType === "market"
      ? side === "buy"
        ? `Spend (${pair.counter.code})`
        : `Sell (${pair.base.code})`
      : "Amount";
  const spendUnit =
    orderType === "market"
      ? side === "buy"
        ? pair.counter.code
        : pair.base.code
      : pair.base.code;

  return (
    <section className="fintech-card rounded-3xl p-5">
      {/* Limit / Market mode switch */}
      <div className="mb-3 flex items-center justify-between">
        <div className="inline-flex rounded-full border border-white/[0.08] bg-[#0D0F16] p-0.5">
          {(["limit", "market"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setOrderType(mode);
                setError(null);
                setSuccess(null);
                setMarketQuote(null);
                setMarketQuoteChecked(false);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                orderType === mode
                  ? "bg-white/[0.12] text-[#F8FAFC]"
                  : "text-[#8E95A9] hover:text-[#F8FAFC]"
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        {orderType === "market" && (
          <span className="text-[11px] text-[#8E95A9]">
            {MARKET_SLIPPAGE_PCT}% max slippage
          </span>
        )}
      </div>

      {/* Buy / Sell tabs */}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-[#0D0F16] p-1">
        <button
          type="button"
          onClick={() => {
            setSide("buy");
            setError(null);
            setSuccess(null);
            setMarketQuote(null);
            setMarketQuoteChecked(false);
          }}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            side === "buy"
              ? "bg-[#10B981] text-[#041B11]"
              : "text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          Buy {pair.base.code}
        </button>
        <button
          type="button"
          onClick={() => {
            setSide("sell");
            setError(null);
            setSuccess(null);
            setMarketQuote(null);
            setMarketQuoteChecked(false);
          }}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            side === "sell"
              ? "bg-red-500 text-white"
              : "text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          Sell {pair.base.code}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {orderType === "limit" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#8E95A9]">
              <label htmlFor="limit-price">Limit price</label>
              <span>
                {pair.counter.code} per {pair.base.code}
              </span>
            </div>
            <input
              id="limit-price"
              type="text"
              inputMode="decimal"
              value={price}
              onChange={(e) => onPriceChange(e.target.value)}
              placeholder="0.2000"
              required
              className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 font-mono text-sm font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none tabular-nums"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8E95A9]">
            <label htmlFor="order-amount">{spendLabel}</label>
            {isConnected && snapshot?.isFunded && (
              <span className="tabular-nums">
                Available:{" "}
                {side === "buy"
                  ? `${formatStellarAmount(String(availableCounter ?? 0))} ${pair.counter.code}`
                  : `${formatStellarAmount(String(availableBase ?? 0))} ${pair.base.code}`}
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id="order-amount"
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setError(null);
                setSuccess(null);
              }}
              placeholder="0.00"
              required
              className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 pr-16 font-mono text-sm font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none tabular-nums"
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#8E95A9]">
              {spendUnit}
            </span>
          </div>

          {isConnected && snapshot?.isFunded && (
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {[0.25, 0.5, 0.75, 1].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => handlePercent(pct)}
                  className="rounded-lg bg-[#1A1D28] py-1 text-[11px] font-medium text-[#8E95A9] transition hover:text-[#F8FAFC]"
                >
                  {pct === 1 ? "Max" : `${pct * 100}%`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Summary box */}
        {orderType === "limit" ? (
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-[#0D0F16] px-4 py-3 text-xs">
            <span className="text-[#8E95A9]">Total</span>
            <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
              {totalCounter > 0
                ? formatStellarAmount(totalCounter.toFixed(4))
                : "0.00"}{" "}
              {pair.counter.code}
            </span>
          </div>
        ) : (
          <div className="space-y-1.5 rounded-2xl border border-white/[0.07] bg-[#0D0F16] px-4 py-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8E95A9]">Estimated receive</span>
              <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                {isQuotingMarket ? (
                  <span className="inline-flex items-center gap-1 text-[#8E95A9]">
                    <Loader2 className="h-3 w-3 animate-spin text-[#10B981]" />
                    Quoting...
                  </span>
                ) : activeMarketQuote ? (
                  `${formatStellarAmount(activeMarketQuote.destinationAmount)} ${marketReceiveOpt.code}`
                ) : (
                  "—"
                )}
              </span>
            </div>
            {marketMinReceived && (
              <div className="flex items-center justify-between text-[11px] text-[#8E95A9]">
                <span>Min received</span>
                <span className="font-mono tabular-nums">
                  {formatStellarAmount(marketMinReceived)}{" "}
                  {marketReceiveOpt.code}
                </span>
              </div>
            )}
          </div>
        )}

        {noMarketRoute && (
          <div className="flex items-start gap-2 rounded-2xl border border-white/[0.08] bg-[#1A1D28] px-3.5 py-2.5 text-xs text-[#CBD5E1]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8E95A9]" />
            <span>
              No instant market liquidity for this size. Switch to Limit to
              place a resting offer.
            </span>
          </div>
        )}

        {missingTrustAssets.map((asset) => (
          <div
            key={`${asset.code}-${asset.issuer}`}
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]"
          >
            <span>Add {asset.code} before trading.</span>
            <button
              type="button"
              onClick={() => handleAddMissingAsset(asset)}
              disabled={addingCode !== null}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#10B981] px-3 py-1 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
            >
              {addingCode === asset.code ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Plus className="h-3 w-3" />
              )}
              Add {asset.code}
            </button>
          </div>
        ))}

        {isLowBalance && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>
              Not enough {side === "buy" ? pair.counter.code : pair.base.code}{" "}
              balance for this order.
            </span>
          </div>
        )}

        {stage !== "idle" && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#10B981]" />
            <span>{loadingText}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
              <span>{success.text}</span>
            </div>
            <a
              href={`${TESTNET_EXPLORER_URL}/tx/${success.hash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#34D399] hover:underline"
            >
              Receipt
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {!isConnected ? (
          <button
            type="button"
            onClick={connect}
            disabled={isConnecting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
          >
            <Wallet className="h-4 w-4" />
            {isConnecting ? "Connecting..." : "Connect wallet"}
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSubmit}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280] ${
              side === "buy"
                ? "bg-[#10B981] text-[#041B11] hover:bg-[#34D399]"
                : "bg-red-500 text-white hover:bg-red-400"
            }`}
          >
            {stage !== "idle" && <Loader2 className="h-4 w-4 animate-spin" />}
            {orderType === "limit"
              ? side === "buy"
                ? "Place buy offer"
                : "Place sell offer"
              : side === "buy"
                ? `Market buy ${pair.base.code}`
                : `Market sell ${pair.base.code}`}
          </button>
        )}
      </form>
    </section>
  );
}
