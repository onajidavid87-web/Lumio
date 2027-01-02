"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { CoinLogo } from "@/components/CoinLogo";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import {
  MarketTicker,
  buildCustomPairSlug,
  fetchMarketTicker,
  getMarketPairs,
} from "@/lib/markets";
import { formatStellarAmount, isValidStellarIssuer } from "@/lib/stellar";

export function MarketsList() {
  const router = useRouter();
  const { network } = useWallet();
  const activePairs = useMemo(() => getMarketPairs(network), [network]);
  const [query, setQuery] = useState("");
  const [tickers, setTickers] = useState<Record<string, MarketTicker>>({});
  const [isLoading, setIsLoading] = useState(true);

  const [showCustom, setShowCustom] = useState(false);
  const [customCode, setCustomCode] = useState("");
  const [customIssuer, setCustomIssuer] = useState("");
  const [customCounter, setCustomCounter] = useState<"XLM" | "USDC">("XLM");
  const [customError, setCustomError] = useState<string | null>(null);
  useAutoDismiss(customError, () => setCustomError(null));

  const loadTickers = async () => {
    setIsLoading(true);
    try {
      const results = await Promise.all(
        activePairs.map((pair) => fetchMarketTicker(pair))
      );
      const next: Record<string, MarketTicker> = {};
      for (const r of results) {
        next[r.slug] = r;
      }
      setTickers(next);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setIsLoading(true);
    });
    Promise.all(activePairs.map((pair) => fetchMarketTicker(pair)))
      .then((results) => {
        if (!active) return;
        const next: Record<string, MarketTicker> = {};
        for (const r of results) next[r.slug] = r;
        setTickers(next);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activePairs]);

  const filteredPairs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activePairs;
    return activePairs.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.base.name.toLowerCase().includes(q) ||
        p.base.code.toLowerCase().includes(q)
    );
  }, [query, activePairs]);

  const handleOpenCustomMarket = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    const code = customCode.trim();
    const issuer = customIssuer.trim();
    if (!/^[a-zA-Z0-9]{1,12}$/.test(code)) {
      setCustomError("Asset code must be 1 to 12 alphanumeric characters.");
      return;
    }
    if (!isValidStellarIssuer(issuer)) {
      setCustomError("Enter a valid Stellar issuer public key starting with G.");
      return;
    }
    const slug = buildCustomPairSlug(code, issuer, customCounter);
    router.push(`/trade/${encodeURIComponent(slug)}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#F8FAFC]">Markets</h1>
          <p className="text-xs text-[#8E95A9]">
            Live Stellar {network === "mainnet" ? "Mainnet" : "Testnet"} pairs
            with SEP-1 verification
          </p>
        </div>

        <button
          type="button"
          onClick={loadTickers}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#12141C] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] transition hover:border-white/20 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-[#10B981]" : "text-[#8E95A9]"}`}
          />
          Refresh
        </button>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search pairs or asset names..."
          className="w-full rounded-2xl border border-white/[0.08] bg-[#12141C] py-3 pl-11 pr-4 text-sm text-[#F8FAFC] placeholder:text-[#6B7280] focus:border-[#10B981] focus:outline-none"
        />
      </div>

      {/* Market list */}
      <section className="fintech-card overflow-hidden rounded-3xl">
        <div className="hidden grid-cols-12 border-b border-white/[0.06] px-5 py-3 text-xs font-medium text-[#8E95A9] sm:grid">
          <span className="col-span-4">Market</span>
          <span className="col-span-3 text-right">Last price</span>
          <span className="col-span-2 text-right">24h change</span>
          <span className="col-span-2 text-right">24h volume</span>
          <span className="col-span-1 text-right" />
        </div>

        <div className="divide-y divide-white/[0.06]">
          {filteredPairs.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#8E95A9]">
              No markets match &ldquo;{query}&rdquo;. Open a custom pair below.
            </div>
          ) : (
            filteredPairs.map((pair) => {
              const ticker = tickers[pair.slug];
              return (
                <Link
                  key={pair.slug}
                  href={`/trade/${encodeURIComponent(pair.slug)}`}
                  className="grid grid-cols-12 items-center gap-3 px-5 py-4 transition hover:bg-white/[0.025]"
                >
                  <div className="col-span-7 flex items-center gap-3 sm:col-span-4">
                    <CoinLogo
                      code={pair.base.code}
                      issuer={pair.base.issuer}
                      isNative={pair.base.isNative}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F8FAFC]">
                          {pair.label}
                        </span>
                        {pair.base.curatedStatus === "verified" && (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                        )}
                      </div>
                      <p className="truncate text-xs text-[#8E95A9]">
                        {pair.base.name}
                      </p>
                    </div>
                  </div>

                  <div className="col-span-5 text-right sm:col-span-3">
                    {isLoading && !ticker ? (
                      <div className="ml-auto h-5 w-20 animate-pulse rounded bg-white/[0.06]" />
                    ) : (
                      <>
                        <p className="font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                          {ticker?.lastPrice !== null &&
                          ticker?.lastPrice !== undefined
                            ? `${ticker.lastPrice.toFixed(4)} ${pair.counter.code}`
                            : "—"}
                        </p>
                        {ticker?.spreadPercent !== null &&
                          ticker?.spreadPercent !== undefined && (
                            <p className="font-mono text-[11px] text-[#8E95A9] tabular-nums">
                              Spread {ticker.spreadPercent.toFixed(2)}%
                            </p>
                          )}
                      </>
                    )}
                  </div>

                  <div className="hidden text-right sm:col-span-2 sm:block">
                    {ticker?.change24hPercent !== null &&
                    ticker?.change24hPercent !== undefined ? (
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums ${
                          ticker.change24hPercent >= 0
                            ? "bg-[#10B981]/15 text-[#34D399]"
                            : "bg-red-500/15 text-red-400"
                        }`}
                      >
                        {ticker.change24hPercent >= 0 ? "+" : ""}
                        {ticker.change24hPercent.toFixed(2)}%
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-[#6B7280]">—</span>
                    )}
                  </div>

                  <div className="hidden text-right font-mono text-xs text-[#CBD5E1] tabular-nums sm:col-span-2 sm:block">
                    {ticker && ticker.volume24hBase > 0
                      ? `${formatStellarAmount(ticker.volume24hBase.toFixed(1))} ${pair.base.code}`
                      : "—"}
                  </div>

                  <div className="hidden justify-end text-[#8E95A9] sm:col-span-1 sm:flex">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </section>

      {/* Open custom Stellar pair */}
      <section className="fintech-card overflow-hidden rounded-3xl">
        <button
          type="button"
          onClick={() => setShowCustom((prev) => !prev)}
          aria-expanded={showCustom}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-white/[0.02]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981]">
              <Plus className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#F8FAFC]">
                Open custom market
              </p>
              <p className="text-xs text-[#8E95A9]">
                Trade any Stellar {network === "mainnet" ? "Mainnet" : "Testnet"} asset with live SEP-1 safety checks
              </p>
            </div>
          </div>

          <ChevronDown
            className={`h-4 w-4 text-[#8E95A9] transition-transform ${
              showCustom ? "rotate-180" : ""
            }`}
          />
        </button>

        {showCustom && (
          <form
            onSubmit={handleOpenCustomMarket}
            className="space-y-3.5 border-t border-white/[0.07] px-5 py-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label
                  htmlFor="custom-pair-code"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Asset code
                </label>
                <input
                  id="custom-pair-code"
                  type="text"
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value)}
                  placeholder="e.g. SRT"
                  maxLength={12}
                  required
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0D0F16] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label
                  htmlFor="custom-pair-issuer"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Issuer address
                </label>
                <input
                  id="custom-pair-issuer"
                  type="text"
                  value={customIssuer}
                  onChange={(e) => setCustomIssuer(e.target.value)}
                  placeholder="G..."
                  maxLength={56}
                  required
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0D0F16] px-3.5 py-2.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#8E95A9]">
                <span>Quote against:</span>
                {(["XLM", "USDC"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCustomCounter(c)}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      customCounter === c
                        ? "bg-[#10B981] text-[#041B11]"
                        : "bg-[#1A1D28] text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399]"
              >
                Open market
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {customError && (
              <p className="text-xs text-red-400">{customError}</p>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
