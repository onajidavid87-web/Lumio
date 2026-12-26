"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Copy, LogOut, User, Wallet } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { formatShortAddress } from "@/lib/stellar";

const NAV_ITEMS = [
  { href: "/", label: "Wallet" },
  { href: "/swap", label: "Swap" },
  { href: "/trade", label: "Trade" },
];

export function Navbar() {
  const pathname = usePathname();
  const {
    address,
    isConnected,
    isConnecting,
    connect,
    disconnect,
    openProfile,
  } = useWallet();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#090A0F]/90 backdrop-blur-md">
      <div className="border-b border-[#10B981]/20 bg-[#10B981]/[0.09] px-4 py-1.5 text-center text-xs font-medium text-[#A7F3D0]">
        <span className="font-semibold text-[#34D399]">
          Testnet: no real money
        </span>
        <span className="hidden text-[#A7F3D0]/85 sm:inline">
          {" "}
          — balances, swaps, and trades use free Stellar Testnet tokens only.
        </span>
      </div>

      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#10B981] text-[#051B11]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  d="M7 5v11a3 3 0 0 0 3 3h7"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="16.5" cy="7.5" r="2.2" fill="currentColor" />
              </svg>
            </div>

            <span className="text-lg font-semibold tracking-tight text-[#F8FAFC]">
              Lumio
            </span>

            <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#8E95A9]">
              Testnet
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 rounded-full border border-white/[0.07] bg-[#12141C] p-1 sm:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[#10B981] text-[#041B11]"
                      : "text-[#8E95A9] hover:text-[#F8FAFC]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {!isConnected || !address ? (
            <button
              type="button"
              onClick={connect}
              disabled={isConnecting}
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Wallet className="h-4 w-4" />
              {isConnecting ? "Connecting..." : "Connect"}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                title="Copy wallet address"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#12141C] px-3 py-1.5 font-mono text-xs text-[#F8FAFC] transition hover:border-white/20"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                <span>{formatShortAddress(address, 4, 4)}</span>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#8E95A9]" />
                )}
              </button>

              <button
                type="button"
                onClick={openProfile}
                title="Wallet details"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#12141C] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC]"
              >
                <User className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={disconnect}
                title="Disconnect wallet"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#12141C] text-[#8E95A9] transition hover:border-red-500/30 hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile navigation tabs */}
      <div className="border-t border-white/[0.06] px-4 py-2 sm:hidden">
        <nav
          aria-label="Mobile navigation"
          className="grid grid-cols-3 gap-1 rounded-2xl bg-[#12141C] p-1"
        >
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl py-1.5 text-center text-xs font-semibold transition ${
                  active
                    ? "bg-[#10B981] text-[#041B11]"
                    : "text-[#8E95A9] hover:text-[#F8FAFC]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
