"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  Plus,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { TokenBadge, TokenSelectModal } from "@/components/TokenSelectModal";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { getExplorerUrl } from "@/lib/network";
import {
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import {
  LUM_TESTNET_OPTION,
  NATIVE_XLM_OPTION,
  SwapDirectionMode,
  SwapRouteQuote,
  USDC_MAINNET_OPTION,
  buildSwapAssetOptions,
  buildSwapStrictReceiveXdr,
  buildSwapStrictSendXdr,
  computeMaximumSent,
  computeMinimumReceived,
  extractSwapErrorMessage,
  findStrictReceiveRoute,
  findStrictSendRoute,
  getAvailableBalanceForAsset,
  hasTrustlineForAsset,
} from "@/lib/swap";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

const SLIPPAGE_PRESETS = [0.5, 1, 2];

type SwapStage = "idle" | "building" | "signing" | "submitting";

export function SwapCard() {
  const {
    address,
    isConnected,
    isConnecting,
    network,
    snapshot,
    connect,
    refreshBalances,
  } = useWallet();

  const assetOptions = useMemo(
    () => buildSwapAssetOptions(snapshot, network),
    [snapshot, network]
  );

  const defaultToOption =
    network === "mainnet" ? USDC_MAINNET_OPTION : LUM_TESTNET_OPTION;

  const { toast } = useToast();
  const [tokenPickerSide, setTokenPickerSide] = useState<"from" | "to" | null>(
    null
  );

  const [fromId, setFromId] = useState<string>(NATIVE_XLM_OPTION.id);
  const [toId, setToId] = useState<string>(defaultToOption.id);
  const [mode, setMode] = useState<SwapDirectionMode>("strict-send");
  const [sendInput, setSendInput] = useState<string>("10");
  const [receiveInput, setReceiveInput] = useState<string>("");
  const [slippage, setSlippage] = useState<number>(1);
  const [customSlippage, setCustomSlippage] = useState<string>("");
  const [showSlippage, setShowSlippage] = useState<boolean>(false);

  const [quote, setQuote] = useState<SwapRouteQuote | null>(null);
  const [isQuoting, setIsQuoting] = useState<boolean>(false);
  const [quoteChecked, setQuoteChecked] = useState<boolean>(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  useAutoDismiss(quoteError, () => setQuoteError(null));

  const [stage, setStage] = useState<SwapStage>("idle");
  const [isAddingAsset, setIsAddingAsset] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  useAutoDismiss(actionError, () => setActionError(null));
  const [swapSuccess, setSwapSuccess] = useState<{
    sentAmount: string;
    fromCode: string;
    receivedAmount: string;
    toCode: string;
    hash: string;
  } | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      setFromId(NATIVE_XLM_OPTION.id);
      setToId(
        network === "mainnet" ? USDC_MAINNET_OPTION.id : LUM_TESTNET_OPTION.id
      );
      setQuote(null);
      setQuoteChecked(false);
      setQuoteError(null);
      setSwapSuccess(null);
    });
  }, [network]);

  const fromAsset = useMemo(
    () => assetOptions.find((a) => a.id === fromId) ?? NATIVE_XLM_OPTION,
    [assetOptions, fromId]
  );
  const toAsset = useMemo(
    () => assetOptions.find((a) => a.id === toId) ?? defaultToOption,
    [assetOptions, toId, defaultToOption]
  );

  const availableFrom = useMemo(
    () => getAvailableBalanceForAsset(snapshot, fromAsset),
    [snapshot, fromAsset]
  );
  const availableTo = useMemo(
    () => getAvailableBalanceForAsset(snapshot, toAsset),
    [snapshot, toAsset]
  );

  const activeInputStr = mode === "strict-send" ? sendInput : receiveInput;
  const activeNumeric = Number(activeInputStr);
  const hasValidAmount = Number.isFinite(activeNumeric) && activeNumeric > 0;

  // Debounced Horizon path-finding (supports both strict-send and strict-receive)
  useEffect(() => {
    if (!hasValidAmount || fromAsset.id === toAsset.id) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsQuoting(true);
      setQuoteError(null);
      try {
        const result =
          mode === "strict-send"
            ? await findStrictSendRoute({
                sourceAsset: fromAsset,
                sourceAmount: sendInput,
                destAsset: toAsset,
              })
            : await findStrictReceiveRoute({
                sourceAsset: fromAsset,
                destAsset: toAsset,
                destAmount: receiveInput,
              });
        if (cancelled) return;
        setQuote(result);
        setQuoteChecked(true);
      } catch (err) {
        if (cancelled) return;
        setQuote(null);
        setQuoteChecked(true);
        setQuoteError(extractSwapErrorMessage(err));
      } finally {
        if (!cancelled) setIsQuoting(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, sendInput, receiveInput, hasValidAmount, fromAsset, toAsset]);

  const activeQuote =
    hasValidAmount && fromAsset.id !== toAsset.id ? quote : null;

  const minReceived = useMemo(() => {
    if (!activeQuote || activeQuote.mode !== "strict-send") return null;
    return computeMinimumReceived(activeQuote.destinationAmount, slippage);
  }, [activeQuote, slippage]);

  const maxSent = useMemo(() => {
    if (!activeQuote || activeQuote.mode !== "strict-receive") return null;
    return computeMaximumSent(activeQuote.sourceAmount, slippage);
  }, [activeQuote, slippage]);

  const requiredFromAmount = useMemo(() => {
    if (mode === "strict-send") return Number(sendInput) || 0;
    if (maxSent) return Number(maxSent) || 0;
    if (activeQuote) return Number(activeQuote.sourceAmount) || 0;
    return 0;
  }, [mode, sendInput, maxSent, activeQuote]);

  const isLowBalance = useMemo(() => {
    if (!isConnected || !snapshot?.isFunded || requiredFromAmount <= 0) {
      return false;
    }
    if (availableFrom === null) return true;
    return requiredFromAmount > availableFrom;
  }, [isConnected, snapshot, requiredFromAmount, availableFrom]);

  const isMissingTrustline = useMemo(() => {
    if (!isConnected || !snapshot?.isFunded) return false;
    return !hasTrustlineForAsset(snapshot, toAsset);
  }, [isConnected, snapshot, toAsset]);

  const priceImpact = activeQuote?.priceImpactPercent ?? null;
  const highPriceImpact = priceImpact !== null && priceImpact >= 5;
  const moderatePriceImpact =
    priceImpact !== null && priceImpact >= 1 && priceImpact < 5;

  const handleFlip = () => {
    setFromId(toId);
    setToId(fromId);
    setMode("strict-send");
    setQuote(null);
    setQuoteChecked(false);
    setActionError(null);
    setSwapSuccess(null);
  };

  const handleSelectFrom = (nextId: string) => {
    if (nextId === toId) setToId(fromId);
    setFromId(nextId);
    setQuote(null);
    setQuoteChecked(false);
    setActionError(null);
  };

  const handleSelectTo = (nextId: string) => {
    if (nextId === fromId) setFromId(toId);
    setToId(nextId);
    setQuote(null);
    setQuoteChecked(false);
    setActionError(null);
  };

  const handleMax = () => {
    if (availableFrom === null || availableFrom <= 0) return;
    const safeMax = fromAsset.isNative
      ? Math.max(0, availableFrom - 0.01)
      : availableFrom;
    setMode("strict-send");
    setSendInput(safeMax.toFixed(4).replace(/\.?0+$/, ""));
  };

  const handleSlippageInput = (value: string) => {
    setCustomSlippage(value);
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 25) {
      setSlippage(parsed);
    }
  };

  const handleAddMissingAsset = async () => {
    if (!address || !toAsset.issuer) return;
    setIsAddingAsset(true);
    setActionError(null);
    try {
      const unsignedXdr = await buildChangeTrustXdr({
        accountAddress: address,
        assetCode: toAsset.code,
        issuer: toAsset.issuer,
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
      const msg = extractStellarErrorMessage(err);
      if (
        msg.toLowerCase().includes("reject") ||
        msg.toLowerCase().includes("cancel") ||
        msg.toLowerCase().includes("declin")
      ) {
        setActionError(
          `Signature rejected in your wallet. ${toAsset.code} was not added.`
        );
      } else {
        setActionError(msg);
      }
    } finally {
      setIsAddingAsset(false);
    }
  };

  const handleSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !activeQuote) return;

    setActionError(null);
    setSwapSuccess(null);

    try {
      setStage("building");
      let unsignedXdr: string;

      if (activeQuote.mode === "strict-send") {
        if (!minReceived) return;
        unsignedXdr = await buildSwapStrictSendXdr({
          accountAddress: address,
          sourceAsset: fromAsset,
          sendAmount: sendInput,
          destAsset: toAsset,
          destMin: minReceived,
          path: activeQuote.path,
        });
      } else {
        if (!maxSent) return;
        unsignedXdr = await buildSwapStrictReceiveXdr({
          accountAddress: address,
          sourceAsset: fromAsset,
          sendMax: maxSent,
          destAsset: toAsset,
          destAmount: receiveInput,
          path: activeQuote.path,
        });
      }

      setStage("signing");
      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(unsignedXdr, address);
      } catch (kitErr) {
        const parsed = await parseKitError(kitErr);
        throw new Error(
          parsed.toLowerCase().includes("reject") ||
            parsed.toLowerCase().includes("cancel") ||
            parsed.toLowerCase().includes("declin")
            ? "Signature rejected in your wallet. No swap was submitted."
            : parsed
        );
      }

      setStage("submitting");
      const result = await submitSignedXdr(signedXdr);
      await refreshBalances();
      toast(
        `Swapped ${formatStellarAmount(activeQuote.sourceAmount)} ${fromAsset.code} → ${toAsset.code}`,
        "success"
      );
      setSwapSuccess({
        sentAmount: formatStellarAmount(activeQuote.sourceAmount),
        fromCode: fromAsset.code,
        receivedAmount: formatStellarAmount(activeQuote.destinationAmount),
        toCode: toAsset.code,
        hash: result.hash,
      });
    } catch (err) {
      setActionError(extractSwapErrorMessage(err));
    } finally {
      setStage("idle");
    }
  };

  const isBusy = stage !== "idle" || isAddingAsset;
  const noRouteFound =
    hasValidAmount && !isQuoting && quoteChecked && !activeQuote && !quoteError;

  const canSwap =
    isConnected &&
    Boolean(snapshot?.isFunded) &&
    hasValidAmount &&
    Boolean(activeQuote) &&
    !isQuoting &&
    !isLowBalance &&
    !isMissingTrustline &&
    !isBusy;

  const stageMessage = (() => {
    switch (stage) {
      case "building":
        return "Preparing your swap...";
      case "signing":
        return "Approve this swap in your wallet...";
      case "submitting":
        return `Confirming swap on ${network === "mainnet" ? "Mainnet" : "Testnet"}...`;
      default:
        return "";
    }
  })();

  const displayedPayValue =
    mode === "strict-send"
      ? sendInput
      : activeQuote
        ? Number(activeQuote.sourceAmount).toFixed(4).replace(/\.?0+$/, "")
        : "";

  const displayedReceiveValue =
    mode === "strict-receive"
      ? receiveInput
      : activeQuote
        ? Number(activeQuote.destinationAmount).toFixed(4).replace(/\.?0+$/, "")
        : "";

  return (
    <>
    <section className="fintech-hero mx-auto w-full max-w-lg rounded-3xl p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#F8FAFC]">Swap</h1>
          <p className="text-xs text-[#8E95A9]">
            Type either side for exact-pay or exact-receive routing
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSlippage((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            showSlippage
              ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#34D399]"
              : "border-white/[0.08] bg-[#1A1D28] text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{slippage}%</span>
        </button>
      </div>

      {showSlippage && (
        <div className="mb-4 rounded-2xl border border-white/[0.08] bg-[#0D0F16] p-3.5">
          <p className="mb-2.5 text-xs font-medium text-[#CBD5E1]">
            Max slippage
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {SLIPPAGE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setSlippage(preset);
                  setCustomSlippage("");
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  slippage === preset && !customSlippage
                    ? "bg-[#10B981] text-[#041B11]"
                    : "bg-[#1A1D28] text-[#8E95A9] hover:text-[#F8FAFC]"
                }`}
              >
                {preset}%
              </button>
            ))}

            <div className="relative ml-auto flex items-center">
              <input
                type="text"
                inputMode="decimal"
                value={customSlippage}
                onChange={(e) => handleSlippageInput(e.target.value)}
                placeholder="Custom"
                className="w-20 rounded-full border border-white/[0.1] bg-[#12141C] px-3 py-1 pr-6 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2.5 text-xs text-[#8E95A9]">
                %
              </span>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSwap} className="space-y-3">
        {/* You pay */}
        <div
          className={`rounded-2xl border bg-[#1A1D28] p-4 transition ${
            mode === "strict-send"
              ? "border-[#10B981]/35"
              : "border-white/[0.08]"
          }`}
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#8E95A9]">
            <span>
              You pay{" "}
              {mode === "strict-receive" && activeQuote && (
                <span className="text-[11px] text-[#6B7280]">(estimated)</span>
              )}
            </span>
            {isConnected && snapshot?.isFunded && (
              <div className="flex items-center gap-2">
                <span className="tabular-nums">
                  Balance:{" "}
                  {availableFrom !== null
                    ? formatStellarAmount(String(availableFrom))
                    : "0.00"}
                </span>
                {availableFrom !== null && availableFrom > 0 && (
                  <button
                    type="button"
                    onClick={handleMax}
                    className="rounded-md bg-[#10B981]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#34D399] transition hover:bg-[#10B981]/25"
                  >
                    Max
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            {isQuoting && mode === "strict-receive" ? (
              <div className="flex items-center gap-2 py-1 text-sm text-[#8E95A9]">
                <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" />
                <span>Calculating...</span>
              </div>
            ) : (
              <input
                type="text"
                inputMode="decimal"
                value={displayedPayValue}
                onChange={(e) => {
                  setMode("strict-send");
                  setSendInput(e.target.value);
                  setSwapSuccess(null);
                  setActionError(null);
                }}
                placeholder="0.00"
                aria-label="Amount to pay"
                className="w-full min-w-0 bg-transparent font-mono text-2xl font-semibold text-[#F8FAFC] placeholder:text-[#4B5563] focus:outline-none tabular-nums"
              />
            )}

            <button
              type="button"
              onClick={() => setTokenPickerSide("from")}
              aria-label="Select asset to pay"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/[0.1] bg-[#12141C] py-1.5 pl-2 pr-3 text-sm font-semibold text-[#F8FAFC] transition hover:border-[#10B981]/45"
            >
              <TokenBadge
                code={fromAsset.code}
                issuer={fromAsset.issuer}
                isNative={fromAsset.isNative}
                size="sm"
              />
              <span>{fromAsset.code}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8E95A9]" />
            </button>
          </div>
        </div>

        {/* Flip button */}
        <div className="relative z-10 -my-1.5 flex justify-center">
          <button
            type="button"
            onClick={handleFlip}
            aria-label="Flip swap direction"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-[#12141C] text-[#8E95A9] transition hover:border-[#10B981]/50 hover:text-[#10B981]"
          >
            <ArrowDownUp className="h-4 w-4" />
          </button>
        </div>

        {/* You receive (editable for strict-receive!) */}
        <div
          className={`rounded-2xl border bg-[#1A1D28] p-4 transition ${
            mode === "strict-receive"
              ? "border-[#10B981]/35"
              : "border-white/[0.08]"
          }`}
        >
          <div className="mb-2 flex items-center justify-between text-xs text-[#8E95A9]">
            <span>
              You receive{" "}
              {mode === "strict-send" && activeQuote && (
                <span className="text-[11px] text-[#6B7280]">(estimated)</span>
              )}
            </span>
            {isConnected && snapshot?.isFunded && (
              <span className="tabular-nums">
                Balance:{" "}
                {availableTo !== null
                  ? formatStellarAmount(String(availableTo))
                  : "Not added"}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            {isQuoting && mode === "strict-send" ? (
              <div className="flex items-center gap-2 py-1 text-sm text-[#8E95A9]">
                <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" />
                <span>Finding route...</span>
              </div>
            ) : (
              <input
                type="text"
                inputMode="decimal"
                value={displayedReceiveValue}
                onChange={(e) => {
                  setMode("strict-receive");
                  setReceiveInput(e.target.value);
                  setSwapSuccess(null);
                  setActionError(null);
                }}
                placeholder="0.00"
                aria-label="Amount to receive"
                className="w-full min-w-0 bg-transparent font-mono text-2xl font-semibold text-[#F8FAFC] placeholder:text-[#4B5563] focus:outline-none tabular-nums"
              />
            )}

            <button
              type="button"
              onClick={() => setTokenPickerSide("to")}
              aria-label="Select asset to receive"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/[0.1] bg-[#12141C] py-1.5 pl-2 pr-3 text-sm font-semibold text-[#F8FAFC] transition hover:border-[#10B981]/45"
            >
              <TokenBadge
                code={toAsset.code}
                issuer={toAsset.issuer}
                isNative={toAsset.isNative}
                size="sm"
              />
              <span>{toAsset.code}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8E95A9]" />
            </button>
          </div>
        </div>

        {/* Quote details */}
        {activeQuote && (minReceived || maxSent) && (
          <div className="space-y-2 rounded-2xl border border-white/[0.07] bg-[#0D0F16] px-4 py-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8E95A9]">Rate</span>
              <span className="font-mono font-medium text-[#F8FAFC] tabular-nums">
                1 {fromAsset.code} ={" "}
                {formatStellarAmount(String(activeQuote.rate))} {toAsset.code}
              </span>
            </div>

            {minReceived && (
              <div className="flex items-center justify-between">
                <span className="text-[#8E95A9]">
                  Minimum received ({slippage}% slippage)
                </span>
                <span className="font-mono font-medium text-[#F8FAFC] tabular-nums">
                  {formatStellarAmount(minReceived)} {toAsset.code}
                </span>
              </div>
            )}

            {maxSent && (
              <div className="flex items-center justify-between">
                <span className="text-[#8E95A9]">
                  Maximum sent ({slippage}% slippage)
                </span>
                <span className="font-mono font-medium text-[#F8FAFC] tabular-nums">
                  {formatStellarAmount(maxSent)} {fromAsset.code}
                </span>
              </div>
            )}

            {priceImpact !== null && (
              <div className="flex items-center justify-between">
                <span className="text-[#8E95A9]">Price impact</span>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    highPriceImpact
                      ? "text-red-400"
                      : moderatePriceImpact
                        ? "text-amber-300"
                        : "text-[#34D399]"
                  }`}
                >
                  {priceImpact < 0.05 ? "< 0.05%" : `${priceImpact.toFixed(2)}%`}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[#8E95A9]">Route</span>
              <span className="font-mono text-[#CBD5E1]">
                {activeQuote.hopLabels.join(" → ")}
              </span>
            </div>
          </div>
        )}

        {/* High price impact warning */}
        {highPriceImpact && priceImpact !== null && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>
              High price impact ({priceImpact.toFixed(2)}%). Your trade is large
              relative to available {network === "mainnet" ? "Mainnet" : "Testnet"} liquidity.
            </span>
          </div>
        )}

        {/* Edge case: No route */}
        {noRouteFound && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.08] bg-[#1A1D28] px-4 py-3 text-xs text-[#CBD5E1]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8E95A9]" />
            <span>
              No route found between {fromAsset.code} and {toAsset.code} for
              this amount on {network === "mainnet" ? "Mainnet" : "Testnet"}.{" "}
              {network === "mainnet"
                ? "Try XLM ↔ USDC or a smaller amount."
                : "Try XLM ↔ LUM or a smaller amount."}
            </span>
          </div>
        )}

        {/* Edge case: Quote error */}
        {quoteError && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{quoteError}</span>
          </div>
        )}

        {/* Edge case: Low balance */}
        {isLowBalance && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>
              Not enough {fromAsset.code}. Available:{" "}
              {availableFrom !== null
                ? formatStellarAmount(String(availableFrom))
                : "0.00"}{" "}
              {fromAsset.code}.
            </span>
          </div>
        )}

        {/* Edge case: Missing trustline */}
        {isMissingTrustline && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs text-[#A7F3D0]">
            <span>
              Add <strong>{toAsset.code}</strong> to your wallet before
              receiving it.
            </span>
            <button
              type="button"
              onClick={handleAddMissingAsset}
              disabled={isAddingAsset}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
            >
              {isAddingAsset ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {isAddingAsset ? "Adding..." : `Add ${toAsset.code}`}
            </button>
          </div>
        )}

        {/* In-flight swap status */}
        {stage !== "idle" && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs text-[#A7F3D0]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#10B981]" />
            <span>{stageMessage}</span>
          </div>
        )}

        {/* Rejected signature or submission error */}
        {actionError && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Success receipt */}
        {swapSuccess && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs text-[#A7F3D0]">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
              <div>
                <p className="font-medium">
                  Swapped {swapSuccess.sentAmount} {swapSuccess.fromCode} for{" "}
                  {swapSuccess.receivedAmount} {swapSuccess.toCode}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#6EE7B7]/80">
                  {swapSuccess.hash.slice(0, 12)}...{swapSuccess.hash.slice(-8)}
                </p>
              </div>
            </div>
            <a
              href={`${getExplorerUrl(network)}/tx/${swapSuccess.hash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#34D399] hover:underline"
            >
              Receipt
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {/* Primary CTA */}
        <div className="pt-1">
          {!isConnected ? (
            <button
              type="button"
              onClick={connect}
              disabled={isConnecting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-5 py-3.5 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
            >
              <Wallet className="h-4 w-4" />
              {isConnecting ? "Connecting wallet..." : "Connect wallet"}
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSwap}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-5 py-3.5 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
            >
              {stage !== "idle" && <Loader2 className="h-4 w-4 animate-spin" />}
              {stage !== "idle"
                ? "Swapping..."
                : isLowBalance
                  ? `Not enough ${fromAsset.code}`
                  : isMissingTrustline
                    ? `Add ${toAsset.code} first`
                    : noRouteFound
                      ? "No route available"
                      : `Swap ${fromAsset.code} to ${toAsset.code}`}
            </button>
          )}
        </div>
      </form>
    </section>

    {tokenPickerSide && (
      <TokenSelectModal
        title={tokenPickerSide === "from" ? "Pay with" : "Receive"}
        options={assetOptions}
        selectedId={tokenPickerSide === "from" ? fromAsset.id : toAsset.id}
        snapshot={snapshot}
        onSelect={(id) => {
          if (tokenPickerSide === "from") handleSelectFrom(id);
          else handleSelectTo(id);
        }}
        onClose={() => setTokenPickerSide(null)}
      />
    )}
    </>
  );
}
