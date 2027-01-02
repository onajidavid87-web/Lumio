"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Droplets,
  ExternalLink,
  History,
  Loader2,
  PlusCircle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { usePrivacy } from "@/context/PrivacyContext";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { getExplorerUrl } from "@/lib/network";
import { AccountActivityItem, fetchAccountActivity } from "@/lib/stellar";

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function ActivityIcon({ kind }: { kind: AccountActivityItem["kind"] }) {
  switch (kind) {
    case "received":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
          <ArrowDownLeft className="h-4 w-4" />
        </div>
      );
    case "sent":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30">
          <ArrowUpRight className="h-4 w-4" />
        </div>
      );
    case "swap":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-violet-500 ring-1 ring-violet-500/30">
          <ArrowLeftRight className="h-4 w-4" />
        </div>
      );
    case "pool":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-500/15 text-teal-500 ring-1 ring-teal-500/30">
          <Droplets className="h-4 w-4" />
        </div>
      );
    case "offer":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30">
          <BookOpen className="h-4 w-4" />
        </div>
      );
    case "trustline":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-500 ring-1 ring-cyan-500/30">
          <PlusCircle className="h-4 w-4" />
        </div>
      );
    case "funded":
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
          <Sparkles className="h-4 w-4" />
        </div>
      );
    default:
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[#8E95A9] ring-1 ring-white/[0.12]">
          <History className="h-4 w-4" />
        </div>
      );
  }
}

export function RecentActivityPanel() {
  const { address, isConnected, network, snapshot } = useWallet();
  const { mask } = usePrivacy();
  const [items, setItems] = useState<AccountActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(null));

  const loadActivity = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);
    setError(null);
    try {
      const next = await fetchAccountActivity(address, 10);
      setItems(next);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load recent activity."
      );
    } finally {
      setIsLoading(false);
    }
  }, [address]);

  useEffect(() => {
    if (!isConnected || !address) {
      queueMicrotask(() => {
        setItems([]);
        setError(null);
      });
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setIsLoading(true);
    });

    fetchAccountActivity(address, 10)
      .then((next) => {
        if (!cancelled) {
          setItems(next);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load recent activity."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isConnected, address, network, snapshot?.balances.length]);

  return (
    <section className="fintech-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Recent activity
          </h2>
          {isConnected && items.length > 0 && (
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#8E95A9]">
              {items.length}
            </span>
          )}
        </div>

        {isConnected && address && (
          <button
            type="button"
            onClick={loadActivity}
            disabled={isLoading}
            aria-label="Refresh recent activity"
            title="Refresh activity"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-[#10B981]" : ""}`}
            />
          </button>
        )}
      </div>

      {!isConnected || !address ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-6 text-center">
          <p className="text-sm font-medium text-[#F8FAFC]">
            Your payments, swaps, and trades appear here
          </p>
          <p className="mt-1 text-xs text-[#8E95A9]">
            Connect your Stellar wallet to see live on-chain activity.
          </p>
        </div>
      ) : isLoading && items.length === 0 ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-[#8E95A9]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
            <span>Loading recent activity...</span>
          </div>
          <div className="h-14 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
          <div className="h-14 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-6 text-center">
          <p className="text-sm font-medium text-[#F8FAFC]">No activity yet</p>
          <p className="mt-1 text-xs text-[#8E95A9]">
            Send, swap, or trade on Stellar and it will show up here right away.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <a
              key={item.id}
              href={`${getExplorerUrl(network)}/tx/${item.txHash}`}
              target="_blank"
              rel="noreferrer"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition hover:border-white/20 hover:bg-[#1F2332]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <ActivityIcon kind={item.kind} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#8E95A9]">
                    {item.subtitle}
                    {item.createdAt
                      ? ` · ${formatRelativeTime(item.createdAt)}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`font-mono text-xs font-semibold tabular-nums sm:text-sm ${
                    item.isPositive
                      ? "text-[#34D399]"
                      : "text-[#F8FAFC]"
                  }`}
                >
                  {mask(item.amountLabel, "••••")}
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-[#6B7280] opacity-70 transition group-hover:text-[#34D399] group-hover:opacity-100" />
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
