"use client";

import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Droplets,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import {
  calculateXlmReserves,
  formatShortAddress,
  formatStellarAmount,
} from "@/lib/stellar";

export function AccountBanner() {
  const {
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
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const scrollToAddAsset = () => {
    const el = document.getElementById("add-asset");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const reserves =
    snapshot && snapshot.isFunded ? calculateXlmReserves(snapshot) : null;

  return (
    <section className="fintech-card relative overflow-hidden rounded-3xl p-6 sm:p-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#10B981]/[0.08] blur-3xl"
      />

      <div className="relative space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-[#8E95A9]">Total balance</p>

            {!isConnected || !address ? (
              <p className="text-4xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums sm:text-5xl">
                0.00{" "}
                <span className="text-xl font-medium text-[#8E95A9] sm:text-2xl">
                  XLM
                </span>
              </p>
            ) : isLoadingBalances && !snapshot ? (
              <div className="h-12 w-52 animate-pulse rounded-xl bg-white/[0.06]" />
            ) : (
              <p className="text-4xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums sm:text-5xl">
                {reserves
                  ? formatStellarAmount(String(reserves.totalXlm))
                  : "0.00"}{" "}
                <span className="text-xl font-medium text-[#8E95A9] sm:text-2xl">
                  XLM
                </span>
              </p>
            )}
          </div>

          {isConnected && address && (
            <button
              type="button"
              onClick={refreshBalances}
              disabled={isLoadingBalances}
              aria-label="Refresh balances"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-[#1A1D28] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoadingBalances ? "animate-spin text-[#10B981]" : ""}`}
              />
            </button>
          )}
        </div>

        {isConnected && address && reserves && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <div>
              <span className="text-[#8E95A9]">Available </span>
              <span className="font-medium text-[#F8FAFC] tabular-nums">
                {formatStellarAmount(String(reserves.availableXlm))} XLM
              </span>
            </div>
            <div>
              <span className="text-[#8E95A9]">Reserved </span>
              <span className="font-medium text-[#F8FAFC] tabular-nums">
                {reserves.reservedXlm.toFixed(1)} XLM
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

        {!isConnected && (
          <p className="max-w-md text-sm leading-relaxed text-[#8E95A9]">
            Connect a Stellar wallet on Testnet to view all your balances and
            add assets in one tap.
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
          <div className="rounded-2xl border border-white/[0.08] bg-[#1A1D28] p-4">
            <p className="text-sm font-medium text-[#F8FAFC]">
              Your Testnet wallet needs XLM to get started
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#8E95A9]">
              New Stellar accounts need at least 1 XLM to activate. Grab free
              test XLM now.
            </p>
            <button
              type="button"
              onClick={fundTestnetAccount}
              disabled={isFunding}
              className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60"
            >
              <Droplets className="h-4 w-4" />
              {isFunding ? "Adding test XLM..." : "Get test XLM"}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!isConnected ? (
            <button
              type="button"
              onClick={connect}
              disabled={isConnecting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-5 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-60 sm:flex-none"
            >
              <Wallet className="h-4 w-4" />
              {isConnecting ? "Connecting wallet..." : "Connect wallet"}
            </button>
          ) : (
            <button
              type="button"
              onClick={scrollToAddAsset}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-5 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              Add asset
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
