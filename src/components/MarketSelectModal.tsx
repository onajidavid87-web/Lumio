"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Search, ShieldCheck, X } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { MarketPair, getMarketPairs } from "@/lib/markets";

interface MarketSelectModalProps {
  activeSlug: string;
  onSelect: (slug: string) => void;
  onClose: () => void;
}

export function MarketSelectModal({
  activeSlug,
  onSelect,
  onClose,
}: MarketSelectModalProps) {
  const { network } = useWallet();
  const pairs = useMemo(() => getMarketPairs(network), [network]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pairs;
    return pairs.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.base.name.toLowerCase().includes(q)
    );
  }, [query, pairs]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select trading pair"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="fintech-hero lumio-fade-in w-full max-w-md overflow-hidden rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Select market
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close market selector"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pair..."
              className="w-full rounded-2xl border border-white/[0.09] bg-[#0B0D14] py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            {filtered.map((pair: MarketPair) => {
              const isSelected = pair.slug === activeSlug;
              return (
                <button
                  key={pair.slug}
                  type="button"
                  onClick={() => {
                    onSelect(pair.slug);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left transition ${
                    isSelected
                      ? "bg-[#10B981]/12 ring-1 ring-[#10B981]/30"
                      : "hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#10B981]/15 font-mono text-xs font-bold text-[#10B981] ring-1 ring-[#10B981]/30">
                      {pair.base.code.slice(0, 4)}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F8FAFC]">
                          {pair.label}
                        </span>
                        {pair.base.curatedStatus === "verified" && (
                          <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                        )}
                      </div>
                      <p className="text-xs text-[#8E95A9]">{pair.base.name}</p>
                    </div>
                  </div>
                  {isSelected && <Check className="h-4 w-4 text-[#10B981]" />}
                </button>
              );
            })}
          </div>

          <Link
            href="/markets"
            onClick={onClose}
            className="mt-3 flex items-center justify-between rounded-2xl border border-white/[0.07] bg-[#0B0D14] px-4 py-3 text-xs font-semibold text-[#34D399] transition hover:border-[#10B981]/35"
          >
            <span>Browse all markets or open custom pair</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
