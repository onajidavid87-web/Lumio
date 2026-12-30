"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Check,
  Copy,
  LogOut,
  Moon,
  Shield,
  Sun,
  User,
  Wallet,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useWallet } from "@/context/WalletContext";
import { formatShortAddress } from "@/lib/stellar";

export function Navbar() {
  const {
    network,
    switchNetwork,
    address,
    isConnected,
    isConnecting,
    connect,
    disconnect,
    openProfile,
  } = useWallet();
  const { theme, toggleTheme } = useTheme();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <header className="pointer-events-none sticky top-0 z-30 px-2.5 pt-2.5 sm:px-6 sm:pt-4">
      <div className="lumio-nav-pill pointer-events-auto mx-auto flex max-w-4xl items-center justify-between gap-1.5 rounded-full border border-white/[0.1] bg-[#10131D]/85 px-2 py-1.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_16px_44px_-14px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:gap-2 sm:px-3.5 sm:py-2">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-1.5 pl-0.5 sm:gap-2"
          >
            <Image
              src="/lumio-logo.jpg"
              alt="Lumio logo"
              width={32}
              height={32}
              priority
              className="h-7 w-7 shrink-0 rounded-full border border-white/[0.12] object-cover sm:h-8 sm:w-8"
            />
            <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-[#F8FAFC] sm:text-lg">
              Lumio
            </span>
          </Link>

          {/* Compact 1-tap network toggle on mobile so navbar never clips */}
          <button
            type="button"
            onClick={() =>
              switchNetwork(network === "testnet" ? "mainnet" : "testnet")
            }
            aria-label="Toggle Stellar network"
            title="Tap to switch between Testnet and Mainnet"
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold transition sm:hidden ${
              network === "mainnet"
                ? "border-[#10B981]/40 bg-[#10B981]/15 text-[#34D399]"
                : "border-white/[0.1] bg-[#0D0F16] text-[#CBD5E1]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                network === "mainnet" ? "bg-[#10B981]" : "bg-amber-400"
              }`}
            />
            {network === "mainnet" ? "Mainnet" : "Testnet"}
          </button>

          {/* Full 2-button network selector on tablet & desktop */}
          <div
            role="group"
            aria-label="Network selector"
            className="hidden rounded-full border border-white/[0.08] bg-[#0D0F16] p-0.5 text-[11px] font-semibold sm:inline-flex"
          >
            <button
              type="button"
              onClick={() => switchNetwork("testnet")}
              className={`rounded-full px-2.5 py-1 transition ${
                network === "testnet"
                  ? "bg-white/[0.12] text-[#F8FAFC]"
                  : "text-[#8E95A9] hover:text-[#F8FAFC]"
              }`}
            >
              Testnet
            </button>
            <button
              type="button"
              onClick={() => switchNetwork("mainnet")}
              className={`rounded-full px-2.5 py-1 transition ${
                network === "mainnet"
                  ? "bg-[#10B981] text-[#041B11]"
                  : "text-[#8E95A9] hover:text-[#F8FAFC]"
              }`}
            >
              Mainnet
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Link
            href="/shield"
            aria-label="Lumio Shield Stealth Receive"
            title="Lumio Shield — One-time stealth receive"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-violet-400 transition hover:border-violet-400/40 hover:text-violet-300 sm:h-9 sm:w-9"
          >
            <Shield className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] sm:h-9 sm:w-9"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            ) : (
              <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
          </button>

          {!isConnected || !address ? (
            <button
              type="button"
              onClick={connect}
              disabled={isConnecting}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#10B981] px-2.5 py-1.5 text-[11px] font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-60 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
            >
              <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              {isConnecting ? "Connecting..." : "Connect"}
            </button>
          ) : (
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {/* Mobile: tapping address pill opens Profile modal (copy, switch, disconnect) */}
              <button
                type="button"
                onClick={openProfile}
                title="Wallet details"
                className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] bg-[#0D0F16] px-2 py-1 font-mono text-[10px] text-[#F8FAFC] transition hover:border-white/20 sm:hidden"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                <span>{formatShortAddress(address, 2, 3)}</span>
              </button>

              {/* Desktop: address copy pill + Profile button */}
              <button
                type="button"
                onClick={handleCopy}
                title="Copy wallet address"
                className="hidden items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#0D0F16] px-3 py-1.5 font-mono text-xs text-[#F8FAFC] transition hover:border-white/20 sm:inline-flex"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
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
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] sm:inline-flex"
              >
                <User className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={disconnect}
                title="Disconnect wallet"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:border-red-500/30 hover:text-red-400 sm:h-8 sm:w-8"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
