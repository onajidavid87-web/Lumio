"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  QrCode,
  RefreshCw,
  Send,
  Wallet,
} from "lucide-react";
import { AnchorModal } from "@/components/AnchorModal";
import { ReceiveModal } from "@/components/ReceiveModal";
import { SendModal } from "@/components/SendModal";
import { usePrivacy } from "@/context/PrivacyContext";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import {
  calculateXlmReserves,
  formatShortAddress,
  formatStellarAmount,
} from "@/lib/stellar";

interface PriceFeed {
  xlmUsd: number;
  xlmChange24h: number | null;
}

export function AccountBanner() {
  const {
    network,
    address,
    isConnected,
    isConnecting,
    walletError,
    snapshot,
    isLoadingBalances,
    balancesError,
    isFunding,
    connect,
    refreshBalances,
    fundTestnetAccount,
  } = useWallet();
  const { toast } = useToast();
  const { hideBalances, toggleHideBalances, mask } = usePrivacy();

  const [copied, setCopied] = useState(false);
  const [priceFeed, setPriceFeed] = useState<PriceFeed>({
    xlmUsd: 0.25,
    xlmChange24h: null,
  });
  const [anchorFlow, setAnchorFlow] = useState<"deposit" | "withdraw" | null>(
    null
  );
  const [showSend, setShowSend] = useState(false);
  const [showReceive, setShowReceive] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/prices")
      .then((r) => r.json())
      .then((data: PriceFeed) => {
        if (active && typeof data.xlmUsd === "number") {
          setPriceFeed(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    toast("Wallet address copied", "success");
    setTimeout(() => setCopied(false), 1600);
  };

  const reserves =
    snapshot && snapshot.isFunded ? calculateXlmReserves(snapshot) : null;

  const { portfolioUsd, allocation } = useMemo(() => {
    if (!snapshot || !snapshot.isFunded) {
      return {
        portfolioUsd: 0,
        allocation: [] as Array<{
          code: string;
          pct: number;
          color: string;
        }>,
      };
    }
    let xlmVal = 0;
    let usdcVal = 0;
    let lumVal = 0;
    for (const line of snapshot.balances) {
      const bal = Number(line.balance) || 0;
      if (line.assetType === "native") {
        xlmVal += bal * priceFeed.xlmUsd;
      } else if (line.assetCode.toUpperCase() === "USDC") {
        usdcVal += bal;
      } else if (
        network === "testnet" &&
        line.assetCode.toUpperCase() === "LUM"
      ) {
        lumVal += bal * 0.2 * priceFeed.xlmUsd;
      }
    }
    const total = xlmVal + usdcVal + lumVal;
    if (total <= 0) {
      return { portfolioUsd: 0, allocation: [] };
    }
    const segments = [
      { code: "XLM", val: xlmVal, color: "#10B981" },
      { code: "USDC", val: usdcVal, color: "#2775CA" },
      { code: "LUM", val: lumVal, color: "#8B5CF6" },
    ]
      .filter((s) => s.val > 0)
      .map((s) => ({
        code: s.code,
        pct: Math.round((s.val / total) * 100),
        color: s.color,
      }));
    return { portfolioUsd: total, allocation: segments };
  }, [snapshot, priceFeed.xlmUsd, network]);

  const formattedUsd = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(portfolioUsd);

  return (
    <>
      <section className="fintech-hero relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#10B981]/[0.11] blur-3xl"
        />

        <div className="relative space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-[#8E95A9]">
                  Total balance
                </p>
                <button
                  type="button"
                  onClick={toggleHideBalances}
                  aria-label={hideBalances ? "Show balances" : "Hide balances"}
                  title={
                    hideBalances
                      ? "Show balances (shortcut: H)"
                      : "Hide balances (shortcut: H)"
                  }
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition ${
                    hideBalances
                      ? "bg-violet-500/15 text-violet-400"
                      : "text-[#8E95A9] hover:bg-white/[0.06] hover:text-[#F8FAFC]"
                  }`}
                >
                  {hideBalances ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                {priceFeed.xlmChange24h !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                      priceFeed.xlmChange24h >= 0
                        ? "bg-[#10B981]/15 text-[#34D399]"
                        : "bg-red-500/15 text-red-400"
                    }`}
                  >
                    XLM {priceFeed.xlmChange24h >= 0 ? "+" : ""}
                    {priceFeed.xlmChange24h.toFixed(1)}%
                  </span>
                )}
              </div>

              {!isConnected || !address ? (
                <p className="text-4xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums sm:text-5xl">
                  {mask("$0.00", "••••••")}
                </p>
              ) : isLoadingBalances && !snapshot ? (
                <div className="h-12 w-52 animate-pulse rounded-xl bg-white/[0.06]" />
              ) : (
                <div className="space-y-1">
                  <p className="text-4xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums sm:text-5xl">
                    {mask(formattedUsd, "••••••")}
                  </p>
                  {reserves && (
                    <p className="font-mono text-xs text-[#8E95A9] tabular-nums">
                      {mask(
                        `${formatStellarAmount(String(reserves.totalXlm))} XLM`,
                        "•••• XLM"
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>

            {isConnected && address && (
              <button
                type="button"
                onClick={refreshBalances}
                disabled={isLoadingBalances}
                aria-label="Refresh balances"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isLoadingBalances ? "animate-spin text-[#10B981]" : ""}`}
                />
              </button>
            )}
          </div>

          {isConnected && address && reserves && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              <div>
                <span className="text-[#8E95A9]">Available </span>
                <span className="font-mono font-medium text-[#F8FAFC] tabular-nums">
                  {mask(
                    `${formatStellarAmount(String(reserves.availableXlm))} XLM`,
                    "•••• XLM"
                  )}
                </span>
              </div>
              <div>
                <span className="text-[#8E95A9]">Reserved </span>
                <span className="font-mono font-medium text-[#F8FAFC] tabular-nums">
                  {mask(`${reserves.reservedXlm.toFixed(1)} XLM`, "••• XLM")}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[#8E95A9] transition hover:text-[#F8FAFC]"
                title={address}
              >
                <span>{formatShortAddress(address, 6, 6)}</span>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}

          {/* Portfolio allocation bar */}
          {isConnected && address && allocation.length > 0 && (
            <div className="space-y-2">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                {allocation.map((seg) => (
                  <div
                    key={seg.code}
                    style={{
                      width: `${Math.max(seg.pct, 3)}%`,
                      backgroundColor: seg.color,
                    }}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    title={`${seg.code}: ${seg.pct}%`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-[#8E95A9]">
                {allocation.map((seg) => (
                  <span
                    key={seg.code}
                    className="inline-flex items-center gap-1.5 font-mono tabular-nums"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-semibold text-[#F8FAFC]">
                      {seg.code}
                    </span>
                    <span>{mask(`${seg.pct}%`, "••%")}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 4-button Fintech Action Row */}
          {isConnected && address && (
            <div className="grid grid-cols-4 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAnchorFlow("deposit")}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:px-4 ${
                  anchorFlow === "deposit"
                    ? "bg-[#10B981] text-[#041B11]"
                    : "border border-white/[0.1] bg-[#171A25] text-[#F8FAFC] hover:border-white/25 hover:bg-[#1F2332]"
                }`}
              >
                <ArrowDownToLine
                  className={`h-4 w-4 ${anchorFlow === "deposit" ? "" : "text-emerald-500"}`}
                />
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => setAnchorFlow("withdraw")}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:px-4 ${
                  anchorFlow === "withdraw"
                    ? "bg-[#10B981] text-[#041B11]"
                    : "border border-white/[0.1] bg-[#171A25] text-[#F8FAFC] hover:border-white/25 hover:bg-[#1F2332]"
                }`}
              >
                <ArrowUpFromLine
                  className={`h-4 w-4 ${anchorFlow === "withdraw" ? "" : "text-amber-500"}`}
                />
                <span>Withdraw</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSend(true)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:px-4 ${
                  showSend
                    ? "bg-[#10B981] text-[#041B11]"
                    : "border border-white/[0.1] bg-[#171A25] text-[#F8FAFC] hover:border-white/25 hover:bg-[#1F2332]"
                }`}
              >
                <Send
                  className={`h-4 w-4 ${showSend ? "" : "text-sky-500"}`}
                />
                <span>Send</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReceive(true)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition sm:flex-row sm:gap-2 sm:px-4 ${
                  showReceive
                    ? "bg-[#10B981] text-[#041B11]"
                    : "border border-white/[0.1] bg-[#171A25] text-[#F8FAFC] hover:border-white/25 hover:bg-[#1F2332]"
                }`}
              >
                <QrCode
                  className={`h-4 w-4 ${showReceive ? "" : "text-violet-500"}`}
                />
                <span>Receive</span>
              </button>
            </div>
          )}

          {!isConnected && (
            <p className="max-w-md text-sm leading-relaxed text-[#8E95A9]">
              Connect a Stellar wallet on{" "}
              {network === "mainnet" ? "Mainnet" : "Testnet"} to manage
              balances, swap instantly, and trade live order books.
            </p>
          )}

          {walletError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{walletError}</span>
            </div>
          )}

          {balancesError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{balancesError}</span>
            </div>
          )}

          {isConnected && snapshot && !snapshot.isFunded && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-4">
              <p className="text-sm font-medium text-[#F8FAFC]">
                {network === "testnet"
                  ? "Your Testnet wallet needs XLM to get started"
                  : "This Mainnet account is not funded yet"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#8E95A9]">
                {network === "testnet"
                  ? "New Stellar accounts need at least 1 XLM to activate. Grab free test XLM now."
                  : "Send at least 1 XLM to this address from another wallet or exchange to activate it on Stellar Mainnet."}
              </p>
              {network === "testnet" && (
                <button
                  type="button"
                  onClick={fundTestnetAccount}
                  disabled={isFunding}
                  className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
                >
                  <Droplets className="h-4 w-4" />
                  {isFunding ? "Adding test XLM..." : "Get test XLM"}
                </button>
              )}
            </div>
          )}

          {!isConnected && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={connect}
                disabled={isConnecting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-5 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60 sm:flex-none"
              >
                <Wallet className="h-4 w-4" />
                {isConnecting ? "Connecting wallet..." : "Connect wallet"}
              </button>
            </div>
          )}
        </div>
      </section>

      {anchorFlow && (
        <AnchorModal flow={anchorFlow} onClose={() => setAnchorFlow(null)} />
      )}
      {showSend && <SendModal onClose={() => setShowSend(false)} />}
      {showReceive && <ReceiveModal onClose={() => setShowReceive(false)} />}
    </>
  );
}
