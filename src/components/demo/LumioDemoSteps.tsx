"use client";

import React from "react";
import Image from "next/image";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ArrowUpRight,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  Gift,
  Globe,
  Loader2,
  Moon,
  QrCode,
  Send,
  Shield,
  TrendingUp,
  Wallet,
  BarChart3,
  Droplets,
} from "lucide-react";
import { ChainLogo, CoinLogo } from "@/components/CoinLogo";
import {
  Cursor,
  DemoStep,
  ease,
  glide,
  typed,
} from "@/components/demo/StepWindow";
import "./lumio-demo.css";

function DemoChrome({
  activeTab,
  children,
}: {
  activeTab: "Wallet" | "Swap" | "Bridge" | "Shield";
  children: React.ReactNode;
}) {
  const dock = [
    { label: "Wallet", icon: Wallet },
    { label: "Swap", icon: ArrowLeftRight },
    { label: "Bridge", icon: Globe },
    { label: "Trade", icon: TrendingUp },
    { label: "Market", icon: BarChart3 },
    { label: "Pool", icon: Droplets },
  ] as const;

  return (
    <div className="ldem-stage">
      {/* Floating Top Pill Navbar */}
      <div className="ldem-nav">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Image
              src="/lumio-logo.jpg"
              alt="Lumio"
              width={28}
              height={28}
              className="h-7 w-7 rounded-full border border-slate-200 object-cover"
            />
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">
              Lumio
            </span>
          </div>
          <div className="inline-flex rounded-full border border-slate-200/80 bg-slate-100/90 p-0.5 text-[11px] font-semibold">
            <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-900 shadow-xs">
              Testnet
            </span>
            <span className="px-2.5 py-0.5 text-slate-500">Mainnet</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-full border ${
              activeTab === "Shield"
                ? "border-violet-400/50 bg-violet-500/15 text-violet-600"
                : "border-slate-200 bg-slate-50 text-violet-500"
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600">
            <Moon className="h-3.5 w-3.5" />
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px] font-medium text-slate-800">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            GAIK...9P4Q
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="absolute inset-x-0 top-[92px] bottom-[78px] flex items-start justify-center px-8">
        <div className="w-[560px]">{children}</div>
      </div>

      {/* Floating Bottom Pill Dock */}
      <div className="ldem-dock">
        {dock.map((item) => {
          const Icon = item.icon;
          const isOn = item.label === activeTab;
          return (
            <span
              key={item.label}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold ${
                isOn ? "ldem-silver" : "text-slate-500"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================
   STEP 1: Wallet, Privacy Mode & Atomic Claimable Balance
   ========================================================= */
function WalletStep({ t }: { t: number }) {
  const HIDE_AT = 1.6;
  const SHOW_AT = 3.1;
  const CLAIM_AT = 4.3;
  const CLAIMED_AT = 4.85;

  const isHidden = t >= HIDE_AT && t < SHOW_AT;
  const isClaiming = t >= CLAIM_AT && t < CLAIMED_AT;
  const isClaimed = t >= CLAIMED_AT;

  const usdcBalance = isClaimed ? "462.50" : "412.50";
  const totalUsd = isClaimed ? "$2,995.20" : "$2,945.20";

  const pointer = glide(
    t,
    [
      [0, 0, 960, 520],
      [0.4, 1.3, 456, 128], // Eye privacy toggle
      [2.6, 3.0, 456, 128], // Click eye again to unhide
      [3.3, 4.0, 816, 366], // Claim +50 USDC button
      [5.0, 5.6, 940, 520], // Rest away
    ],
    [HIDE_AT, SHOW_AT, CLAIM_AT]
  );

  return (
    <DemoChrome activeTab="Wallet">
      <div className="space-y-3.5">
        {/* Hero Total Balance Card */}
        <div className="ldem-hero p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span>Total balance</span>
            <span
              className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
                isHidden
                  ? "bg-violet-500/15 text-violet-600"
                  : "bg-slate-200/70 text-slate-600"
              }`}
            >
              {isHidden ? (
                <EyeOff className="h-3 w-3" />
              ) : (
                <Eye className="h-3 w-3" />
              )}
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-700">
              XLM +4.2%
            </span>
          </div>

          <p className="mt-1 font-sans text-[34px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {isHidden ? "••••••" : totalUsd}
          </p>
          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
            {isHidden ? "•••• XLM" : "9,850.00 XLM · Available 9,847.50 XLM"}
          </p>

          {/* Allocation bar */}
          <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
            <div className="h-full bg-[#10B981]" style={{ width: "80%" }} />
            <div className="h-full bg-[#2775CA]" style={{ width: "16%" }} />
            <div className="h-full bg-[#8B5CF6]" style={{ width: "4%" }} />
          </div>

          {/* 4-button action dock */}
          <div className="mt-3.5 grid grid-cols-4 gap-2">
            {[
              { label: "Deposit", icon: ArrowDownToLine, cls: "text-emerald-600" },
              { label: "Withdraw", icon: ArrowUpFromLine, cls: "text-amber-600" },
              { label: "Send", icon: Send, cls: "text-sky-600" },
              { label: "Receive", icon: QrCode, cls: "text-violet-600" },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.label}
                  className="ldem-well flex items-center justify-center gap-1.5 py-2 text-[11.5px] font-semibold text-slate-800"
                >
                  <Icon className={`h-3.5 w-3.5 ${b.cls}`} />
                  {b.label}
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Claimable Balance */}
        {!isClaimed && (
          <div className="ldem-card flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <Gift className="h-4 w-4" />
              </span>
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900">
                  {isHidden ? "•••• USDC" : "+50.00 USDC"}
                </p>
                <p className="text-[11px] text-slate-500">
                  Pending Claimable Balance · Atomic 1-tap claim
                </p>
              </div>
            </div>
            <span className="ldem-silver inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold">
              {isClaiming && <Loader2 className="h-3 w-3 animate-spin" />}
              {isClaiming ? "Claiming..." : "Claim"}
            </span>
          </div>
        )}

        {/* Layered Assets */}
        <div className="ldem-card space-y-2 p-4">
          <p className="text-xs font-semibold text-slate-900">Your assets</p>
          {[
            {
              code: "XLM",
              name: "Stellar Lumens",
              amt: "9,850.00",
              usd: "$2,462.50",
              isNative: true,
            },
            {
              code: "USDC",
              name: "USD Coin",
              amt: usdcBalance,
              usd: `$${usdcBalance}`,
              isNative: false,
            },
            {
              code: "LUM",
              name: "Lumio Testnet",
              amt: "1,400.00",
              usd: "$70.00",
              isNative: false,
            },
          ].map((a) => (
            <div
              key={a.code}
              className="ldem-well flex items-center justify-between px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <CoinLogo code={a.code} isNative={a.isNative} size="md" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {a.code}
                  </p>
                  <p className="text-[10.5px] text-slate-500">{a.name}</p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="text-xs font-semibold text-slate-900">
                  {isHidden ? "••••" : a.amt}
                </p>
                <p className="text-[10.5px] text-slate-500">
                  {isHidden ? "••••" : a.usd}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {isClaimed && (
        <div className="ldem-toast">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          Claimed 50.00 USDC into your wallet
        </div>
      )}

      <Cursor {...pointer} hide={t > 5.4} />
    </DemoChrome>
  );
}

/* =========================================================
   STEP 2: Instant Swap (Horizon Path-Finding)
   ========================================================= */
function SwapStep({ t }: { t: number }) {
  const TYPE_FROM = 0.8;
  const TYPE_TO = 1.5;
  const QUOTE_AT = 1.8;
  const CLICK_AT = 3.2;
  const DONE_AT = 4.5;

  const payText = typed("120", t, TYPE_FROM, TYPE_TO);
  const quoteProgress = ease(t, QUOTE_AT, QUOTE_AT + 0.5);
  const isSwapping = t >= CLICK_AT && t < DONE_AT;
  const isDone = t >= DONE_AT;

  const pointer = glide(
    t,
    [
      [0, 0, 960, 520],
      [0.2, 0.7, 450, 240], // Focus amount input
      [2.3, 3.0, 600, 520], // Glide to Swap CTA
      [4.7, 5.4, 960, 540], // Rest away
    ],
    [0.75, CLICK_AT]
  );

  return (
    <DemoChrome activeTab="Swap">
      <div className="ldem-hero space-y-4 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Swap</h2>
            <p className="text-xs text-slate-500">
              Best route via Stellar Horizon path-finding
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
            Slippage 0.5%
          </span>
        </div>

        {/* You pay */}
        <div className="ldem-well p-4">
          <div className="mb-1.5 flex justify-between text-[11px] text-slate-500">
            <span>You pay</span>
            <span className="font-mono">Balance: 9,850.00 XLM</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {payText || <span className="text-slate-300">0.00</span>}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900">
              <CoinLogo code="XLM" isNative size="xs" />
              XLM
            </span>
          </div>
        </div>

        {/* You receive */}
        <div className="ldem-well p-4">
          <div className="mb-1.5 flex justify-between text-[11px] text-slate-500">
            <span>You receive</span>
            <span className="font-mono text-emerald-700">
              {quoteProgress > 0.2 ? "1 XLM ≈ 4.986 LUM" : "Finding route..."}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span
              className="font-mono text-3xl font-semibold text-slate-900 tabular-nums"
              style={{ opacity: quoteProgress > 0 ? 0.3 + 0.7 * quoteProgress : 0.35 }}
            >
              {quoteProgress > 0
                ? (598.4 * quoteProgress).toFixed(2)
                : "0.00"}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900">
              <CoinLogo code="LUM" size="xs" />
              LUM
            </span>
          </div>
        </div>

        {/* Route summary */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/75 px-4 py-2.5 text-[11.5px] text-slate-600">
          <span>Route: Horizon SDEX + AMM</span>
          <span className="font-mono font-semibold text-emerald-700">
            Min received: 595.40 LUM
          </span>
        </div>

        <div className="ldem-silver flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold">
          {isSwapping && <Loader2 className="h-4 w-4 animate-spin" />}
          {isDone
            ? "Swapped 120 XLM → 598.40 LUM ✓"
            : isSwapping
              ? "Confirming on Stellar Testnet..."
              : "Swap XLM → LUM"}
        </div>

        {isDone && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Confirmed via pathPaymentStrictSend
            </span>
            <span className="font-mono text-[11px]">tx c5adb5be...05bc</span>
          </div>
        )}
      </div>

      <Cursor {...pointer} hide={t > 5.2} />
    </DemoChrome>
  );
}

/* =========================================================
   STEP 3: Multichain USDC Bridge (Circle CCTP V2)
   ========================================================= */
function BridgeStep({ t }: { t: number }) {
  const PASTE_AT = 1.4;
  const BRIDGE_AT = 2.6;
  const BURN_AT = 3.3;
  const ATTEST_AT = 4.3;

  const hasAddress = t >= PASTE_AT;
  const stage =
    t >= ATTEST_AT
      ? "ready"
      : t >= BURN_AT
        ? "attesting"
        : t >= BRIDGE_AT
          ? "burning"
          : "idle";

  const pointer = glide(
    t,
    [
      [0, 0, 960, 520],
      [0.4, 1.2, 816, 366], // Paste button
      [1.8, 2.4, 600, 535], // Bridge 25 USDC to Base
      [4.6, 5.3, 940, 560], // Rest away
    ],
    [PASTE_AT, BRIDGE_AT]
  );

  return (
    <DemoChrome activeTab="Bridge">
      <div className="ldem-hero space-y-3.5 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Bridge native USDC
            </h2>
            <p className="text-xs text-slate-500">
              Circle CCTP V2 · Stellar Domain 27 → Base Domain 6
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            1:1 Native
          </span>
        </div>

        {/* From / To row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="ldem-well flex items-center gap-2.5 px-3.5 py-2.5">
            <ChainLogo chainId="stellar" size="sm" />
            <div>
              <p className="text-[10px] text-slate-500">From</p>
              <p className="text-xs font-semibold text-slate-900">Stellar</p>
            </div>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500">
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </span>
          <div className="ldem-well flex items-center gap-2.5 px-3.5 py-2.5">
            <ChainLogo chainId="base" size="sm" />
            <div>
              <p className="text-[10px] text-slate-500">To</p>
              <p className="text-xs font-semibold text-slate-900">Base</p>
            </div>
          </div>
        </div>

        {/* Amount */}
        <div className="ldem-well flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[11px] text-slate-500">You send</p>
            <p className="font-mono text-2xl font-semibold text-slate-900">25</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#2775CA]/30 bg-white px-3 py-1 text-xs font-semibold text-slate-900">
            <CoinLogo code="USDC" size="xs" />
            USDC
          </span>
        </div>

        {/* Recipient */}
        <div className="ldem-well flex items-center justify-between px-3.5 py-2.5">
          <span className="font-mono text-xs text-slate-700">
            {hasAddress
              ? "0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
              : "0x ..."}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700">
            <ClipboardPaste className="h-3 w-3" />
            Paste
          </span>
        </div>

        {/* Live CCTP progress tracker */}
        {stage !== "idle" ? (
          <div className="space-y-2 rounded-2xl border border-emerald-500/25 bg-white/85 p-3.5 text-xs">
            {[
              { label: "1. Approve USDC SAC allowance", done: true },
              {
                label: "2. Burn USDC on Stellar CCTP",
                done: stage === "attesting" || stage === "ready",
              },
              {
                label:
                  stage === "ready"
                    ? "3. Circle Iris attestation signed"
                    : "3. Circle Iris attesting...",
                done: stage === "ready",
              },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2">
                {s.done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                )}
                <span className="font-medium text-slate-800">{s.label}</span>
              </div>
            ))}
            {stage === "ready" && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                <span className="font-mono text-[11px] text-emerald-700">
                  Domain 27 → Base Sepolia ready
                </span>
                <span className="ldem-silver rounded-full px-3 py-1 text-[11px] font-semibold">
                  Mint on Base
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="ldem-silver flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold">
            Bridge 25 USDC to Base
          </div>
        )}
      </div>

      <Cursor {...pointer} hide={t > 5.2} />
    </DemoChrome>
  );
}

/* =========================================================
   STEP 4: Lumio Shield — One-Time Stealth Receive & Sweep
   ========================================================= */
function ShieldStep({ t }: { t: number }) {
  const SWEEP_AT = 2.2;
  const DONE_AT = 3.8;

  const isSweeping = t >= SWEEP_AT && t < DONE_AT;
  const isDone = t >= DONE_AT;

  const pointer = glide(
    t,
    [
      [0, 0, 960, 520],
      [0.6, 1.9, 600, 505], // Sweep button
      [4.1, 4.9, 950, 540], // Rest away
    ],
    [SWEEP_AT]
  );

  return (
    <DemoChrome activeTab="Shield">
      <div className="ldem-hero space-y-4 p-6">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-violet-700">
              <Shield className="h-3 w-3" />
              Lumio Shield
            </span>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              One-time stealth receive
            </h2>
          </div>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
            Client-side only
          </span>
        </div>

        {/* Disposable address box */}
        <div className="ldem-well space-y-2.5 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">Invoice #14</span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-700">
              {isDone ? "Swept & Closed" : "10,000.00 XLM arrived"}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[11.5px] text-slate-700">
            GD7M4K9Q2W8X5P3V6N1B4C7Z8L2R9T5Y3H6J8K4M9Q2W8X5P3X82Q
          </div>
          <p className="text-[11px] text-slate-500">
            Senders never see your main wallet balance or history.
          </p>
        </div>

        {/* Destination */}
        <div className="ldem-well flex items-center justify-between px-4 py-3 text-xs">
          <span className="text-slate-500">Sweep destination</span>
          <span className="font-mono font-semibold text-slate-900">
            GAIK...9P4Q (Connected wallet)
          </span>
        </div>

        {/* Sweep CTA */}
        <div className="ldem-silver flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-semibold">
          {isSweeping ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUpRight className="h-4 w-4" />
          )}
          {isDone
            ? "Swept 10,000.00 XLM & closed address ✓"
            : isSweeping
              ? "Sweeping 100% of funds via accountMerge..."
              : "Sweep 10,000 XLM & close stealth address"}
        </div>

        {isDone && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Swept cleanly on-ledger · 0 XLM trapped in reserve
            </span>
          </div>
        )}
      </div>

      <Cursor {...pointer} hide={t > 4.8} />
    </DemoChrome>
  );
}

export const LUMIO_DEMO_STEPS: DemoStep[] = [
  { id: "wallet", name: "Wallet & Claim", dur: 6, View: WalletStep },
  { id: "swap", name: "Instant Swap", dur: 6, View: SwapStep },
  { id: "bridge", name: "USDC Bridge", dur: 6, View: BridgeStep },
  { id: "shield", name: "Stealth Sweep", dur: 6, View: ShieldStep },
];
