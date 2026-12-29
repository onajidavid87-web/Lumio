"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Coins, Search, X } from "lucide-react";
import { AccountSnapshot, formatShortAddress, formatStellarAmount } from "@/lib/stellar";
import { SwapAssetOption, getAvailableBalanceForAsset } from "@/lib/swap";

interface TokenSelectModalProps {
  title?: string;
  options: SwapAssetOption[];
  selectedId: string;
  snapshot: AccountSnapshot | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function TokenBadge({
  code,
  isNative,
  size = "md",
}: {
  code: string;
  isNative: boolean;
  size?: "sm" | "md";
}) {
  const dims = size === "sm" ? "h-6 w-6 text-[10px]" : "h-9 w-9 text-xs";
  if (isNative) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/30 ${dims}`}
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
          <circle cx="12" cy="12" r="5.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4 16L20 8M4 12.5L20 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (code.toUpperCase() === "USDC") {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-semibold text-[#F8FAFC] ring-1 ring-white/[0.14] ${dims}`}
      >
        $
      </span>
    );
  }
  if (code.toUpperCase() === "LUM") {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-[#10B981]/20 font-mono font-bold text-[#34D399] ring-1 ring-[#10B981]/35 ${dims}`}
      >
        L
      </span>
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#CBD5E1] ring-1 ring-white/[0.1] ${dims}`}
    >
      <Coins className="h-3.5 w-3.5" />
    </span>
  );
}

export function TokenSelectModal({
  title = "Select asset",
  options,
  selectedId,
  snapshot,
  onSelect,
  onClose,
}: TokenSelectModalProps) {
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
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.code.toLowerCase().includes(q) ||
        opt.name.toLowerCase().includes(q) ||
        opt.issuer?.toLowerCase().includes(q)
    );
  }, [options, query]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="fintech-hero lumio-fade-in w-full max-w-md overflow-hidden rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-base font-semibold text-[#F8FAFC]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close selector"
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
              placeholder="Search name, code, or issuer..."
              className="w-full rounded-2xl border border-white/[0.09] bg-[#0B0D14] py-2.5 pl-10 pr-4 text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
            />
          </div>

          <div className="max-h-72 space-y-1 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#8E95A9]">
                No assets match &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filtered.map((opt) => {
                const avail = getAvailableBalanceForAsset(snapshot, opt);
                const isSelected = opt.id === selectedId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSelect(opt.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition ${
                      isSelected
                        ? "bg-[#10B981]/12 ring-1 ring-[#10B981]/30"
                        : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <TokenBadge code={opt.code} isNative={opt.isNative} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#F8FAFC]">
                            {opt.code}
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          )}
                        </div>
                        <p className="truncate text-xs text-[#8E95A9]">
                          {opt.name}
                          {opt.issuer
                            ? ` (${formatShortAddress(opt.issuer, 4, 4)})`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                      <p className="font-semibold text-[#F8FAFC]">
                        {avail !== null
                          ? formatStellarAmount(avail.toFixed(2))
                          : "—"}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
