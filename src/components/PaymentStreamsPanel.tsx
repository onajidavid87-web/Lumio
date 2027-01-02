"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, ExternalLink, RefreshCw } from "lucide-react";
import { CoinLogo } from "@/components/CoinLogo";
import { usePrivacy } from "@/context/PrivacyContext";
import { useWallet } from "@/context/WalletContext";
import {
  LiveStreamTranche,
  STREAM_CADENCE_LABELS,
  STREAM_CADENCE_SECONDS,
  SavedStreamRecord,
  fetchSponsoredStreamTranches,
  loadPaymentStreamRecords,
} from "@/lib/bulk-stream";
import { getExplorerUrl } from "@/lib/network";
import { formatShortAddress, formatStellarAmount } from "@/lib/stellar";

function formatCountdown(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec <= 0) return "Unlocked";
  const days = Math.floor(diffSec / 86_400);
  const hours = Math.floor((diffSec % 86_400) / 3_600);
  const mins = Math.floor((diffSec % 3_600) / 60);
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${mins}m`;
  return `in ${Math.max(1, mins)}m`;
}

export function PaymentStreamsPanel() {
  const { address, isConnected, network } = useWallet();
  const { mask } = usePrivacy();

  const [savedStreams, setSavedStreams] = useState<SavedStreamRecord[]>([]);
  const [liveTranches, setLiveTranches] = useState<LiveStreamTranche[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const refresh = useCallback(async () => {
    const allSaved = loadPaymentStreamRecords().filter(
      (s) => s.network === network
    );
    setSavedStreams(allSaved);

    if (!isConnected || !address) {
      setLiveTranches([]);
      return;
    }

    setIsLoading(true);
    try {
      const tranches = await fetchSponsoredStreamTranches(address, network);
      setLiveTranches(tranches);
    } catch {
      // Keep previous live state on transient Horizon errors
    } finally {
      setIsLoading(false);
    }
  }, [address, isConnected, network]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setNowMs(Date.now());
        void refresh();
      }
    });
    const onUpdated = () => {
      void refresh();
    };
    window.addEventListener("lumio:streams-updated", onUpdated);
    const ticker = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      active = false;
      window.removeEventListener("lumio:streams-updated", onUpdated);
      clearInterval(ticker);
    };
  }, [refresh]);

  const liveStats = useMemo(() => {
    let unlockedCount = 0;
    let lockedCount = 0;
    let nextUnlockMs: number | null = null;
    for (const t of liveTranches) {
      if (t.unlockTimeMs === null || t.unlockTimeMs <= nowMs) {
        unlockedCount++;
      } else {
        lockedCount++;
        if (nextUnlockMs === null || t.unlockTimeMs < nextUnlockMs) {
          nextUnlockMs = t.unlockTimeMs;
        }
      }
    }
    return { unlockedCount, lockedCount, nextUnlockMs };
  }, [liveTranches, nowMs]);

  if (!isConnected || (savedStreams.length === 0 && liveTranches.length === 0)) {
    return null;
  }

  return (
    <section className="fintech-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/30">
            <Clock className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              Payment streams
            </h2>
            <p className="text-[11px] text-[#8E95A9]">
              {liveTranches.length > 0
                ? `${liveStats.unlockedCount} unlocked · ${liveStats.lockedCount} scheduled on-chain`
                : "Your scheduled Stellar payment streams"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={isLoading}
          aria-label="Refresh payment streams"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-[#10B981]" : ""}`}
          />
        </button>
      </div>

      {/* Saved stream schedules with live progress bar */}
      {savedStreams.length > 0 && (
        <div className="space-y-2.5">
          {savedStreams.map((stream) => {
            const firstMs = Date.parse(stream.firstUnlockIso);
            const finalMs = Date.parse(stream.finalUnlockIso);
            const stepMs = STREAM_CADENCE_SECONDS[stream.cadence] * 1000;

            let unlockedSteps = 0;
            let nextStepMs: number | null = null;
            for (let i = 0; i < stream.intervals; i++) {
              const t = firstMs + i * stepMs;
              if (nowMs >= t) {
                unlockedSteps++;
              } else if (nextStepMs === null) {
                nextStepMs = t;
              }
            }
            const pct = Math.min(
              100,
              Math.round((unlockedSteps / Math.max(1, stream.intervals)) * 100)
            );
            const isComplete = unlockedSteps >= stream.intervals || nowMs >= finalMs;

            return (
              <div
                key={stream.id}
                className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#171A25] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CoinLogo
                      code={stream.assetCode}
                      isNative={stream.assetCode.toUpperCase() === "XLM"}
                      size="md"
                    />
                    <div>
                      <p className="font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                        {mask(
                          `${formatStellarAmount(stream.totalAmount)} ${stream.assetCode}`,
                          `•••• ${stream.assetCode}`
                        )}
                      </p>
                      <p className="text-[11px] text-[#8E95A9]">
                        {stream.recipientCount} recipient
                        {stream.recipientCount === 1 ? "" : "s"} ·{" "}
                        {stream.intervals}x{" "}
                        {STREAM_CADENCE_LABELS[stream.cadence]}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isComplete
                          ? "bg-[#10B981]/15 text-[#10B981]"
                          : "border border-amber-500/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {isComplete ? "Fully unlocked" : "Streaming"}
                    </span>
                    <a
                      href={`${getExplorerUrl(network)}/tx/${stream.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      title="View stream transaction"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-[#12141C] text-[#8E95A9] transition hover:text-[#F8FAFC]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-[#10B981] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#8E95A9]">
                    <span>
                      {unlockedSteps} / {stream.intervals} unlocks ({pct}%)
                    </span>
                    <span>
                      {isComplete
                        ? "All tranches claimable"
                        : nextStepMs
                          ? `Next unlock ${formatCountdown(nextStepMs, nowMs)}`
                          : ""}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* On-chain upcoming tranches (shown when Horizon has live time-locked tranches not in local history) */}
      {savedStreams.length === 0 && liveTranches.length > 0 && (
        <div className="space-y-2">
          {liveTranches.slice(0, 6).map((t) => {
            const isUnlocked =
              t.unlockTimeMs === null || t.unlockTimeMs <= nowMs;
            return (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#171A25] px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <CoinLogo
                    code={t.assetCode}
                    issuer={t.assetIssuer}
                    isNative={t.assetCode === "XLM"}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                      {mask(
                        `${formatStellarAmount(t.amount)} ${t.assetCode}`,
                        `•••• ${t.assetCode}`
                      )}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#8E95A9]">
                      To {formatShortAddress(t.recipient, 5, 5)}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isUnlocked
                      ? "bg-[#10B981]/15 text-[#10B981]"
                      : "border border-white/[0.1] bg-[#12141C] text-[#8E95A9]"
                  }`}
                >
                  {isUnlocked
                    ? "Unlocked"
                    : t.unlockTimeMs
                      ? formatCountdown(t.unlockTimeMs, nowMs)
                      : "Scheduled"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
