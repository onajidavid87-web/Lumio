"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Sparkles } from "lucide-react";

const GUIDE_STEPS = [
  {
    step: "1",
    title: "Install a wallet",
    detail: "Add Freighter, xBull, or Albedo in your browser.",
  },
  {
    step: "2",
    title: "Switch to Testnet",
    detail: "Select Stellar Testnet in your wallet network settings.",
  },
  {
    step: "3",
    title: "Fund your account",
    detail: "Connect above and tap Get test XLM for free test Lumens.",
  },
  {
    step: "4",
    title: "Add an asset",
    detail: "Tap + next to Your assets to add USDC or a custom token.",
  },
  {
    step: "5",
    title: "Swap",
    detail: "Open Swap to convert XLM to LUM or USDC in one tap.",
  },
];

export function FirstTimeGuide() {
  const [open, setOpen] = useState(false);

  return (
    <section className="fintech-card overflow-hidden rounded-3xl">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-white/[0.02] sm:px-6"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981]">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              First-time guide
            </h2>
            <p className="text-xs text-[#8E95A9]">
              5 quick steps to try Lumio on Stellar Testnet
            </p>
          </div>
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#8E95A9] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="border-t border-white/[0.07] px-5 py-4 sm:px-6">
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {GUIDE_STEPS.map((item) => (
              <li
                key={item.step}
                className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] p-3.5"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#10B981]/15 font-mono text-[11px] font-semibold text-[#34D399]">
                    {item.step}
                  </span>
                  <span className="text-xs font-semibold text-[#F8FAFC]">
                    {item.title}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#8E95A9]">
                  {item.detail}
                </p>
              </li>
            ))}
          </ol>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8E95A9]">
            <span>Ready to try a route or limit order?</span>
            <div className="flex items-center gap-3">
              <Link
                href="/swap"
                className="font-semibold text-[#34D399] hover:underline"
              >
                Go to Swap
              </Link>
              <Link
                href="/trade"
                className="font-semibold text-[#34D399] hover:underline"
              >
                Go to Trade
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
