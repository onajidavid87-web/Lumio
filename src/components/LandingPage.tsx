"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownUp,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Mail,
  Moon,
  Shield,
  Sun,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { ChainLogo, CoinLogo } from "@/components/CoinLogo";
import { useTheme } from "@/context/ThemeContext";
import { useWallet } from "@/context/WalletContext";
import { BridgeChainId } from "@/lib/cctp";

type PreviewTab = "wallet" | "swap" | "bridge" | "email" | "shield";

const PREVIEW_TABS: { id: PreviewTab; label: string }[] = [
  { id: "wallet", label: "Wallet" },
  { id: "swap", label: "Swap" },
  { id: "bridge", label: "Bridge" },
  { id: "email", label: "Email" },
  { id: "shield", label: "Shield" },
];

const ECOSYSTEM_COINS = [
  { code: "XLM", isNative: true },
  { code: "USDC", isNative: false },
  { code: "EURC", isNative: false },
  { code: "AQUA", isNative: false },
  { code: "yXLM", isNative: false },
];

const ECOSYSTEM_CHAINS: { id: BridgeChainId; label: string }[] = [
  { id: "base", label: "Base" },
  { id: "ethereum", label: "Ethereum" },
  { id: "arbitrum", label: "Arbitrum" },
  { id: "solana", label: "Solana" },
];

const SUPPORTED_WALLETS = [
  { name: "Freighter", logo: "/logos/wallets/freighter.png" },
  { name: "Varial Mobile", logo: "/logos/wallets/varial.png" },
  { name: "WalletConnect v2", logo: "/logos/wallets/walletconnect.png" },
  { name: "Lobstr", logo: "/logos/wallets/lobstr.png" },
  { name: "xBull", logo: "/logos/wallets/xbull.png" },
  { name: "Albedo", logo: "/logos/wallets/albedo.png" },
];

function InteractiveStage() {
  const [tab, setTab] = useState<PreviewTab>("wallet");
  const [hidden, setHidden] = useState(false);
  const [swapFlipped, setSwapFlipped] = useState(false);
  const [bridgeDest, setBridgeDest] = useState<BridgeChainId>("base");

  const destLabel =
    ECOSYSTEM_CHAINS.find((c) => c.id === bridgeDest)?.label ?? "Base";

  return (
    <div className="fintech-hero rounded-[30px] p-5 sm:p-6">
      {/* Stage mode switcher */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Lumio product preview"
          className="inline-flex rounded-full border border-white/[0.1] bg-[#0D0F16] p-1"
        >
          {PREVIEW_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${active
                  ? "lumio-silver-glass"
                  : "text-[#8E95A9] hover:text-[#F8FAFC]"
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-semibold text-[#10B981]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
          Stellar Mainnet
        </span>
      </div>

      {/* Stage body */}
      {tab === "wallet" && (
        <div className="space-y-3.5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#12141C] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#8E95A9]">
                Total balance
              </span>
              <button
                type="button"
                onClick={() => setHidden((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#171A25] px-2.5 py-1 text-[11px] font-medium text-[#8E95A9] transition hover:text-[#F8FAFC]"
              >
                {hidden ? (
                  <Eye className="h-3 w-3" />
                ) : (
                  <EyeOff className="h-3 w-3" />
                )}
                {hidden ? "Show" : "Hide"}
              </button>
            </div>
            <p className="mt-1.5 font-mono text-3xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
              {hidden ? "••••••" : "$14,820.45"}
            </p>
            <p className="mt-1 text-xs text-[#8E95A9]">
              Non-custodial live Horizon balances
            </p>
          </div>

          <div className="space-y-2">
            {[
              {
                code: "XLM",
                name: "Stellar Lumens",
                bal: "24,500.00",
                usd: "$9,800.00",
                isNative: true,
              },
              {
                code: "USDC",
                name: "USD Coin",
                bal: "4,250.00",
                usd: "$4,250.00",
                isNative: false,
              },
              {
                code: "AQUA",
                name: "Aquarius",
                bal: "185,400",
                usd: "$770.45",
                isNative: false,
              },
            ].map((asset) => (
              <div
                key={asset.code}
                className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#171A25] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-3">
                  <CoinLogo
                    code={asset.code}
                    isNative={asset.isNative}
                    size="md"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">
                      {asset.code}
                    </p>
                    <p className="text-xs text-[#8E95A9]">{asset.name}</p>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-sm font-semibold text-[#F8FAFC]">
                    {hidden ? "••••" : asset.bal}
                  </p>
                  <p className="text-xs text-[#8E95A9]">
                    {hidden ? "••••" : asset.usd}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "swap" && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-4">
            <div className="flex items-center justify-between text-xs text-[#8E95A9]">
              <span>You pay</span>
              <span>Horizon path-finding</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <span className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                {swapFlipped ? "500.00" : "1,000"}
              </span>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#12141C] py-1.5 pl-2 pr-3 text-sm font-semibold text-[#F8FAFC]">
                <CoinLogo
                  code={swapFlipped ? "USDC" : "XLM"}
                  isNative={!swapFlipped}
                  size="sm"
                />
                {swapFlipped ? "USDC" : "XLM"}
              </div>
            </div>
          </div>

          <div className="-my-1.5 flex justify-center">
            <button
              type="button"
              onClick={() => setSwapFlipped((v) => !v)}
              aria-label="Flip preview swap pair"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.12] bg-[#12141C] text-[#8E95A9] transition hover:border-[#10B981]/50 hover:text-[#10B981]"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#10B981]/30 bg-[#171A25] p-4">
            <div className="flex items-center justify-between text-xs text-[#8E95A9]">
              <span>You receive</span>
              <span className="font-medium text-[#10B981]">
                Best route · 0% Lumio fee
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <span className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                {swapFlipped ? "1,254.96" : "398.42"}
              </span>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#12141C] py-1.5 pl-2 pr-3 text-sm font-semibold text-[#F8FAFC]">
                <CoinLogo
                  code={swapFlipped ? "XLM" : "USDC"}
                  isNative={swapFlipped}
                  size="sm"
                />
                {swapFlipped ? "XLM" : "USDC"}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#12141C] px-3.5 py-2.5 text-xs text-[#8E95A9]">
            <span>Route</span>
            <span className="font-mono text-[#F8FAFC]">
              {swapFlipped
                ? "USDC → SDEX + AMM → XLM"
                : "XLM → SDEX + AMM → USDC"}
            </span>
          </div>
        </div>
      )}

      {tab === "bridge" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-3.5">
              <span className="text-xs text-[#8E95A9]">From chain</span>
              <div className="mt-2 flex items-center gap-2">
                <ChainLogo chainId="stellar" size="sm" />
                <span className="text-sm font-semibold text-[#F8FAFC]">
                  Stellar
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-3.5">
              <span className="text-xs text-[#8E95A9]">To chain</span>
              <div className="mt-2 flex items-center gap-2">
                <ChainLogo chainId={bridgeDest} size="sm" />
                <span className="text-sm font-semibold text-[#F8FAFC]">
                  {destLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ECOSYSTEM_CHAINS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setBridgeDest(c.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${bridgeDest === c.id
                  ? "border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]"
                  : "border-white/[0.08] bg-[#12141C] text-[#8E95A9] hover:text-[#F8FAFC]"
                  }`}
              >
                <ChainLogo chainId={c.id} size="xs" />
                {c.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-4">
            <div className="flex items-center justify-between text-xs text-[#8E95A9]">
              <span>Native burn & mint</span>
              <span className="font-medium text-[#10B981]">Circle CCTP V2</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between">
              <span className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                500.00
              </span>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#12141C] py-1.5 pl-2 pr-3 text-sm font-semibold text-[#F8FAFC]">
                <CoinLogo code="USDC" size="sm" />
                USDC
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#12141C] px-3.5 py-2.5 text-xs text-[#8E95A9]">
            <span>Settlement</span>
            <span className="font-mono text-[#F8FAFC]">
              ~20 sec · Native 1:1 USDC
            </span>
          </div>
        </div>
      )}

      {tab === "email" && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#10B981]" />
                <span className="text-sm font-semibold text-[#F8FAFC]">
                  Send funds to any email
                </span>
              </div>
              <span className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                Claim link
              </span>
            </div>
            <div className="mt-3 rounded-xl border border-white/[0.08] bg-[#12141C] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8E95A9]">To</span>
                <span className="font-mono text-[#F8FAFC]">
                  friend@gmail.com
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                  25.00
                </span>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#171A25] py-1 pl-1.5 pr-2.5 text-xs font-semibold text-[#F8FAFC]">
                  <CoinLogo code="USDC" size="xs" />
                  USDC
                </div>
              </div>
              <p className="mt-2 text-xs italic text-[#8E95A9]">
                &ldquo;Dinner last night — click to claim!&rdquo;
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#12141C] px-3.5 py-2.5 text-xs text-[#8E95A9]">
            <span>Recipient claims with</span>
            <span className="font-semibold text-[#F8FAFC]">
              Any Stellar, EVM, or Solana wallet
            </span>
          </div>
        </div>
      )}

      {tab === "shield" && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#10B981]" />
                <span className="text-sm font-semibold text-[#F8FAFC]">
                  One-time stealth address
                </span>
              </div>
              <span className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                Fresh key
              </span>
            </div>
            <p className="mt-3 break-all rounded-xl border border-white/[0.08] bg-[#12141C] px-3 py-2.5 font-mono text-xs text-[#CBD5E1]">
              GD7X9K...LUMIO...STEALTH...4V8Q2P
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-[#8E95A9]">
              Receive XLM without exposing your main wallet address. Sweep 100%
              of funds into your main account with one atomic merge.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-white/[0.08] bg-[#12141C] p-3">
              <p className="font-semibold text-[#F8FAFC]">Zero server keys</p>
              <p className="mt-0.5 text-[#8E95A9]">Generated in your browser</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#12141C] p-3">
              <p className="font-semibold text-[#F8FAFC]">Press H anytime</p>
              <p className="mt-0.5 text-[#8E95A9]">Instant balance masking</p>
            </div>
          </div>
        </div>
      )}

      {/* Stage footer link */}
      <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3.5">
        <span className="text-xs text-[#8E95A9]">
          Interactive preview · Live on Mainnet & Testnet
        </span>
        <Link
          href={tab === "wallet" || tab === "email" ? "/wallet" : `/${tab}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] transition hover:opacity-80"
        >
          {tab === "email"
            ? "Try Send to Email"
            : `Open ${tab.charAt(0).toUpperCase() + tab.slice(1)}`}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function LandingPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { isConnected, isConnecting, connect } = useWallet();

  const handleConnectWallet = async () => {
    if (isConnected) {
      router.push("/wallet");
      return;
    }
    await connect();
    router.push("/wallet");
  };

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip">
      {/* Top floating pill navbar matching the app */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="lumio-nav-pill mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-full border border-white/[0.1] bg-[#10131D]/85 px-3 py-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_16px_44px_-14px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:px-4">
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

          <nav
            aria-label="Product sections"
            className="hidden items-center gap-1 md:flex"
          >
            {[
              { href: "/wallet", label: "Wallet" },
              { href: "/swap", label: "Swap" },
              { href: "/bridge", label: "Bridge" },
              { href: "/trade", label: "Trade" },
              { href: "/pools", label: "Pools" },
              { href: "/shield", label: "Shield" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#8E95A9] transition hover:bg-white/[0.04] hover:text-[#F8FAFC]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:text-[#F8FAFC]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleConnectWallet}
              disabled={isConnecting}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#041B11] transition sm:text-sm"
            >
              <Wallet className="h-3.5 w-3.5" />
              {isConnecting ? "Connecting..." : "Connect wallet"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
        {/* Hero: Editorial headline + live interactive product stage */}
        <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <h1 className="text-4xl font-semibold leading-[1.06] tracking-[-0.04em] text-[#F8FAFC] sm:text-5xl lg:text-[54px]">
              One non-custodial home for Stellar trading and multichain USDC.
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-[#8E95A9] sm:text-lg">
              Manage balances, send USDC to any email with a claim link, swap
              through Horizon path-finding, trade live DEX order books, bridge
              across chains, and receive privately — directly from your wallet.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleConnectWallet}
                disabled={isConnecting}
                className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-6 py-3 text-sm font-semibold text-[#041B11] transition"
              >
                <Wallet className="h-4 w-4" />
                {isConnecting ? "Connecting..." : "Connect wallet"}
              </button>

              <Link
                href="/bridge"
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#171A25] px-5 py-3 text-sm font-semibold text-[#F8FAFC] transition hover:border-white/25"
              >
                <Globe className="h-4 w-4 text-[#10B981]" />
                Bridge USDC
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[#8E95A9]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                Zero custody
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                ~5s finality
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                0% platform swap fee
              </span>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <InteractiveStage />
          </div>
        </section>

        {/* Quiet official asset & chain strip */}
        <section
          aria-label="Supported assets and chains"
          className="mt-14 border-y border-white/[0.08] py-5 sm:mt-20"
        >
          <div className="flex flex-col items-start justify-between gap-3.5 lg:flex-row lg:items-center">
            <p className="shrink-0 text-xs font-medium text-[#8E95A9]">
              Verified assets & chains
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {ECOSYSTEM_COINS.map((coin) => (
                <span
                  key={coin.code}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#171A25] py-1 pl-1.5 pr-2.5 text-xs font-medium text-[#F8FAFC]"
                >
                  <CoinLogo
                    code={coin.code}
                    isNative={coin.isNative}
                    size="xs"
                  />
                  {coin.code}
                </span>
              ))}
              {ECOSYSTEM_CHAINS.map((chain) => (
                <span
                  key={chain.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#171A25] py-1 pl-1.5 pr-2.5 text-xs font-medium text-[#F8FAFC]"
                >
                  <ChainLogo chainId={chain.id} size="xs" />
                  {chain.label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Asymmetric editorial capability layout (7/5 then 5/7) */}
        <section className="mt-14 space-y-6 sm:mt-20">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-3xl">
              Everything you need on Stellar, without hopping between five tabs.
            </h2>
            <p className="text-sm leading-relaxed text-[#8E95A9] sm:text-base">
              Every action builds a real on-chain Stellar or Soroban transaction
              that you review and sign in your own wallet.
            </p>
          </div>

          {/* Row 1: 7 / 5 split */}
          <div className="grid gap-5 lg:grid-cols-12">
            <article className="fintech-card flex min-w-0 flex-col justify-between rounded-[26px] p-6 sm:p-7 lg:col-span-7">
              <div className="space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                  <Globe className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  Native multichain USDC bridge
                </h3>
                <p className="max-w-md text-sm leading-relaxed text-[#8E95A9]">
                  Move real Circle USDC between Stellar Soroban and Base,
                  Ethereum, Arbitrum, or Solana via CCTP V2. Native burn and
                  mint with no wrapped tokens or liquidity lockups.
                </p>

                {/* Bridge route visual */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#12141C] px-3.5 py-3">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                    <ChainLogo chainId="stellar" size="sm" />
                    Stellar
                  </div>
                  <div className="hidden h-px flex-1 bg-gradient-to-r from-[#10B981]/50 via-[#38BDF8]/50 to-[#10B981]/50 sm:block" />
                  <span className="rounded-full bg-[#10B981]/12 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#10B981]">
                    CCTP V2 · 1:1
                  </span>
                  <div className="hidden h-px flex-1 bg-gradient-to-r from-[#10B981]/50 via-[#38BDF8]/50 to-[#10B981]/50 sm:block" />
                  <div className="flex items-center -space-x-1.5">
                    {(
                      ["base", "ethereum", "arbitrum", "solana"] as BridgeChainId[]
                    ).map((chain) => (
                      <span
                        key={chain}
                        className="rounded-full ring-2 ring-white/[0.12]"
                      >
                        <ChainLogo chainId={chain} size="xs" />
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4">
                <span className="font-mono text-xs text-[#8E95A9]">
                  Soroban ↔ EVM & Solana
                </span>
                <Link
                  href="/bridge"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] hover:opacity-80"
                >
                  Open Bridge
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>

            <article className="fintech-card flex min-w-0 flex-col justify-between rounded-[26px] p-6 sm:p-7 lg:col-span-5">
              <div className="space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                  <Shield className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  Shield
                </h3>
                <p className="text-sm leading-relaxed text-[#8E95A9]">
                  Spin up a fresh one-time Stellar receive address in one tap so
                  senders never see your main portfolio, then sweep 100% of XLM
                  with an atomic account merge.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4">
                <span className="text-xs text-[#8E95A9]">
                  Press{" "}
                  <kbd className="rounded border border-white/[0.12] bg-[#171A25] px-1.5 py-0.5 font-mono text-[11px] text-[#F8FAFC]">
                    H
                  </kbd>{" "}
                  to mask balances
                </span>
                <Link
                  href="/shield"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] hover:opacity-80"
                >
                  Open Shield
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          </div>

          {/* Row 2: 5 / 7 split */}
          <div className="grid gap-5 lg:grid-cols-12">
            <article className="fintech-card flex min-w-0 flex-col justify-between rounded-[26px] p-6 sm:p-7 lg:col-span-5">
              <div className="space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  AMM liquidity pools
                </h3>
                <p className="text-sm leading-relaxed text-[#8E95A9]">
                  Deposit and withdraw directly from native Stellar
                  constant-product liquidity pools with live reserve ratios and
                  pool share tracking.
                </p>

                <div className="mt-4 space-y-2">
                  {[
                    { a: "XLM", b: "USDC", label: "XLM / USDC" },
                    { a: "XLM", b: "AQUA", label: "XLM / AQUA" },
                  ].map((pool) => (
                    <div
                      key={pool.label}
                      className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#12141C] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center -space-x-1.5">
                          <CoinLogo code={pool.a} isNative size="xs" />
                          <CoinLogo code={pool.b} size="xs" />
                        </div>
                        <span className="text-xs font-semibold text-[#F8FAFC]">
                          {pool.label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#10B981]">
                        0.30% fee
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4">
                <span className="font-mono text-xs text-[#8E95A9]">
                  Native Stellar AMM
                </span>
                <Link
                  href="/pools"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] hover:opacity-80"
                >
                  View Pools
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>

            <article className="fintech-card flex min-w-0 flex-col justify-between rounded-[26px] p-6 sm:p-7 lg:col-span-7">
              <div className="space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  Live DEX order books & instant path-finding swaps
                </h3>
                <p className="max-w-lg text-sm leading-relaxed text-[#8E95A9]">
                  Place limit buy and sell orders on Stellar&apos;s built-in
                  decentralized exchange, inspect real-time depth and issuer
                  TOML verification, or execute strict-send and strict-receive
                  swaps across the deepest on-chain path.
                </p>

                {/* Mini order book depth preview */}
                <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-white/[0.08] bg-[#12141C] p-3 font-mono text-[11px] sm:gap-3 sm:p-3.5">
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-[10px] font-semibold text-[#10B981]">
                      Bids (USDC/XLM)
                    </p>
                    {[
                      { p: "2.5120", w: "w-4/5" },
                      { p: "2.5105", w: "w-3/5" },
                      { p: "2.5090", w: "w-11/12" },
                    ].map((row) => (
                      <div
                        key={row.p}
                        className="relative flex justify-between overflow-hidden rounded px-2 py-1"
                      >
                        <span
                          className={`absolute inset-y-0 left-0 bg-[#10B981]/15 ${row.w}`}
                        />
                        <span className="relative text-[#10B981]">{row.p}</span>
                        <span className="relative text-[#8E95A9]">Live</span>
                      </div>
                    ))}
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-[10px] font-semibold text-rose-400">
                      Asks (USDC/XLM)
                    </p>
                    {[
                      { p: "2.5145", w: "w-3/4" },
                      { p: "2.5160", w: "w-2/3" },
                      { p: "2.5180", w: "w-10/12" },
                    ].map((row) => (
                      <div
                        key={row.p}
                        className="relative flex justify-between overflow-hidden rounded px-2 py-1"
                      >
                        <span
                          className={`absolute inset-y-0 right-0 bg-rose-500/15 ${row.w}`}
                        />
                        <span className="relative text-rose-400">{row.p}</span>
                        <span className="relative text-[#8E95A9]">Live</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                <div className="flex items-center gap-4">
                  <Link
                    href="/swap"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] hover:opacity-80"
                  >
                    Instant Swap
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href="/trade"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#F8FAFC] hover:text-[#10B981]"
                  >
                    Order Book
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href="/markets"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E95A9] hover:text-[#F8FAFC]"
                  >
                    Markets
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <span className="font-mono text-xs text-[#8E95A9]">
                  Horizon SDEX · Live depth
                </span>
              </div>
            </article>
          </div>

          {/* Row 3: Send to Email + Bulk & Stream (6 / 6 split) */}
          <div className="grid gap-5 lg:grid-cols-12">
            <article className="fintech-card flex min-w-0 flex-col justify-between rounded-[26px] p-6 sm:p-7 lg:col-span-6">
              <div className="space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                  <Mail className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  Send crypto to any email address
                </h3>
                <p className="text-sm leading-relaxed text-[#8E95A9]">
                  No wallet address needed. Enter a recipient&apos;s email,
                  choose USDC or USDT for their preferred chain, add a note, and
                  send a non-custodial claim link they can claim with any
                  wallet.
                </p>

                <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#12141C] p-4">
                  <div className="flex items-center justify-between text-xs text-[#8E95A9]">
                    <span>David sent you</span>
                    <span className="font-mono text-[#10B981]">
                      Ready to claim
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                      25.00 USDC
                    </span>
                    <div className="flex items-center -space-x-1.5">
                      <CoinLogo code="USDC" size="xs" />
                      <CoinLogo code="USDT" size="xs" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs">
                <span className="font-mono text-[#8E95A9]">
                  Zero claim fee · Non-custodial
                </span>
                <Link
                  href="/wallet"
                  className="inline-flex items-center gap-1 font-semibold text-[#10B981] hover:opacity-80"
                >
                  Try Send to Email
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>

            <article className="fintech-card flex min-w-0 flex-col justify-between rounded-[26px] p-6 sm:p-7 lg:col-span-6">
              <div className="space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                  Bulk payouts & payment streams
                </h3>
                <p className="text-sm leading-relaxed text-[#8E95A9]">
                  Upload a CSV or add recipients to pay up to 100 Stellar
                  wallets in one atomic signature — or schedule hourly, daily,
                  weekly, or monthly time-locked payment streams.
                </p>

                <div className="mt-4 space-y-2 rounded-2xl border border-white/[0.08] bg-[#12141C] p-4 font-mono text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#F8FAFC]">6 recipients · CSV</span>
                    <span className="text-[#10B981]">1 signature</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#8E95A9]">
                    <span>Instant bulk or scheduled unlocks</span>
                    <span className="text-[#F8FAFC]">3,000 USDC</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs">
                <span className="font-mono text-[#8E95A9]">
                  Up to 100 ops · Auto-claimable fallback
                </span>
                <Link
                  href="/wallet"
                  className="inline-flex items-center gap-1 font-semibold text-[#10B981] hover:opacity-80"
                >
                  Open Bulk / Stream
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* Non-custodial & Wallet Compatibility strip */}
        <section className="fintech-card mt-14 rounded-[26px] p-6 sm:mt-20 sm:p-8">
          <div className="grid items-center gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-2 lg:col-span-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#10B981]">
                <KeyRound className="h-4 w-4" />
                Non-custodial by design
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-[#F8FAFC] sm:text-2xl">
                Connect the Stellar wallet you already trust.
              </h2>
              <p className="text-sm leading-relaxed text-[#8E95A9]">
                Your secret keys never touch Lumio. Sign every swap, transfer,
                trustline, and bridge burn directly in your desktop or mobile
                wallet.
              </p>
            </div>

            <div className="flex min-w-0 flex-wrap gap-2 lg:col-span-6 lg:justify-end">
              {SUPPORTED_WALLETS.map((wallet) => (
                <span
                  key={wallet.name}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#171A25] py-1.5 pl-2 pr-3.5 text-xs font-medium text-[#F8FAFC]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={wallet.logo}
                    alt={`${wallet.name} logo`}
                    className="h-5 w-5 shrink-0 rounded-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                  {wallet.name}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="fintech-hero mt-14 rounded-[28px] p-7 text-center sm:mt-20 sm:p-11">
          <h2 className="mx-auto max-w-xl text-2xl font-semibold tracking-[-0.03em] text-[#F8FAFC] sm:text-4xl">
            Ready to try Stellar at full speed?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#8E95A9] sm:text-base">
            Open your wallet on Mainnet or switch to Testnet with one tap to
            explore every feature risk-free.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/wallet"
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-6 py-3 text-sm font-semibold text-[#041B11] transition"
            >
              Open Lumio
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href="/markets"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#171A25] px-5 py-3 text-sm font-semibold text-[#F8FAFC] transition hover:border-white/25"
            >
              Explore live markets
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08] py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#8E95A9] sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <Image
              src="/lumio-logo.jpg"
              alt="Lumio"
              width={20}
              height={20}
              className="h-5 w-5 rounded-full object-cover"
            />
            <span className="font-medium text-[#8E95A9]">© 2026 Lumio</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/wallet" className="hover:text-[#F8FAFC]">
              Wallet
            </Link>
            <Link href="/swap" className="hover:text-[#F8FAFC]">
              Swap
            </Link>
            <Link href="/bridge" className="hover:text-[#F8FAFC]">
              Bridge
            </Link>
            <Link href="/trade" className="hover:text-[#F8FAFC]">
              Trade
            </Link>
            <Link href="/pools" className="hover:text-[#F8FAFC]">
              Pools
            </Link>
            <Link href="/shield" className="hover:text-[#F8FAFC]">
              Shield
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
