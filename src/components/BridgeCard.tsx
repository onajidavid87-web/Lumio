"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import {
  BRIDGE_CHAINS,
  BridgeChainConfig,
  BridgeChainId,
  CctpAttestationResult,
  RecentBridgeTransfer,
  STELLAR_CCTP_TESTNET,
  SavedBridgeContact,
  getBridgeChain,
  loadRecentBridgeTransfers,
  loadSavedContacts,
  removeBridgeContact,
  saveBridgeContact,
  saveRecentBridgeTransfer,
  validateChainAddress,
} from "@/lib/cctp";
import { formatShortAddress, formatStellarAmount } from "@/lib/stellar";
import {
  EVM_TESTNET_CHAINS,
  executeEvmDepositForBurn,
  executeEvmReceiveMessage,
} from "@/lib/cctp-evm";
import {
  buildDepositForBurnXdr,
  buildUsdcApproveXdr,
  submitSorobanXdr,
} from "@/lib/cctp-soroban";
import { getExplorerUrl } from "@/lib/network";
import { USDC_TESTNET_OPTION, getAvailableBalanceForAsset } from "@/lib/swap";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

interface ActiveBridgeProgress {
  stage: "approving" | "burning" | "attesting" | "ready" | "minted" | "error";
  fromChainId: BridgeChainId;
  toChainId: BridgeChainId;
  amount: string;
  recipient: string;
  burnTxHash?: string;
  burnExplorerUrl?: string;
  mintTxHash?: string;
  mintExplorerUrl?: string;
  attestation?: string;
  message?: string;
  pollCount: number;
  error?: string;
}

function ChainIcon({ chainId }: { chainId: BridgeChainId }) {
  const styles: Record<BridgeChainId, { bg: string; label: string }> = {
    stellar: {
      bg: "bg-[#10B981]/18 text-[#34D399] ring-[#10B981]/35",
      label: "✦",
    },
    base: {
      bg: "bg-sky-500/18 text-sky-300 ring-sky-400/35",
      label: "B",
    },
    solana: {
      bg: "bg-violet-500/18 text-violet-300 ring-violet-400/35",
      label: "S",
    },
    ethereum: {
      bg: "bg-indigo-500/18 text-indigo-300 ring-indigo-400/35",
      label: "Ξ",
    },
    arbitrum: {
      bg: "bg-blue-500/18 text-blue-300 ring-blue-400/35",
      label: "A",
    },
  };
  const s = styles[chainId];
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ring-1 ${s.bg}`}
    >
      {s.label}
    </span>
  );
}

export function BridgeCard() {
  const {
    address,
    isConnected,
    isConnecting,
    network,
    snapshot,
    connect,
    refreshBalances,
  } = useWallet();
  const { toast } = useToast();

  const [tab, setTab] = useState<"bridge" | "claim">("bridge");
  const [fromChainId, setFromChainId] = useState<BridgeChainId>("stellar");
  const [toChainId, setToChainId] = useState<BridgeChainId>("base");
  const [pickerSide, setPickerSide] = useState<"from" | "to" | null>(null);

  const [amount, setAmount] = useState("25");
  const [recipient, setRecipient] = useState("");
  const [contacts, setContacts] = useState<SavedBridgeContact[]>([]);
  const [contactLabel, setContactLabel] = useState("");
  const [showSaveContact, setShowSaveContact] = useState(false);

  // External EVM / Solana wallet addresses for one-tap auto-fill
  const [evmAddress, setEvmAddress] = useState<string | null>(null);
  const [solanaAddress, setSolanaAddress] = useState<string | null>(null);
  const [showFeeDetails, setShowFeeDetails] = useState(false);
  const [recentTransfers, setRecentTransfers] = useState<
    RecentBridgeTransfer[]
  >([]);
  const [activeBridge, setActiveBridge] = useState<ActiveBridgeProgress | null>(
    null
  );
  const [bridgeNotice, setBridgeNotice] = useState<string | null>(null);

  // Claim / Attestation tab state
  const [claimSourceChain, setClaimSourceChain] =
    useState<BridgeChainId>("stellar");
  const [claimDestChain, setClaimDestChain] = useState<BridgeChainId>("base");
  const [claimTxHash, setClaimTxHash] = useState("");
  const [isCheckingAttestation, setIsCheckingAttestation] = useState(false);
  const [isMinting, setIsMinting] = useState(false);
  const [claimMintUrl, setClaimMintUrl] = useState<string | null>(null);
  const [attestationResult, setAttestationResult] =
    useState<CctpAttestationResult | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [copiedAttestation, setCopiedAttestation] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      setContacts(loadSavedContacts());
      setRecentTransfers(loadRecentBridgeTransfers(network));
    });
  }, [network]);

  const fromChain = useMemo(() => getBridgeChain(fromChainId), [fromChainId]);
  const toChain = useMemo(() => getBridgeChain(toChainId), [toChainId]);

  const stellarUsdcBalance = useMemo(
    () => getAvailableBalanceForAsset(snapshot, USDC_TESTNET_OPTION),
    [snapshot]
  );

  const numericAmount = Number(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0;

  const recipientValid = recipient.trim()
    ? validateChainAddress(toChain, recipient)
    : null;

  const chainContacts = useMemo(
    () => contacts.filter((c) => c.chainId === toChainId),
    [contacts, toChainId]
  );

  const handleFlipChains = () => {
    setFromChainId(toChainId);
    setToChainId(fromChainId);
    setRecipient("");
    setBridgeNotice(null);
  };

  const handleSelectChain = (chainId: BridgeChainId) => {
    if (pickerSide === "from") {
      if (chainId === toChainId) setToChainId(fromChainId);
      setFromChainId(chainId);
    } else if (pickerSide === "to") {
      if (chainId === fromChainId) setFromChainId(toChainId);
      setToChainId(chainId);
      setRecipient("");
    }
    setPickerSide(null);
    setBridgeNotice(null);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setRecipient(text.trim());
        toast("Address pasted", "success");
      }
    } catch {
      toast("Clipboard access blocked by browser", "error");
    }
  };

  const handleSaveContact = () => {
    if (!recipientValid || !recipient.trim()) return;
    const label = contactLabel.trim() || `${toChain.name} wallet`;
    const next = saveBridgeContact({
      label,
      chainId: toChainId,
      address: recipient.trim(),
    });
    setContacts(next);
    setContactLabel("");
    setShowSaveContact(false);
    toast(`Saved ${label}`, "success");
  };

  const handleConnectEvm = async (fillRecipient = false) => {
    const eth = (
      window as unknown as {
        ethereum?: {
          request: (args: { method: string }) => Promise<string[]>;
        };
      }
    ).ethereum;

    if (!eth) {
      toast(
        "Install MetaMask, Rabby, or Coinbase Wallet for EVM chains",
        "error"
      );
      return;
    }
    try {
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      if (accounts[0]) {
        setEvmAddress(accounts[0]);
        if (fillRecipient) setRecipient(accounts[0]);
        toast(`Connected ${formatShortAddress(accounts[0], 6, 4)}`, "success");
      }
    } catch {
      toast("EVM wallet connection rejected", "error");
    }
  };

  const handleConnectSolana = async (fillRecipient = false) => {
    const win = window as unknown as {
      phantom?: {
        solana?: {
          connect: () => Promise<{ publicKey: { toString: () => string } }>;
        };
      };
      solana?: {
        connect: () => Promise<{ publicKey: { toString: () => string } }>;
      };
    };
    const provider = win.phantom?.solana ?? win.solana;

    if (!provider) {
      toast("Install Phantom or Solflare to connect a Solana wallet", "error");
      return;
    }
    try {
      const resp = await provider.connect();
      const pubkey = resp?.publicKey?.toString?.();
      if (pubkey) {
        setSolanaAddress(pubkey);
        if (fillRecipient) setRecipient(pubkey);
        toast(`Connected ${formatShortAddress(pubkey, 6, 4)}`, "success");
      }
    } catch {
      toast("Solana wallet connection rejected", "error");
    }
  };

  // Auto-poll Circle Iris V2 while activeBridge is in the "attesting" stage
  const activeStage = activeBridge?.stage;
  const activeBurnTxHash = activeBridge?.burnTxHash;
  const activeFromChainId = activeBridge?.fromChainId;
  const activeToChainId = activeBridge?.toChainId;
  const activeAmount = activeBridge?.amount;
  const activeRecipient = activeBridge?.recipient;

  useEffect(() => {
    if (
      activeStage !== "attesting" ||
      !activeBurnTxHash ||
      !activeFromChainId ||
      !activeToChainId
    ) {
      return;
    }

    let cancelled = false;
    const burnHash = activeBurnTxHash;
    const src = getBridgeChain(activeFromChainId);

    const pollOnce = async () => {
      try {
        const res = await fetch(
          `/api/cctp/attestation?sourceDomain=${src.cctpDomain}&txHash=${encodeURIComponent(burnHash)}&network=${network}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as CctpAttestationResult;
        if (cancelled) return;

        if (data.status === "complete" && data.attestation) {
          setActiveBridge((prev) =>
            prev && prev.burnTxHash === burnHash
              ? {
                  ...prev,
                  stage: "ready",
                  attestation: data.attestation,
                  message: data.message,
                }
              : prev
          );
          setRecentTransfers(
            saveRecentBridgeTransfer({
              network,
              fromChainId: activeFromChainId,
              toChainId: activeToChainId,
              amount: activeAmount ?? "USDC",
              recipient: activeRecipient ?? "",
              txHash: burnHash,
              status: "complete",
            })
          );
          toast("Circle Iris attestation ready to mint!", "success");
        } else {
          setActiveBridge((prev) =>
            prev && prev.burnTxHash === burnHash
              ? { ...prev, pollCount: prev.pollCount + 1 }
              : prev
          );
        }
      } catch {
        // retry on next interval
      }
    };

    const timer = window.setInterval(pollOnce, 4000);
    pollOnce();

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    activeStage,
    activeBurnTxHash,
    activeFromChainId,
    activeToChainId,
    activeAmount,
    activeRecipient,
    network,
    toast,
  ]);

  const handleBridgeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBridgeNotice(null);

    if (fromChain.id === "stellar" && !isConnected) {
      await connect();
      return;
    }
    if (fromChain.addressKind === "evm" && !evmAddress) {
      await handleConnectEvm();
      return;
    }
    if (!validAmount) {
      toast("Enter a valid USDC amount", "error");
      return;
    }
    if (!recipientValid) {
      toast(`Enter a valid ${toChain.name} destination address`, "error");
      return;
    }

    // Direct Soroban CCTP execution: Stellar Testnet -> Base / Solana / Ethereum / Arbitrum
    if (fromChain.id === "stellar" && address) {
      if (network !== "testnet") {
        setBridgeNotice(
          "Switch to Testnet in the top bar to run live Soroban CCTP burns. Mainnet CCTP execution will be enabled once audited."
        );
        return;
      }

      if (
        stellarUsdcBalance !== null &&
        Number(amount) > stellarUsdcBalance
      ) {
        setActiveBridge({
          stage: "error",
          fromChainId,
          toChainId,
          amount,
          recipient: recipient.trim(),
          pollCount: 0,
          error: `Insufficient Testnet USDC balance (${formatStellarAmount(stellarUsdcBalance.toFixed(2))} USDC available). Get free Testnet USDC from Circle Faucet or swap XLM → USDC first.`,
        });
        return;
      }

      const trimmedRecipient = recipient.trim();
      setActiveBridge({
        stage: "approving",
        fromChainId,
        toChainId,
        amount,
        recipient: trimmedRecipient,
        pollCount: 0,
      });

      try {
        // Step 1: Approve TokenMessengerMinter on USDC SAC
        const approveXdr = await buildUsdcApproveXdr({
          caller: address,
          amountUsdc: amount,
          network,
        });
        let signedApproveXdr: string;
        try {
          signedApproveXdr = await signTxWithWalletKit(approveXdr, address);
        } catch (kitErr) {
          throw new Error(await parseKitError(kitErr));
        }
        await submitSorobanXdr(signedApproveXdr, network);

        // Step 2: Invoke deposit_for_burn on Circle's TokenMessengerMinter
        setActiveBridge((prev) =>
          prev ? { ...prev, stage: "burning" } : null
        );
        const burnXdr = await buildDepositForBurnXdr({
          caller: address,
          amountUsdc: amount,
          destinationChain: toChain,
          recipientAddress: trimmedRecipient,
          network,
        });
        let signedBurnXdr: string;
        try {
          signedBurnXdr = await signTxWithWalletKit(burnXdr, address);
        } catch (kitErr) {
          throw new Error(await parseKitError(kitErr));
        }
        const { hash: burnTxHash } = await submitSorobanXdr(
          signedBurnXdr,
          network
        );

        // Save transfer immediately & begin auto-polling Circle Iris V2
        setRecentTransfers(
          saveRecentBridgeTransfer({
            network,
            fromChainId,
            toChainId,
            amount,
            recipient: trimmedRecipient,
            txHash: burnTxHash,
            status: "pending",
          })
        );
        setActiveBridge({
          stage: "attesting",
          fromChainId,
          toChainId,
          amount,
          recipient: trimmedRecipient,
          burnTxHash,
          pollCount: 0,
        });
        toast("USDC burned on Stellar — waiting for Circle Iris", "success");
        void refreshBalances();
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not complete Soroban CCTP burn.";
        setActiveBridge({
          stage: "error",
          fromChainId,
          toChainId,
          amount,
          recipient: trimmedRecipient,
          pollCount: 0,
          error: message,
        });
      }
      return;
    }

    // Reverse EVM Testnet -> Stellar (or EVM -> EVM) CCTP V2 burn via window.ethereum
    if (fromChain.addressKind === "evm") {
      if (network !== "testnet") {
        setBridgeNotice(
          "Switch to Testnet in the top bar to run live CCTP V2 EVM burns."
        );
        return;
      }

      const trimmedRecipient = recipient.trim();
      setActiveBridge({
        stage: "approving",
        fromChainId,
        toChainId,
        amount,
        recipient: trimmedRecipient,
        pollCount: 0,
      });

      try {
        const { txHash: burnTxHash, explorerUrl } =
          await executeEvmDepositForBurn({
            sourceChainId: fromChainId,
            destinationChain: toChain,
            amountUsdc: amount,
            recipientAddress: trimmedRecipient,
            onStage: (stage) =>
              setActiveBridge((prev) => (prev ? { ...prev, stage } : null)),
          });

        setRecentTransfers(
          saveRecentBridgeTransfer({
            network,
            fromChainId,
            toChainId,
            amount,
            recipient: trimmedRecipient,
            txHash: burnTxHash,
            status: "pending",
          })
        );
        setActiveBridge({
          stage: "attesting",
          fromChainId,
          toChainId,
          amount,
          recipient: trimmedRecipient,
          burnTxHash,
          burnExplorerUrl: explorerUrl,
          pollCount: 0,
        });
        toast(
          `USDC burned on ${fromChain.name} — waiting for Circle Iris`,
          "success"
        );
      } catch (err) {
        setActiveBridge({
          stage: "error",
          fromChainId,
          toChainId,
          amount,
          recipient: trimmedRecipient,
          pollCount: 0,
          error:
            err instanceof Error
              ? err.message
              : `Could not complete ${fromChain.name} CCTP burn.`,
        });
      }
      return;
    }

    setBridgeNotice(
      `Ready for Circle CCTP burn (${amount} USDC from ${fromChain.name} Domain ${fromChain.cctpDomain} → ${toChain.name} Domain ${toChain.cctpDomain}). Once your source burn tx confirms, paste its hash in the Claim tab to fetch Circle's live Iris attestation.`
    );
  };

  const handleMintEvm = async (params: {
    destinationChainId: BridgeChainId;
    messageHex: string;
    attestationHex: string;
    fromActiveTracker?: boolean;
  }) => {
    setIsMinting(true);
    setClaimError(null);
    setClaimMintUrl(null);
    try {
      const { txHash, explorerUrl } = await executeEvmReceiveMessage({
        destinationChainId: params.destinationChainId,
        messageHex: params.messageHex,
        attestationHex: params.attestationHex,
      });
      if (params.fromActiveTracker) {
        setActiveBridge((prev) =>
          prev
            ? {
                ...prev,
                stage: "minted",
                mintTxHash: txHash,
                mintExplorerUrl: explorerUrl,
              }
            : null
        );
      } else {
        setClaimMintUrl(explorerUrl);
      }
      toast(
        `USDC mint submitted on ${getBridgeChain(params.destinationChainId).name}!`,
        "success"
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not submit mint tx.";
      if (params.fromActiveTracker) {
        toast(msg, "error");
      } else {
        setClaimError(msg);
      }
    } finally {
      setIsMinting(false);
    }
  };

  const handleCheckAttestation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCheckingAttestation(true);
    setClaimError(null);
    setAttestationResult(null);

    try {
      const src = getBridgeChain(claimSourceChain);
      const res = await fetch(
        `/api/cctp/attestation?sourceDomain=${src.cctpDomain}&txHash=${encodeURIComponent(claimTxHash.trim())}&network=${network}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not check Circle Iris attestation.");
      }
      const result = data as CctpAttestationResult;
      setAttestationResult(result);
      if (result.status === "complete" || result.status === "pending") {
        const updated = saveRecentBridgeTransfer({
          network,
          fromChainId: claimSourceChain,
          toChainId: claimSourceChain === "stellar" ? "base" : "stellar",
          amount: "USDC",
          recipient: "",
          txHash: claimTxHash.trim(),
          status: result.status,
        });
        setRecentTransfers(updated);
      }
    } catch (err) {
      setClaimError(
        err instanceof Error ? err.message : "Attestation lookup failed."
      );
    } finally {
      setIsCheckingAttestation(false);
    }
  };

  const handleCopyAttestation = async () => {
    if (!attestationResult?.attestation) return;
    await navigator.clipboard.writeText(attestationResult.attestation);
    setCopiedAttestation(true);
    toast("Signed attestation copied", "success");
    setTimeout(() => setCopiedAttestation(false), 1600);
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      {/* Crisp Xebra-inspired editorial header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Bridge native USDC
          </h1>
          <p className="mt-1 text-sm text-[#8E95A9]">
            Move real USDC between Stellar and other chains via Circle CCTP.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-white/[0.09] bg-[#12141C] p-1">
          <button
            type="button"
            onClick={() => setTab("bridge")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === "bridge"
                ? "bg-[#10B981] text-[#041B11]"
                : "text-[#8E95A9] hover:text-[#F8FAFC]"
            }`}
          >
            Bridge
          </button>
          <button
            type="button"
            onClick={() => setTab("claim")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === "claim"
                ? "bg-[#10B981] text-[#041B11]"
                : "text-[#8E95A9] hover:text-[#F8FAFC]"
            }`}
          >
            Claim
          </button>
        </div>
      </div>

      {tab === "bridge" ? (
        <section className="fintech-hero rounded-3xl p-5 sm:p-6">
          <form onSubmit={handleBridgeSubmit} className="space-y-4">
            {/* From -> Animated Token Flow -> To */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#8E95A9]">
                  From
                </span>
                <button
                  type="button"
                  onClick={() => setPickerSide("from")}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-white/[0.09] bg-[#171A25] px-3 py-2.5 text-left transition hover:border-white/25"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ChainIcon chainId={fromChain.id} />
                    <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {fromChain.name}
                    </span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#8E95A9]" />
                </button>
              </div>

              {/* Animated Xebra-style USDC stream + flip button */}
              <div className="flex flex-col items-center pt-5">
                <button
                  type="button"
                  onClick={handleFlipChains}
                  aria-label="Flip bridge direction"
                  title="Swap source and destination chains"
                  className="group relative flex h-9 w-16 items-center justify-center rounded-full border border-white/[0.08] bg-[#0D0F16] transition hover:border-[#10B981]/45 sm:w-20"
                >
                  <div className="lumio-token-stream flex items-center gap-1.5 overflow-hidden px-2 group-hover:opacity-0">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        style={{ animationDelay: `${i * 0.65}s` }}
                        className="lumio-token-dot flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#10B981]/25 font-mono text-[9px] font-bold text-[#34D399]"
                      >
                        $
                      </span>
                    ))}
                  </div>
                  <ArrowLeftRight className="absolute h-3.5 w-3.5 text-[#34D399] opacity-0 transition group-hover:opacity-100" />
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#8E95A9]">
                  To
                </span>
                <button
                  type="button"
                  onClick={() => setPickerSide("to")}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-white/[0.09] bg-[#171A25] px-3 py-2.5 text-left transition hover:border-white/25"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ChainIcon chainId={toChain.id} />
                    <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {toChain.name}
                    </span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#8E95A9]" />
                </button>
              </div>
            </div>

            {/* You send (Recessed soft well) */}
            <div className="rounded-2xl border border-white/[0.07] bg-[#171A25] px-4 py-3.5">
              <div className="mb-1.5 flex items-center justify-between text-xs text-[#8E95A9]">
                <span>You send</span>
                {fromChain.id === "stellar" &&
                  isConnected &&
                  stellarUsdcBalance !== null && (
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">
                        Balance:{" "}
                        {formatStellarAmount(stellarUsdcBalance.toFixed(2))}
                      </span>
                      {stellarUsdcBalance > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setAmount(
                              stellarUsdcBalance.toFixed(2).replace(/\.?0+$/, "")
                            )
                          }
                          className="rounded-md bg-[#10B981]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#34D399]"
                        >
                          Max
                        </button>
                      )}
                    </div>
                  )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setBridgeNotice(null);
                  }}
                  placeholder="0.00"
                  required
                  className="w-full min-w-0 bg-transparent font-mono text-2xl font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:outline-none tabular-nums"
                />
                <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#2775CA]/30 bg-[#12141C] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2775CA]/20 font-bold text-[11px] text-[#2775CA]">
                    $
                  </span>
                  USDC
                </span>
              </div>
            </div>

            {/* Recipient address with inline Paste pill + Saved contacts */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="bridge-recipient"
                  className="font-medium text-[#8E95A9]"
                >
                  Their {toChain.name} address
                </label>
                {recipientValid === true && (
                  <span className="font-medium text-[#34D399]">
                    Valid {toChain.name} address
                  </span>
                )}
                {recipientValid === false && (
                  <span className="font-medium text-red-400">
                    Invalid {toChain.name} address
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#171A25] px-3.5 py-2.5 focus-within:border-[#10B981]/60">
                <input
                  id="bridge-recipient"
                  type="text"
                  value={recipient}
                  onChange={(e) => {
                    setRecipient(e.target.value);
                    setBridgeNotice(null);
                  }}
                  placeholder={toChain.addressPlaceholder}
                  className="w-full min-w-0 bg-transparent font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.1] bg-[#12141C] px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1] transition hover:border-white/25 hover:text-[#F8FAFC]"
                >
                  <ClipboardPaste className="h-3 w-3" />
                  Paste
                </button>
              </div>

              {/* One-tap destination wallet auto-fill + save contact */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                {toChain.id === "stellar" ? (
                  isConnected && address ? (
                    <button
                      type="button"
                      onClick={() => setRecipient(address)}
                      className="font-medium text-[#34D399] underline-offset-2 hover:underline"
                    >
                      Use my connected Stellar wallet
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => connect()}
                      className="font-medium text-[#34D399] underline-offset-2 hover:underline"
                    >
                      Connect a Stellar wallet to fill this in
                    </button>
                  )
                ) : toChain.addressKind === "evm" ? (
                  evmAddress ? (
                    <button
                      type="button"
                      onClick={() => setRecipient(evmAddress)}
                      className="font-medium text-[#34D399] underline-offset-2 hover:underline"
                    >
                      Use {formatShortAddress(evmAddress, 6, 4)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConnectEvm(true)}
                      className="font-medium text-[#34D399] underline-offset-2 hover:underline"
                    >
                      Connect a {toChain.name} wallet to fill this in
                    </button>
                  )
                ) : solanaAddress ? (
                  <button
                    type="button"
                    onClick={() => setRecipient(solanaAddress)}
                    className="font-medium text-[#34D399] underline-offset-2 hover:underline"
                  >
                    Use {formatShortAddress(solanaAddress, 6, 4)}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConnectSolana(true)}
                    className="font-medium text-[#34D399] underline-offset-2 hover:underline"
                  >
                    Connect a Solana wallet to fill this in
                  </button>
                )}

                {recipientValid && !showSaveContact && (
                  <button
                    type="button"
                    onClick={() => setShowSaveContact(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8E95A9] hover:text-[#F8FAFC]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save receiver
                  </button>
                )}
              </div>

              {showSaveContact && (
                <div className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#0D0F16] p-2">
                  <input
                    type="text"
                    value={contactLabel}
                    onChange={(e) => setContactLabel(e.target.value)}
                    placeholder="Nickname (e.g. My Base wallet)"
                    className="w-full bg-transparent px-2 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveContact}
                    className="rounded-full bg-[#10B981] px-3 py-1 text-[11px] font-semibold text-[#041B11]"
                  >
                    Save
                  </button>
                </div>
              )}

              {chainContacts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {chainContacts.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0D0F16] px-2.5 py-1 text-[11px] text-[#CBD5E1]"
                    >
                      <button
                        type="button"
                        onClick={() => setRecipient(c.address)}
                        className="font-medium hover:text-[#34D399]"
                      >
                        {c.label}
                      </button>
                      <button
                        type="button"
                        onClick={() => setContacts(removeBridgeContact(c.id))}
                        aria-label={`Remove ${c.label}`}
                        className="text-[#6B7280] hover:text-red-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* They get about + expandable Fee & Security details */}
            <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-3.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[#8E95A9]">They get about</p>
                  <p className="mt-0.5 text-[11px] text-[#6B7280]">
                    1:1 native USDC · Est. {toChain.etaLabel}
                  </p>
                </div>
                <p className="font-mono text-base font-semibold text-[#F8FAFC] tabular-nums">
                  {validAmount ? formatStellarAmount(amount) : "—"}{" "}
                  <span className="text-xs font-medium text-[#8E95A9]">
                    USDC
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowFeeDetails((prev) => !prev)}
                className="mt-2.5 flex w-full items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px] font-medium text-[#8E95A9] transition hover:text-[#F8FAFC]"
              >
                <span>Fee &amp; security breakdown</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showFeeDetails ? "rotate-180" : ""}`}
                />
              </button>

              {showFeeDetails && (
                <div className="mt-2.5 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#8E95A9]">Lumio protocol fee</span>
                    <span className="font-mono font-semibold text-[#34D399]">
                      $0.00
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8E95A9]">Network gas</span>
                    <span className="font-mono text-[#F8FAFC]">
                      {fromChain.id === "stellar"
                        ? "~0.0001 XLM"
                        : `Standard ${fromChain.name} gas`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8E95A9]">Bridge protocol</span>
                    <span className="font-mono text-[#F8FAFC]">
                      Circle CCTP V2 (Non-custodial)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8E95A9]">
                      Stellar TokenMessenger
                    </span>
                    <span className="font-mono text-[#CBD5E1]">
                      {formatShortAddress(
                        STELLAR_CCTP_TESTNET.tokenMessengerMinter,
                        6,
                        6
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {activeBridge && (
              <div className="space-y-3 rounded-2xl border border-white/[0.1] bg-[#0D0F16] p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F8FAFC]">
                    {activeBridge.stage === "error"
                      ? "Bridge paused"
                      : activeBridge.stage === "minted"
                        ? "Native USDC minted!"
                        : activeBridge.stage === "ready"
                          ? "Attestation ready to mint"
                          : "Live bridge progress"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveBridge(null)}
                    aria-label="Dismiss bridge tracker"
                    className="text-[#6B7280] hover:text-[#F8FAFC]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {activeBridge.stage === "error" ? (
                  <div className="flex items-start gap-2 text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span className="leading-relaxed">
                      {activeBridge.error}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {[
                      {
                        key: "approve",
                        label: "1. Approve USDC allowance",
                        done:
                          activeBridge.stage === "burning" ||
                          activeBridge.stage === "attesting" ||
                          activeBridge.stage === "ready" ||
                          activeBridge.stage === "minted",
                        active: activeBridge.stage === "approving",
                      },
                      {
                        key: "burn",
                        label: `2. Burn USDC on ${getBridgeChain(activeBridge.fromChainId).name} CCTP`,
                        done:
                          activeBridge.stage === "attesting" ||
                          activeBridge.stage === "ready" ||
                          activeBridge.stage === "minted",
                        active: activeBridge.stage === "burning",
                      },
                      {
                        key: "attest",
                        label:
                          activeBridge.stage === "attesting"
                            ? `3. Circle Iris attesting (check #${activeBridge.pollCount + 1})`
                            : "3. Circle Iris attestation signed",
                        done:
                          activeBridge.stage === "ready" ||
                          activeBridge.stage === "minted",
                        active: activeBridge.stage === "attesting",
                      },
                    ].map((s) => (
                      <div key={s.key} className="flex items-center gap-2.5">
                        {s.done ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                        ) : s.active ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#34D399]" />
                        ) : (
                          <span className="h-4 w-4 shrink-0 rounded-full border border-white/15" />
                        )}
                        <span
                          className={
                            s.done || s.active
                              ? "font-medium text-[#F8FAFC]"
                              : "text-[#6B7280]"
                          }
                        >
                          {s.label}
                        </span>
                      </div>
                    ))}

                    {activeBridge.burnTxHash && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                        <a
                          href={
                            activeBridge.burnExplorerUrl ??
                            `${getExplorerUrl(network)}/tx/${activeBridge.burnTxHash}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#34D399] hover:underline"
                        >
                          Burn tx{" "}
                          {formatShortAddress(activeBridge.burnTxHash, 8, 6)}
                          <ExternalLink className="h-3 w-3" />
                        </a>

                        {activeBridge.stage === "minted" &&
                          activeBridge.mintExplorerUrl && (
                            <a
                              href={activeBridge.mintExplorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-1 text-[11px] font-semibold text-[#34D399] ring-1 ring-[#10B981]/30 hover:underline"
                            >
                              View mint tx
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}

                        {activeBridge.stage === "ready" &&
                          activeBridge.attestation &&
                          activeBridge.message &&
                          EVM_TESTNET_CHAINS[activeBridge.toChainId] && (
                            <button
                              type="button"
                              disabled={isMinting}
                              onClick={() =>
                                handleMintEvm({
                                  destinationChainId: activeBridge.toChainId,
                                  messageHex: activeBridge.message!,
                                  attestationHex: activeBridge.attestation!,
                                  fromActiveTracker: true,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-3 py-1 text-[11px] font-semibold text-[#041B11] disabled:opacity-50"
                            >
                              {isMinting && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              Mint on{" "}
                              {getBridgeChain(activeBridge.toChainId).name}
                            </button>
                          )}

                        {activeBridge.stage === "ready" &&
                          activeBridge.attestation &&
                          !EVM_TESTNET_CHAINS[activeBridge.toChainId] && (
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(
                                  activeBridge.attestation!
                                );
                                toast("Signed attestation copied", "success");
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-1 text-[11px] font-semibold text-[#34D399] ring-1 ring-[#10B981]/30"
                            >
                              <Copy className="h-3 w-3" />
                              Copy attestation
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {bridgeNotice && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs leading-relaxed text-[#A7F3D0]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                <span>{bridgeNotice}</span>
              </div>
            )}

            {/* Full-pill primary CTA */}
            <button
              type="submit"
              disabled={
                activeBridge?.stage === "approving" ||
                activeBridge?.stage === "burning" ||
                (fromChain.id === "stellar" && isConnecting) ||
                (fromChain.id === "stellar" &&
                  isConnected &&
                  (!validAmount || recipientValid === false))
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] px-5 py-3.5 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {activeBridge?.stage === "approving" ||
              activeBridge?.stage === "burning" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wallet className="h-4 w-4" />
              )}
              {activeBridge?.stage === "approving"
                ? "Step 1/2: Approve USDC in wallet..."
                : activeBridge?.stage === "burning"
                  ? "Step 2/2: Confirm CCTP burn in wallet..."
                  : fromChain.id === "stellar" && !isConnected
                    ? isConnecting
                      ? "Connecting wallet..."
                      : "Connect Stellar wallet to continue"
                    : fromChain.addressKind === "evm" && !evmAddress
                      ? `Connect ${fromChain.name} wallet`
                      : `Bridge ${validAmount ? amount : ""} USDC to ${toChain.name}`}
            </button>

            <p className="text-center text-[11px] text-[#8E95A9]">
              Nothing is paid yet. Lumio never holds your keys or funds.
            </p>
          </form>
        </section>
      ) : (
        /* Claim / Circle Iris Attestation Lookup */
        <section className="fintech-hero rounded-3xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              Claim a transfer
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#8E95A9]">
              Transfer pending? Paste any Circle CCTP burn transaction hash to
              check live attestation status from Circle Iris.
            </p>
          </div>

          <form onSubmit={handleCheckAttestation} className="space-y-3.5">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#8E95A9]">
                Source chain
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BRIDGE_CHAINS.map((chain) => (
                  <button
                    key={chain.id}
                    type="button"
                    onClick={() => setClaimSourceChain(chain.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      claimSourceChain === chain.id
                        ? "bg-[#10B981] text-[#041B11]"
                        : "border border-white/[0.08] bg-[#171A25] text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {chain.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="claim-tx-hash"
                className="block text-xs font-medium text-[#8E95A9]"
              >
                Burn transaction hash
              </label>
              <input
                id="claim-tx-hash"
                type="text"
                value={claimTxHash}
                onChange={(e) => setClaimTxHash(e.target.value)}
                placeholder="Paste source chain transaction hash..."
                required
                className="w-full rounded-2xl border border-white/[0.09] bg-[#171A25] px-4 py-3 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
              />
            </div>

            {claimError && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{claimError}</span>
              </div>
            )}

            {attestationResult && (
              <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#0D0F16] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#8E95A9]">Circle Iris status</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                      attestationResult.status === "complete"
                        ? "bg-[#10B981]/15 text-[#34D399]"
                        : attestationResult.status === "pending"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-white/[0.07] text-[#8E95A9]"
                    }`}
                  >
                    {attestationResult.status === "complete" && (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {attestationResult.status === "complete"
                      ? "Attestation ready"
                      : attestationResult.status === "pending"
                        ? "Attesting..."
                        : "Not found yet"}
                  </span>
                </div>

                {attestationResult.attestation && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleCopyAttestation}
                      className="inline-flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#171A25] px-3 py-2 font-mono text-[11px] text-[#CBD5E1] hover:border-white/20"
                    >
                      <span className="truncate">
                        {attestationResult.attestation.slice(0, 28)}...
                      </span>
                      {copiedAttestation ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0 text-[#8E95A9]" />
                      )}
                    </button>

                    {attestationResult.status === "complete" &&
                      attestationResult.message &&
                      network === "testnet" && (
                        <div className="space-y-2 rounded-xl border border-[#10B981]/20 bg-[#171A25] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-[#8E95A9]">
                              Destination EVM chain
                            </span>
                            <div className="flex gap-1">
                              {(["base", "ethereum", "arbitrum"] as const).map(
                                (cid) => (
                                  <button
                                    key={cid}
                                    type="button"
                                    onClick={() => setClaimDestChain(cid)}
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                      claimDestChain === cid
                                        ? "bg-[#10B981] text-[#041B11]"
                                        : "border border-white/[0.08] text-[#8E95A9] hover:text-[#F8FAFC]"
                                    }`}
                                  >
                                    {getBridgeChain(cid).name}
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isMinting}
                            onClick={() =>
                              handleMintEvm({
                                destinationChainId: claimDestChain,
                                messageHex: attestationResult.message!,
                                attestationHex: attestationResult.attestation!,
                              })
                            }
                            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-50"
                          >
                            {isMinting && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            {isMinting
                              ? "Submitting mint tx..."
                              : `Mint native USDC on ${getBridgeChain(claimDestChain).name}`}
                          </button>

                          {claimMintUrl && (
                            <a
                              href={claimMintUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#34D399] hover:underline"
                            >
                              Mint submitted — view on explorer
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      )}
                  </div>
                )}

                <div className="border-t border-white/[0.06] pt-2.5 text-[11px] text-[#8E95A9]">
                  Stellar MessageTransmitter:{" "}
                  <span className="font-mono text-[#CBD5E1]">
                    {formatShortAddress(
                      STELLAR_CCTP_TESTNET.messageTransmitter,
                      8,
                      6
                    )}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isCheckingAttestation || !claimTxHash.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] px-5 py-3.5 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isCheckingAttestation && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {isCheckingAttestation
                ? "Checking Circle Iris..."
                : "Check attestation"}
            </button>
          </form>
        </section>
      )}

      {/* Recent bridge transfers — Xebra-inspired history card */}
      <section className="fintech-card rounded-3xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Recent transfers
          </h2>
          {recentTransfers.length > 0 && (
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#8E95A9]">
              {recentTransfers.length}
            </span>
          )}
        </div>

        {!isConnected && recentTransfers.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#171A25] px-4 py-5 text-center">
            <p className="text-xs text-[#8E95A9]">
              Connect your wallet or check a CCTP hash to track recent transfers.
            </p>
            <button
              type="button"
              onClick={() => connect()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#12141C] px-4 py-1.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#10B981]/50"
            >
              <Wallet className="h-3.5 w-3.5 text-[#34D399]" />
              Connect wallet
            </button>
          </div>
        ) : recentTransfers.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#171A25] px-4 py-5 text-center">
            <p className="text-xs text-[#8E95A9]">
              No bridge transfers tracked on{" "}
              {network === "testnet" ? "Testnet" : "Mainnet"} yet.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentTransfers.map((tr) => {
              const src = getBridgeChain(tr.fromChainId);
              const dst = getBridgeChain(tr.toChainId);
              return (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#171A25] px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#F8FAFC]">
                        {src.name} → {dst.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          tr.status === "complete"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-amber-500/15 text-amber-500"
                        }`}
                      >
                        {tr.status === "complete" ? "Attested" : "Pending"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-[#8E95A9]">
                      {formatShortAddress(tr.txHash, 10, 8)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setClaimSourceChain(tr.fromChainId);
                      setClaimTxHash(tr.txHash);
                      setTab("claim");
                    }}
                    className="shrink-0 rounded-full border border-white/[0.1] bg-[#12141C] px-3 py-1 text-[11px] font-semibold text-[#34D399] transition hover:border-[#10B981]/50"
                  >
                    Inspect
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Burn, attest, mint — Xebra-inspired 3-step explainer */}
      <section className="fintech-card rounded-3xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Burn, attest, mint
          </h2>
          <a
            href="https://developers.circle.com/stablecoins/cctp-getting-started"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#34D399] hover:underline"
          >
            Circle CCTP
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[
            {
              step: "1",
              title: "You sign once",
              desc: "Native USDC is burned on the source chain via CCTP.",
            },
            {
              step: "2",
              title: "Circle attests",
              desc: "Circle Iris verifies finality and signs the attestation.",
            },
            {
              step: "3",
              title: "Native mint",
              desc: "Real native USDC lands at the destination—no wrapped IOUs.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-white/[0.06] bg-[#171A25] p-3.5"
            >
              <div className="mb-1.5 flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#10B981]/15 font-mono text-[11px] font-semibold text-[#34D399]">
                  {item.step}
                </span>
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  {item.title}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#8E95A9]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Custom Chain Selector Modal */}
      {pickerSide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select network"
          onClick={() => setPickerSide(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
        >
          <section
            onClick={(e) => e.stopPropagation()}
            className="fintech-hero lumio-fade-in w-full max-w-sm rounded-3xl p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                Select {pickerSide === "from" ? "source" : "destination"} chain
              </h2>
              <button
                type="button"
                onClick={() => setPickerSide(null)}
                aria-label="Close chain selector"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              {BRIDGE_CHAINS.map((chain: BridgeChainConfig) => {
                const active =
                  (pickerSide === "from" && chain.id === fromChainId) ||
                  (pickerSide === "to" && chain.id === toChainId);
                return (
                  <button
                    key={chain.id}
                    type="button"
                    onClick={() => handleSelectChain(chain.id)}
                    className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left transition ${
                      active
                        ? "bg-[#10B981]/15 ring-1 ring-[#10B981]/35"
                        : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <ChainIcon chainId={chain.id} />
                      <div>
                        <p className="text-sm font-semibold text-[#F8FAFC]">
                          {chain.name}
                        </p>
                        <p className="text-[11px] text-[#8E95A9]">
                          CCTP Domain {chain.cctpDomain} · {chain.etaLabel}
                        </p>
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 text-[#10B981]" />}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
