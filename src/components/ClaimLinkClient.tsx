"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Keypair } from "@stellar/stellar-sdk";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Gift,
  Globe,
  Loader2,
  Moon,
  Sun,
  Wallet,
} from "lucide-react";
import { ChainLogo, CoinLogo } from "@/components/CoinLogo";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { BRIDGE_CHAINS, BridgeChainId, getBridgeChain } from "@/lib/cctp";
import {
  EmailClaimPayload,
  EmailDropLiveStatus,
  checkEmailDropStatus,
  claimEmailDropToStellar,
  decodeClaimPayload,
} from "@/lib/email-claim";
import { getExplorerUrl } from "@/lib/network";
import {
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  formatShortAddress,
  formatStellarAmount,
  isValidStellarIssuer,
  submitSignedXdr,
} from "@/lib/stellar";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

interface InjectedEthereum {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

interface InjectedSolana {
  connect: () => Promise<{ publicKey?: { toString: () => string } }>;
}

export function ClaimLinkClient() {
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const {
    address: stellarAddress,
    isConnected: stellarConnected,
    isConnecting: stellarConnecting,
    network: activeWalletNetwork,
    switchNetwork,
    connect: connectStellar,
    refreshBalances,
  } = useWallet();

  const [payload, setPayload] = useState<EmailClaimPayload | null>(null);
  const [parsedReady, setParsedReady] = useState(false);

  const [liveStatus, setLiveStatus] = useState<EmailDropLiveStatus | null>(
    null
  );
  const [checkingStatus, setCheckingStatus] = useState(false);

  const [selectedChain, setSelectedChain] = useState<BridgeChainId>("stellar");
  const [manualAddress, setManualAddress] = useState("");
  const [evmAddress, setEvmAddress] = useState<string | null>(null);
  const [solanaAddress, setSolanaAddress] = useState<string | null>(null);
  const [isConnectingOther, setIsConnectingOther] = useState(false);

  const [isClaiming, setIsClaiming] = useState(false);
  const [needsTrustline, setNeedsTrustline] = useState(false);
  const [isAddingTrustline, setIsAddingTrustline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(null));
  const [claimResult, setClaimResult] = useState<{
    hash: string;
    amount: string;
  } | null>(null);

  useEffect(() => {
    const readHash = () => {
      const decoded = decodeClaimPayload(window.location.hash || "");
      setPayload(decoded);
      if (decoded?.c) {
        setSelectedChain(decoded.c);
      }
      setParsedReady(true);
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  const dropPublicKey = useMemo(() => {
    if (!payload) return null;
    try {
      return Keypair.fromSecret(payload.s).publicKey();
    } catch {
      return null;
    }
  }, [payload]);

  useEffect(() => {
    if (!payload || !dropPublicKey) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setCheckingStatus(true);
    });
    checkEmailDropStatus({
      dropPublicKey,
      assetCode: payload.a,
      assetIssuer: payload.i,
      network: payload.n,
    })
      .then((res) => {
        if (active) setLiveStatus(res);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [payload, dropPublicKey]);

  const activeChainConfig = getBridgeChain(selectedChain);

  const effectiveDestination = useMemo(() => {
    if (manualAddress.trim()) return manualAddress.trim();
    if (selectedChain === "stellar") return stellarAddress ?? "";
    if (activeChainConfig.addressKind === "evm") return evmAddress ?? "";
    return solanaAddress ?? "";
  }, [
    manualAddress,
    selectedChain,
    stellarAddress,
    activeChainConfig.addressKind,
    evmAddress,
    solanaAddress,
  ]);

  const handleConnectEvm = async () => {
    setError(null);
    setIsConnectingOther(true);
    try {
      const eth = (window as unknown as { ethereum?: InjectedEthereum })
        .ethereum;
      if (!eth) {
        throw new Error(
          "No EVM wallet detected. Install MetaMask, Coinbase Wallet, or Phantom — or paste your 0x address below."
        );
      }
      const accounts = (await eth.request({
        method: "eth_requestAccounts",
      })) as string[];
      if (accounts?.[0]) {
        setEvmAddress(accounts[0]);
        setManualAddress(accounts[0]);
        toast("EVM wallet connected", "success");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not connect EVM wallet."
      );
    } finally {
      setIsConnectingOther(false);
    }
  };

  const handleConnectSolana = async () => {
    setError(null);
    setIsConnectingOther(true);
    try {
      const sol = (
        window as unknown as {
          solana?: InjectedSolana;
          phantom?: { solana?: InjectedSolana };
        }
      ).phantom?.solana ?? (window as unknown as { solana?: InjectedSolana }).solana;
      if (!sol) {
        throw new Error(
          "No Solana wallet detected. Install Phantom or Solflare — or paste your Solana address below."
        );
      }
      const res = await sol.connect();
      const addr = res?.publicKey?.toString();
      if (addr) {
        setSolanaAddress(addr);
        setManualAddress(addr);
        toast("Solana wallet connected", "success");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not connect Solana wallet."
      );
    } finally {
      setIsConnectingOther(false);
    }
  };

  const handleAddTrustlineAndRetry = async () => {
    if (!payload || !payload.i) return;
    setError(null);
    setIsAddingTrustline(true);
    try {
      if (activeWalletNetwork !== payload.n) {
        switchNetwork(payload.n);
      }
      if (!stellarAddress) {
        await connectStellar();
        return;
      }
      const xdr = await buildChangeTrustXdr({
        accountAddress: stellarAddress,
        assetCode: payload.a,
        issuer: payload.i,
      });
      let signed: string;
      try {
        signed = await signTxWithWalletKit(xdr, stellarAddress);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }
      await submitSignedXdr(signed);
      setNeedsTrustline(false);
      toast(`${payload.a} added to your wallet — now claiming!`, "success");
      await handleClaimStellar(stellarAddress);
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setIsAddingTrustline(false);
    }
  };

  const handleClaimStellar = async (overrideDest?: string) => {
    if (!payload) return;
    const dest = (overrideDest ?? effectiveDestination).trim();
    if (!isValidStellarIssuer(dest)) {
      setError("Connect a Stellar wallet or paste a valid Stellar G... address.");
      return;
    }

    setIsClaiming(true);
    setError(null);
    setNeedsTrustline(false);

    try {
      const res = await claimEmailDropToStellar({
        secret: payload.s,
        destinationAddress: dest,
        assetCode: payload.a,
        assetIssuer: payload.i,
        senderRefundAddress: payload.sender,
        network: payload.n,
      });
      setClaimResult({ hash: res.hash, amount: res.claimedAmount });
      setLiveStatus({
        status: "claimed",
        xlmBalance: "0",
        tokenBalance: "0",
      });
      if (stellarConnected) {
        await refreshBalances();
      }
      toast(`Claimed ${payload.amt} ${payload.a}!`, "success");
    } catch (err) {
      const msg = extractStellarErrorMessage(err);
      if (msg.startsWith("NEEDS_TRUSTLINE:")) {
        setNeedsTrustline(true);
        setError(
          `Your Stellar wallet needs a ${payload.a} trustline before receiving it. Add it in 1 click below.`
        );
      } else {
        setError(msg);
      }
    } finally {
      setIsClaiming(false);
    }
  };

  const isNative = payload
    ? payload.a.toUpperCase() === "XLM" || !payload.i
    : true;

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="lumio-nav-pill mx-auto flex max-w-3xl items-center justify-between gap-2 rounded-full border border-white/[0.1] bg-[#10131D]/85 px-3 py-2 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_16px_44px_-14px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:px-4">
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0F16] text-[#8E95A9] transition hover:text-[#F8FAFC]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              href="/wallet"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#171A25] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
            >
              Open Wallet
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        {!parsedReady ? (
          <div className="fintech-hero flex flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#10B981]" />
            <p className="text-sm text-[#8E95A9]">Opening claim link...</p>
          </div>
        ) : !payload ? (
          <div className="fintech-hero space-y-4 rounded-3xl p-7 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold text-[#F8FAFC]">
              Invalid or incomplete claim link
            </h1>
            <p className="text-sm text-[#8E95A9]">
              Make sure you opened the full link from your email, including the
              part after the <code className="font-mono">#</code> symbol.
            </p>
            <Link
              href="/wallet"
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-[#041B11]"
            >
              Go to Lumio Wallet
            </Link>
          </div>
        ) : (
          <section className="fintech-hero space-y-5 rounded-[30px] p-6 sm:p-7">
            {/* Header badge + status */}
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#171A25] px-3 py-1 text-xs font-medium text-[#CBD5E1]">
                <Gift className="h-3.5 w-3.5 text-[#10B981]" />
                Email Transfer
              </span>

              {checkingStatus ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#8E95A9]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking chain...
                </span>
              ) : liveStatus?.status === "claimed" || claimResult ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/15 px-2.5 py-1 text-xs font-semibold text-[#10B981]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Claimed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-xs font-semibold text-[#10B981]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  Ready to claim
                </span>
              )}
            </div>

            {/* Sender + Amount hero */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#12141C] p-5 text-center">
              <div className="mx-auto mb-3 flex w-fit items-center justify-center">
                <CoinLogo
                  code={payload.a}
                  issuer={payload.i}
                  isNative={isNative}
                  size="lg"
                />
              </div>
              <p className="text-sm text-[#8E95A9]">
                <span className="font-semibold text-[#F8FAFC]">
                  {payload.from}
                </span>{" "}
                sent you
              </p>
              <p className="mt-1 font-mono text-4xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
                {formatStellarAmount(payload.amt)} {payload.a}
              </p>

              {payload.note && (
                <p className="mt-3 rounded-xl border border-white/[0.08] bg-[#171A25] px-3.5 py-2 text-xs italic text-[#CBD5E1]">
                  &ldquo;{payload.note}&rdquo;
                </p>
              )}

              <p className="mt-3 text-[11px] text-[#8E95A9]">
                Stellar {payload.n === "mainnet" ? "Mainnet" : "Testnet"} · Zero
                claim fee
              </p>
            </div>

            {/* Claimed confirmation state */}
            {claimResult ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-4 text-center">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-[#10B981]" />
                  <p className="mt-2 text-base font-semibold text-[#F8FAFC]">
                    Funds claimed to your wallet!
                  </p>
                  <p className="mt-1 text-xs text-[#A7F3D0]">
                    {formatStellarAmount(claimResult.amount)} {payload.a} has
                    settled on-chain.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={`${getExplorerUrl(payload.n)}/tx/${claimResult.hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/[0.1] bg-[#171A25] px-4 py-3 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                  >
                    View receipt
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <Link
                    href="/wallet"
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#10B981] px-4 py-3 text-xs font-semibold text-[#041B11]"
                  >
                    Open Wallet
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : liveStatus?.status === "claimed" ? (
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#171A25] p-4 text-center">
                <p className="text-sm font-semibold text-[#F8FAFC]">
                  This link has already been claimed
                </p>
                <p className="text-xs text-[#8E95A9]">
                  The escrowed funds have already been swept on-chain.
                </p>
                <Link
                  href="/wallet"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-5 py-2.5 text-xs font-semibold text-[#041B11]"
                >
                  Open Lumio Wallet
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Multichain selector */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#CBD5E1]">
                    Choose wallet chain to claim
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BRIDGE_CHAINS.map((c) => {
                      const active = selectedChain === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedChain(c.id);
                            setManualAddress("");
                            setError(null);
                            setNeedsTrustline(false);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition ${
                            active
                              ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                              : "border-white/[0.09] bg-[#171A25] text-[#8E95A9] hover:text-[#F8FAFC]"
                          }`}
                        >
                          <ChainLogo chainId={c.id} size="xs" />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Connect wallet button for the selected chain */}
                <div className="space-y-2">
                  {selectedChain === "stellar" ? (
                    <button
                      type="button"
                      onClick={connectStellar}
                      disabled={stellarConnecting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.12] bg-[#171A25] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                    >
                      {stellarConnecting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Wallet className="h-4 w-4 text-[#10B981]" />
                      )}
                      {stellarConnected && stellarAddress
                        ? `Connected: ${formatShortAddress(stellarAddress)}`
                        : "Connect Stellar wallet (Freighter, Varial, Lobstr...)"}
                    </button>
                  ) : activeChainConfig.addressKind === "evm" ? (
                    <button
                      type="button"
                      onClick={handleConnectEvm}
                      disabled={isConnectingOther}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.12] bg-[#171A25] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                    >
                      {isConnectingOther ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ChainLogo chainId={selectedChain} size="xs" />
                      )}
                      {evmAddress
                        ? `Connected ${activeChainConfig.name}: ${formatShortAddress(evmAddress)}`
                        : `Connect ${activeChainConfig.name} wallet (MetaMask, Coinbase...)`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConnectSolana}
                      disabled={isConnectingOther}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.12] bg-[#171A25] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                    >
                      {isConnectingOther ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ChainLogo chainId="solana" size="xs" />
                      )}
                      {solanaAddress
                        ? `Connected Solana: ${formatShortAddress(solanaAddress)}`
                        : "Connect Solana wallet (Phantom, Solflare...)"}
                    </button>
                  )}

                  {/* Manual address input */}
                  <input
                    type="text"
                    value={effectiveDestination}
                    onChange={(e) => setManualAddress(e.target.value)}
                    placeholder={`Or paste your ${activeChainConfig.name} address (${activeChainConfig.addressPlaceholder})`}
                    className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{error}</span>
                  </div>
                )}

                {needsTrustline && (
                  <button
                    type="button"
                    onClick={handleAddTrustlineAndRetry}
                    disabled={isAddingTrustline}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11]"
                  >
                    {isAddingTrustline && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {isAddingTrustline
                      ? `Adding ${payload.a} & claiming...`
                      : `Add ${payload.a} to wallet & claim`}
                  </button>
                )}

                {selectedChain === "stellar" ? (
                  <button
                    type="button"
                    onClick={() => handleClaimStellar()}
                    disabled={isClaiming || !effectiveDestination}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3.5 text-sm font-semibold text-[#041B11] transition disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
                  >
                    {isClaiming && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isClaiming
                      ? "Claiming on Stellar..."
                      : `Claim ${formatStellarAmount(payload.amt)} ${payload.a}`}
                  </button>
                ) : (
                  <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#12141C] p-3.5 text-xs">
                    <p className="leading-relaxed text-[#8E95A9]">
                      These funds are escrowed on Stellar. Claim to your Stellar
                      wallet first, or bridge native USDC directly to{" "}
                      <span className="font-semibold text-[#F8FAFC]">
                        {activeChainConfig.name}
                      </span>{" "}
                      via Lumio&apos;s Circle CCTP V2 Bridge.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedChain("stellar")}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#171A25] px-3 py-2 font-semibold text-[#F8FAFC] hover:border-white/25"
                      >
                        <Wallet className="h-3.5 w-3.5 text-[#10B981]" />
                        Claim on Stellar
                      </button>
                      <Link
                        href="/bridge"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-3 py-2 font-semibold text-[#041B11]"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        Open CCTP Bridge
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
