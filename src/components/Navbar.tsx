"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  Shield,
  Sun,
  User,
  Wallet,
} from "lucide-react";
import { usePrivacy } from "@/context/PrivacyContext";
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
  const { hideBalances, toggleHideBalances } = usePrivacy();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <header className="pointer-events-none sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="lumio-nav-pill pointer-events-auto mx-auto flex max-w-4xl items-center justify-between gap-2 rounded-full border border-white/[0.1] bg-[#10131D]/85 px-2.5 py-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_16px_44px_-14px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:px-3.5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link href="/" className="flex items-center gap-2 pl-0.5">
            <Image
              src="/lumio-logo.jpg"
              alt="Lumio logo"
              width={32}
              height={32}
              priority
              className="h-8 w-8 rounded-full border border-white/[0.12] object-cover"
            />
            <span className="text-base font-semibold tracking-tight text-[#F8FAFC] sm:text-lg">
              Lumio
            </span>
          </Link>

          <div
            role="group"
            aria-label="Network selector"
            className="inline-flex rounded-full border border-white/[0.08] bg-[#0D0F16] p-0.5 text-[11px] font-semibold"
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

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href="/shield"
            aria-label="Lumio Shield Stealth Receive"
            title="Lumio Shield — One-time stealth receive"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-violet-400 transition hover:border-violet-400/40 hover:text-violet-300 sm:h-9 sm:w-9"
          >
            <Shield className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </Link>

          <button
            type="button"
            onClick={toggleHideBalances}
            aria-label={hideBalances ? "Show balances" : "Hide balances"}
            title={
              hideBalances
                ? "Show balances (shortcut: H)"
                : "Hide balances (shortcut: H)"
            }
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition sm:h-9 sm:w-9 ${
              hideBalances
                ? "border-violet-500/40 bg-violet-500/15 text-violet-400"
                : "border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] hover:border-white/20 hover:text-[#F8FAFC]"
            }`}
          >
            {hideBalances ? (
              <EyeOff className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            ) : (
              <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] sm:h-9 sm:w-9"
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
              className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-60 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
            >
              <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              {isConnecting ? "Connecting..." : "Connect"}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                title="Copy wallet address"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#0D0F16] px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC] transition hover:border-white/20 sm:px-3"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC]"
              >
                <User className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={disconnect}
                title="Disconnect wallet"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:border-red-500/30 hover:text-red-400"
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
