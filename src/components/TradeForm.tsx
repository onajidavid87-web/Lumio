"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import {
  TESTNET_EXPLORER_URL,
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import {
  LUM_TESTNET_OPTION,
  NATIVE_XLM_OPTION,
  getAvailableBalanceForAsset,
  hasTrustlineForAsset,
} from "@/lib/swap";
import {
  TRADE_BASE_CODE,
  TRADE_BASE_ISSUER,
  buildLimitOfferXdr,
  extractTradeErrorMessage,
} from "@/lib/trade";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

interface TradeFormProps {
  price: string;
  onPriceChange: (value: string) => void;
  onOrderSubmitted: () => Promise<void>;
}

type OrderStage = "idle" | "building" | "signing" | "submitting";

export function TradeForm({
  price,
  onPriceChange,
  onOrderSubmitted,
}: TradeFormProps) {
  const {
    address,
    isConnected,
    isConnecting,
    snapshot,
    connect,
    refreshBalances,
  } = useWallet();

  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amountLum, setAmountLum] = useState<string>("50");
  const [stage, setStage] = useState<OrderStage>("idle");
  const [isAddingLum, setIsAddingLum] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    text: string;
    hash: string;
  } | null>(null);

  const availableXlm = useMemo(
    () => getAvailableBalanceForAsset(snapshot, NATIVE_XLM_OPTION),
    [snapshot]
  );
  const availableLum = useMemo(
    () => getAvailableBalanceForAsset(snapshot, LUM_TESTNET_OPTION),
    [snapshot]
  );

  const missingLumTrustline = useMemo(() => {
    if (!isConnected || !snapshot?.isFunded) return false;
    return !hasTrustlineForAsset(snapshot, LUM_TESTNET_OPTION);
  }, [isConnected, snapshot]);

  const numericPrice = Number(price);
  const numericAmount = Number(amountLum);
  const validInputs =
    Number.isFinite(numericPrice) &&
    numericPrice > 0 &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0;

  const totalXlm = validInputs ? numericPrice * numericAmount : 0;

  const isLowBalance = useMemo(() => {
    if (!isConnected || !snapshot?.isFunded || !validInputs) return false;
    if (side === "buy") {
      return availableXlm === null || totalXlm > availableXlm;
    }
    return availableLum === null || numericAmount > availableLum;
  }, [
    isConnected,
    snapshot,
    validInputs,
    side,
    availableXlm,
    availableLum,
    totalXlm,
    numericAmount,
  ]);

  const handlePercent = (pct: number) => {
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) return;
    if (side === "buy") {
      if (!availableXlm || availableXlm <= 0) return;
      const budget = Math.max(0, availableXlm - 0.6) * pct;
      const qty = budget / numericPrice;
      setAmountLum(qty > 0 ? qty.toFixed(2).replace(/\.?0+$/, "") : "");
    } else {
      if (!availableLum || availableLum <= 0) return;
      const qty = availableLum * pct;
      setAmountLum(qty > 0 ? qty.toFixed(2).replace(/\.?0+$/, "") : "");
    }
  };

  const handleAddLum = async () => {
    if (!address) return;
    setIsAddingLum(true);
    setError(null);
    try {
      const unsignedXdr = await buildChangeTrustXdr({
        accountAddress: address,
        assetCode: TRADE_BASE_CODE,
        issuer: TRADE_BASE_ISSUER,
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
      setIsAddingLum(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !validInputs) return;

    setError(null);
    setSuccess(null);

    try {
      setStage("building");
      const unsignedXdr = await buildLimitOfferXdr({
        accountAddress: address,
        side,
        price,
        amountLum,
      });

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
      setSuccess({
        text: `Limit ${side} placed: ${formatStellarAmount(amountLum)} ${TRADE_BASE_CODE} at ${numericPrice.toFixed(4)} XLM`,
        hash: result.hash,
      });
    } catch (err) {
      setError(extractTradeErrorMessage(err));
    } finally {
      setStage("idle");
    }
  };

  const isBusy = stage !== "idle" || isAddingLum;
  const canSubmit =
    isConnected &&
    Boolean(snapshot?.isFunded) &&
    validInputs &&
    !missingLumTrustline &&
    !isLowBalance &&
    !isBusy;

  const loadingText =
    stage === "building"
      ? "Preparing limit offer..."
      : stage === "signing"
        ? "Approve offer in your wallet..."
        : stage === "submitting"
          ? "Submitting offer to Testnet..."
          : "";

  return (
    <section className="fintech-card rounded-3xl p-5">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-[#0D0F16] p-1">
        <button
          type="button"
          onClick={() => {
            setSide("buy");
            setError(null);
            setSuccess(null);
          }}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            side === "buy"
              ? "bg-[#10B981] text-[#041B11]"
              : "text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          Buy {TRADE_BASE_CODE}
        </button>
        <button
          type="button"
          onClick={() => {
            setSide("sell");
            setError(null);
            setSuccess(null);
          }}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            side === "sell"
              ? "bg-red-500 text-white"
              : "text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          Sell {TRADE_BASE_CODE}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8E95A9]">
            <label htmlFor="limit-price">Limit price</label>
            <span>XLM per {TRADE_BASE_CODE}</span>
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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8E95A9]">
            <label htmlFor="limit-amount">Amount</label>
            {isConnected && snapshot?.isFunded && (
              <span className="tabular-nums">
                Available:{" "}
                {side === "buy"
                  ? `${formatStellarAmount(String(availableXlm ?? 0))} XLM`
                  : `${formatStellarAmount(String(availableLum ?? 0))} ${TRADE_BASE_CODE}`}
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id="limit-amount"
              type="text"
              inputMode="decimal"
              value={amountLum}
              onChange={(e) => setAmountLum(e.target.value)}
              placeholder="0.00"
              required
              className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 pr-16 font-mono text-sm font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none tabular-nums"
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#8E95A9]">
              {TRADE_BASE_CODE}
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

        <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-[#0D0F16] px-4 py-3 text-xs">
          <span className="text-[#8E95A9]">Total</span>
          <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
            {totalXlm > 0 ? formatStellarAmount(totalXlm.toFixed(4)) : "0.00"}{" "}
            XLM
          </span>
        </div>

        {missingLumTrustline && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
            <span>Add {TRADE_BASE_CODE} before trading.</span>
            <button
              type="button"
              onClick={handleAddLum}
              disabled={isAddingLum}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#10B981] px-3 py-1 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
            >
              {isAddingLum ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Plus className="h-3 w-3" />
              )}
              Add {TRADE_BASE_CODE}
            </button>
          </div>
        )}

        {isLowBalance && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>
              Not enough {side === "buy" ? "XLM" : TRADE_BASE_CODE} balance for
              this offer.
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
            {side === "buy"
              ? `Place buy offer`
              : `Place sell offer`}
          </button>
        )}
      </form>
    </section>
  );
}
