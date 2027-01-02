"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Loader2,
  Mail,
  Plus,
  Send,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { ChainLogo, CoinLogo } from "@/components/CoinLogo";
import { TokenBadge, TokenSelectModal } from "@/components/TokenSelectModal";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import {
  BulkRecipient,
  STREAM_CADENCE_LABELS,
  StreamCadence,
  buildBulkPaymentXdr,
  buildStreamPaymentXdr,
  parseBulkRecipientsCsv,
  savePaymentStreamRecord,
} from "@/lib/bulk-stream";
import { BRIDGE_CHAINS, BridgeChainId, getBridgeChain } from "@/lib/cctp";
import {
  buildClaimUrl,
  buildFundEmailDropXdr,
  buildMailtoFallbackUrl,
  createEphemeralEscrowKeypair,
  saveSentEmailDrop,
} from "@/lib/email-claim";
import {
  MAINNET_USDC_ISSUER,
  TESTNET_USDC_ISSUER,
  getExplorerUrl,
} from "@/lib/network";
import {
  buildPaymentXdr,
  extractStellarErrorMessage,
  formatStellarAmount,
  isValidStellarIssuer,
  submitSignedXdr,
} from "@/lib/stellar";
import {
  NATIVE_XLM_OPTION,
  buildSwapAssetOptions,
  getAvailableBalanceForAsset,
} from "@/lib/swap";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

type SendMode = "wallet" | "email" | "bulk";
type BulkSubMode = "bulk" | "stream";

type EmailStablecoinCode = "USDC" | "USDT";

const EMAIL_CHAIN_ASSETS: Record<
  BridgeChainId,
  { code: EmailStablecoinCode; name: string }[]
> = {
  stellar: [{ code: "USDC", name: "USD Coin" }],
  base: [{ code: "USDC", name: "USD Coin" }],
  ethereum: [
    { code: "USDC", name: "USD Coin" },
    { code: "USDT", name: "Tether USD" },
  ],
  arbitrum: [
    { code: "USDC", name: "USD Coin" },
    { code: "USDT", name: "Tether USD" },
  ],
  solana: [
    { code: "USDC", name: "USD Coin" },
    { code: "USDT", name: "Tether USD" },
  ],
};

interface EmailSendSuccess {
  txHash: string;
  claimUrl: string;
  mailtoUrl: string;
  recipientEmail: string;
  emailSent: boolean;
  emailInfo?: string;
}

interface BulkSendSuccess {
  kind: BulkSubMode;
  txHash: string;
  totalAmount: number;
  assetCode: string;
  recipientCount: number;
  directCount?: number;
  claimableCount?: number;
  intervals?: number;
  cadence?: StreamCadence;
  finalUnlockIso?: string;
}

function makeRecipientRow(): BulkRecipient {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    address: "",
    amount: "",
    label: "",
  };
}

export function SendModal({ onClose }: { onClose: () => void }) {
  const { address, snapshot, network, refreshBalances } = useWallet();
  const { toast } = useToast();

  const heldOptions = useMemo(() => {
    const all = buildSwapAssetOptions(snapshot);
    return all.filter((opt) => {
      const avail = getAvailableBalanceForAsset(snapshot, opt);
      return opt.isNative || (avail !== null && avail > 0);
    });
  }, [snapshot]);

  const [mode, setMode] = useState<SendMode>("wallet");
  const [selectedAssetId, setSelectedAssetId] = useState(NATIVE_XLM_OPTION.id);
  const [showTokenPicker, setShowTokenPicker] = useState(false);

  // Wallet-address fields
  const [destination, setDestination] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");

  // Email-link fields
  const [recipientEmail, setRecipientEmail] = useState("");
  const [senderName, setSenderName] = useState("");
  const [note, setNote] = useState("");
  const [chain, setChain] = useState<BridgeChainId>("stellar");
  const [emailAssetCode, setEmailAssetCode] =
    useState<EmailStablecoinCode>("USDC");

  // Bulk & Stream fields
  const [bulkSubMode, setBulkSubMode] = useState<BulkSubMode>("bulk");
  const [recipients, setRecipients] = useState<BulkRecipient[]>(() => [
    makeRecipientRow(),
    makeRecipientRow(),
  ]);
  const [showCsvPaste, setShowCsvPaste] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [streamCadence, setStreamCadence] = useState<StreamCadence>("weekly");
  const [streamIntervals, setStreamIntervals] = useState<number>(4);
  const [unlockFirstNow, setUnlockFirstNow] = useState<boolean>(true);
  const [bulkMemo, setBulkMemo] = useState("");

  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(null));
  const [txHash, setTxHash] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<EmailSendSuccess | null>(
    null
  );
  const [bulkSuccess, setBulkSuccess] = useState<BulkSendSuccess | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showTokenPicker) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, showTokenPicker]);

  const activeAsset = useMemo(
    () =>
      heldOptions.find((a) => a.id === selectedAssetId) ?? NATIVE_XLM_OPTION,
    [heldOptions, selectedAssetId]
  );

  const available = useMemo(
    () => getAvailableBalanceForAsset(snapshot, activeAsset),
    [snapshot, activeAsset]
  );

  const emailChainAssets = EMAIL_CHAIN_ASSETS[chain];
  const effectiveEmailAsset = useMemo(
    () =>
      emailChainAssets.find((a) => a.code === emailAssetCode) ??
      emailChainAssets[0],
    [emailChainAssets, emailAssetCode]
  );

  const emailAssetIssuer = useMemo(() => {
    if (effectiveEmailAsset.code === "USDC") {
      return network === "mainnet" ? MAINNET_USDC_ISSUER : TESTNET_USDC_ISSUER;
    }
    const heldUsdt = snapshot?.balances.find(
      (b) => b.assetCode.toUpperCase() === "USDT" && b.assetIssuer
    );
    return heldUsdt?.assetIssuer;
  }, [effectiveEmailAsset.code, network, snapshot]);

  const emailAssetAvailable = useMemo(() => {
    if (!snapshot) return null;
    const match = snapshot.balances.find(
      (b) =>
        b.assetCode.toUpperCase() === effectiveEmailAsset.code &&
        (!emailAssetIssuer || b.assetIssuer === emailAssetIssuer)
    );
    return match ? Number(match.balance) || 0 : 0;
  }, [snapshot, effectiveEmailAsset.code, emailAssetIssuer]);

  const destValid = destination.trim()
    ? isValidStellarIssuer(destination.trim())
    : null;

  const emailValid = recipientEmail.trim()
    ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())
    : null;

  const bulkSummary = useMemo(() => {
    const validRows = recipients.filter(
      (r) => r.address.trim() || r.amount.trim()
    );
    const total = validRows.reduce((sum, r) => {
      const n = Number(r.amount.trim());
      return sum + (Number.isFinite(n) && n > 0 ? n : 0);
    }, 0);
    const ops =
      bulkSubMode === "stream"
        ? validRows.length * streamIntervals
        : validRows.length;
    return { count: validRows.length, total, ops, validRows };
  }, [recipients, bulkSubMode, streamIntervals]);

  const handleWalletSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;
    setIsSending(true);
    setError(null);
    setTxHash(null);

    try {
      const xdr = await buildPaymentXdr({
        sourceAddress: address,
        destination: destination.trim(),
        assetCode: activeAsset.isNative ? undefined : activeAsset.code,
        assetIssuer: activeAsset.isNative ? undefined : activeAsset.issuer,
        amount: amount.trim(),
        memoText: memo.trim() || undefined,
      });

      let signed: string;
      try {
        signed = await signTxWithWalletKit(xdr, address, network);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      const res = await submitSignedXdr(signed);
      await refreshBalances();
      setTxHash(res.hash);
      toast(`Sent ${amount} ${activeAsset.code}`, "success");
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setIsSending(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;
    setIsSending(true);
    setError(null);
    setEmailSuccess(null);

    try {
      const cleanEmail = recipientEmail.trim();
      const cleanName = senderName.trim() || "A Lumio user";
      const cleanNote = note.trim() || undefined;
      const cleanAmount = amount.trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error("Enter a valid recipient email address.");
      }

      if (!emailAssetIssuer) {
        throw new Error(
          `Add a ${effectiveEmailAsset.code} balance on Stellar first, or switch asset to USDC.`
        );
      }

      const escrow = createEphemeralEscrowKeypair();
      const xdr = await buildFundEmailDropXdr({
        senderAddress: address,
        dropPublicKey: escrow.publicKey,
        amount: cleanAmount,
        assetCode: effectiveEmailAsset.code,
        assetIssuer: emailAssetIssuer,
        network,
      });

      let signed: string;
      try {
        signed = await signTxWithWalletKit(xdr, address, network);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      const submitted = await submitSignedXdr(signed);
      await refreshBalances();

      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "https://lumio-linka12.vercel.app";

      const claimUrl = buildClaimUrl(origin, {
        s: escrow.secret,
        n: network,
        a: effectiveEmailAsset.code,
        i: emailAssetIssuer,
        c: chain,
        amt: cleanAmount,
        from: cleanName,
        note: cleanNote,
        sender: address,
      });

      const mailtoUrl = buildMailtoFallbackUrl({
        recipientEmail: cleanEmail,
        senderName: cleanName,
        amount: cleanAmount,
        assetCode: effectiveEmailAsset.code,
        note: cleanNote,
        claimUrl,
      });

      const chainConfig = getBridgeChain(chain);
      let emailSent = false;
      let emailInfo: string | undefined;

      try {
        const emailRes = await fetch("/api/send-claim-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipientEmail: cleanEmail,
            senderName: cleanName,
            amount: cleanAmount,
            assetCode: effectiveEmailAsset.code,
            chainLabel: chainConfig.name,
            note: cleanNote,
            claimUrl,
          }),
        });
        const emailData = (await emailRes.json()) as {
          sent?: boolean;
          message?: string;
        };
        emailSent = Boolean(emailData.sent);
        emailInfo = emailData.message;
      } catch {
        emailSent = false;
        emailInfo =
          "Your transfer is ready. Tap below to send the email from your Mail app or copy the claim link directly.";
      }

      saveSentEmailDrop({
        id: submitted.hash,
        createdAt: new Date().toISOString(),
        recipientEmail: cleanEmail,
        senderName: cleanName,
        amount: cleanAmount,
        assetCode: effectiveEmailAsset.code,
        assetIssuer: emailAssetIssuer,
        chain,
        network,
        note: cleanNote,
        dropPublicKey: escrow.publicKey,
        claimUrl,
        txHash: submitted.hash,
        emailSent,
      });

      setEmailSuccess({
        txHash: submitted.hash,
        claimUrl,
        mailtoUrl,
        recipientEmail: cleanEmail,
        emailSent,
        emailInfo,
      });

      toast(
        emailSent
          ? `Emailed ${cleanAmount} ${effectiveEmailAsset.code} to ${cleanEmail}`
          : `Claim link created for ${cleanEmail}`,
        "success"
      );
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setIsSending(false);
    }
  };

  const handleImportCsv = () => {
    const parsed = parseBulkRecipientsCsv(csvText);
    if (parsed.length === 0) {
      setError(
        "No valid rows found. Format each line as: G...ADDRESS, AMOUNT"
      );
      return;
    }
    setRecipients(parsed.slice(0, 100));
    setCsvText("");
    setShowCsvPaste(false);
    setError(null);
    toast(`Imported ${Math.min(parsed.length, 100)} recipients`, "success");
  };

  const handleCsvFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseBulkRecipientsCsv(content);
      if (parsed.length === 0) {
        setError(
          `No valid recipient rows found in ${file.name}. Include a Stellar G... address and amount on each row.`
        );
        return;
      }
      setRecipients(parsed.slice(0, 100));
      setCsvText("");
      setShowCsvPaste(false);
      setError(null);
      toast(
        `Imported ${Math.min(parsed.length, 100)} recipients from ${file.name}`,
        "success"
      );
    } catch {
      setError("Could not read that CSV file.");
    }
  };

  const handleBulkOrStreamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;
    setIsSending(true);
    setError(null);
    setBulkSuccess(null);

    try {
      const activeRows = recipients.filter(
        (r) => r.address.trim() || r.amount.trim()
      );
      if (activeRows.length === 0) {
        throw new Error("Add at least one recipient with an address and amount.");
      }

      if (bulkSubMode === "bulk") {
        const built = await buildBulkPaymentXdr({
          sourceAddress: address,
          assetCode: activeAsset.isNative ? undefined : activeAsset.code,
          assetIssuer: activeAsset.isNative ? undefined : activeAsset.issuer,
          recipients: activeRows,
          memoText: bulkMemo.trim() || undefined,
          network,
        });

        let signed: string;
        try {
          signed = await signTxWithWalletKit(built.xdr, address, network);
        } catch (kitErr) {
          throw new Error(await parseKitError(kitErr));
        }

        const res = await submitSignedXdr(signed);
        await refreshBalances();

        setBulkSuccess({
          kind: "bulk",
          txHash: res.hash,
          totalAmount: built.totalAmount,
          assetCode: activeAsset.code,
          recipientCount: activeRows.length,
          directCount: built.directCount,
          claimableCount: built.claimableCount,
        });
        toast(
          `Paid ${activeRows.length} recipients (${formatStellarAmount(String(built.totalAmount))} ${activeAsset.code})`,
          "success"
        );
      } else {
        const built = await buildStreamPaymentXdr({
          sourceAddress: address,
          assetCode: activeAsset.isNative ? undefined : activeAsset.code,
          assetIssuer: activeAsset.isNative ? undefined : activeAsset.issuer,
          recipients: activeRows,
          intervals: streamIntervals,
          cadence: streamCadence,
          unlockFirstImmediately: unlockFirstNow,
          memoText: bulkMemo.trim() || undefined,
          network,
        });

        let signed: string;
        try {
          signed = await signTxWithWalletKit(built.xdr, address, network);
        } catch (kitErr) {
          throw new Error(await parseKitError(kitErr));
        }

        const res = await submitSignedXdr(signed);
        await refreshBalances();

        savePaymentStreamRecord({
          id: res.hash,
          createdAt: new Date().toISOString(),
          network,
          assetCode: activeAsset.code,
          totalAmount: String(built.totalAmount),
          recipientCount: activeRows.length,
          intervals: streamIntervals,
          cadence: streamCadence,
          firstUnlockIso: built.firstUnlockIso,
          finalUnlockIso: built.finalUnlockIso,
          txHash: res.hash,
        });

        setBulkSuccess({
          kind: "stream",
          txHash: res.hash,
          totalAmount: built.totalAmount,
          assetCode: activeAsset.code,
          recipientCount: activeRows.length,
          intervals: streamIntervals,
          cadence: streamCadence,
          finalUnlockIso: built.finalUnlockIso,
        });
        toast(
          `Started ${streamIntervals}x ${STREAM_CADENCE_LABELS[streamCadence].toLowerCase()} stream`,
          "success"
        );
      }
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyClaimLink = async () => {
    if (!emailSuccess) return;
    await navigator.clipboard.writeText(emailSuccess.claimUrl);
    setCopiedLink(true);
    toast("Claim link copied", "success");
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const isShowingSuccess =
    (mode === "wallet" && Boolean(txHash)) ||
    (mode === "email" && Boolean(emailSuccess)) ||
    (mode === "bulk" && Boolean(bulkSuccess));

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Send Stellar asset"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      >
        <section
          onClick={(e) => e.stopPropagation()}
          className={`fintech-hero lumio-fade-in flex max-h-[90dvh] w-full flex-col rounded-3xl transition-[max-width] duration-200 ${
            mode === "bulk" && !isShowingSuccess ? "max-w-lg" : "max-w-md"
          }`}
        >
          <div className="shrink-0 px-5 pt-5 sm:px-6 sm:pt-6">
            {isShowingSuccess ? (
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close send modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:text-[#F8FAFC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30">
                      {mode === "email" ? (
                        <Mail className="h-4 w-4" />
                      ) : mode === "bulk" ? (
                        <Users className="h-4 w-4" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-[#F8FAFC]">
                        Send
                      </h2>
                      <p className="text-xs text-[#8E95A9]">
                        {mode === "email"
                          ? "Send funds via email claim link"
                          : mode === "bulk"
                            ? bulkSubMode === "stream"
                              ? "Time-locked payment streams in 1 signature"
                              : "Pay up to 100 wallets in 1 atomic transaction"
                            : `Transfer assets on Stellar ${network === "mainnet" ? "Mainnet" : "Testnet"}`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close send modal"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:text-[#F8FAFC]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Mode Switcher: Wallet | Email | Bulk / Stream */}
                <div
                  role="tablist"
                  aria-label="Send method"
                  className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-white/[0.09] bg-[#0D0F16] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "wallet"}
                    onClick={() => {
                      setMode("wallet");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
                      mode === "wallet"
                        ? "lumio-silver-glass"
                        : "text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Wallet</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "email"}
                    onClick={() => {
                      setMode("email");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
                      mode === "email"
                        ? "lumio-silver-glass"
                        : "text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Email</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "bulk"}
                    onClick={() => {
                      setMode("bulk");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
                      mode === "bulk"
                        ? "lumio-silver-glass"
                        : "text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Bulk / Stream</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6 sm:pb-6">
            {mode === "wallet" ? (
              txHash ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-4">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
                      <div className="space-y-1 text-xs">
                        <p className="text-sm font-semibold text-[#F8FAFC]">
                          Transfer confirmed
                        </p>
                        <p className="leading-relaxed text-[#A7F3D0]">
                          Sent{" "}
                          <span className="font-mono font-semibold">
                            {formatStellarAmount(amount)} {activeAsset.code}
                          </span>{" "}
                          on Stellar {network === "mainnet" ? "Mainnet" : "Testnet"}.
                        </p>
                      </div>
                    </div>
                  </div>

                  <a
                    href={`${getExplorerUrl(network)}/tx/${txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11]"
                  >
                    View on Stellar Explorer
                    <ExternalLink className="h-4 w-4" />
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setTxHash(null);
                      setDestination("");
                      setAmount("");
                      setMemo("");
                    }}
                    className="w-full text-center text-xs font-medium text-[#8E95A9] transition hover:text-[#F8FAFC]"
                  >
                    Send another transfer
                  </button>
                </div>
              ) : (
              <form onSubmit={handleWalletSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#CBD5E1]">Asset</span>
                    {available !== null && (
                      <span className="font-mono text-[11px] text-[#8E95A9] tabular-nums">
                        Available: {formatStellarAmount(available.toFixed(4))}{" "}
                        {activeAsset.code}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTokenPicker(true)}
                    className="flex w-full items-center justify-between rounded-2xl border border-white/[0.1] bg-[#171A25] px-3.5 py-2.5 text-left transition hover:border-white/25"
                  >
                    <div className="flex items-center gap-2.5">
                      <TokenBadge
                        code={activeAsset.code}
                        issuer={activeAsset.issuer}
                        isNative={activeAsset.isNative}
                        size="sm"
                      />
                      <span className="text-sm font-semibold text-[#F8FAFC]">
                        {activeAsset.code}
                      </span>
                      <span className="text-xs text-[#8E95A9]">
                        {activeAsset.name}
                      </span>
                    </div>
                    <ChevronDown className="h-4 w-4 text-[#8E95A9]" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="send-dest"
                      className="font-medium text-[#CBD5E1]"
                    >
                      Recipient address
                    </label>
                    {destValid === true && (
                      <span className="text-[11px] font-medium text-[#34D399]">
                        Valid address
                      </span>
                    )}
                    {destValid === false && (
                      <span className="text-[11px] font-medium text-red-400">
                        Invalid G-address
                      </span>
                    )}
                  </div>
                  <input
                    id="send-dest"
                    type="text"
                    autoComplete="off"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="G..."
                    maxLength={56}
                    required
                    className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="send-amount"
                      className="font-medium text-[#CBD5E1]"
                    >
                      Amount
                    </label>
                    {available !== null && available > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const safe = activeAsset.isNative
                            ? Math.max(0, available - 0.01)
                            : available;
                          setAmount(safe.toFixed(4).replace(/\.?0+$/, ""));
                        }}
                        className="rounded-md bg-[#10B981]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#34D399]"
                      >
                        Max
                      </button>
                    )}
                  </div>
                  <input
                    id="send-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2.5 font-mono text-sm font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="send-memo"
                    className="block text-xs font-medium text-[#CBD5E1]"
                  >
                    Memo <span className="text-[#6B7280]">(optional)</span>
                  </label>
                  <input
                    id="send-memo"
                    type="text"
                    autoComplete="off"
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    maxLength={28}
                    placeholder="Notes"
                    className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSending || destValid === false}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
                >
                  {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSending ? "Sending..." : `Send ${activeAsset.code}`}
                </button>
              </form>
              )
            ) : mode === "email" ? (
              emailSuccess ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-4">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
                      <div className="space-y-1 text-xs">
                        <p className="text-sm font-semibold text-[#F8FAFC]">
                          {emailSuccess.emailSent
                            ? `Email sent to ${emailSuccess.recipientEmail}`
                            : "Transfer ready to email"}
                        </p>
                        <p className="leading-relaxed text-[#A7F3D0]">
                          {emailSuccess.emailSent
                            ? "The recipient received a branded email with their claim link. They can connect any wallet to claim."
                            : emailSuccess.emailInfo}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <a
                      href={emailSuccess.mailtoUrl}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition"
                    >
                      <Mail className="h-4 w-4" />
                      {emailSuccess.emailSent
                        ? "Also open in Mail app"
                        : `Send email to ${emailSuccess.recipientEmail}`}
                    </a>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCopyClaimLink}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/[0.1] bg-[#171A25] px-3 py-2.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                      >
                        {copiedLink ? (
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedLink ? "Copied link" : "Copy claim link"}
                      </button>

                      <a
                        href={`${getExplorerUrl(network)}/tx/${emailSuccess.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/[0.1] bg-[#171A25] px-3 py-2.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                      >
                        Receipt
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEmailSuccess(null);
                      setRecipientEmail("");
                      setAmount("");
                      setNote("");
                    }}
                    className="w-full text-center text-xs font-medium text-[#8E95A9] transition hover:text-[#F8FAFC]"
                  >
                    Send another email transfer
                  </button>
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="email-recipient"
                          className="font-medium text-[#CBD5E1]"
                        >
                          Recipient email
                        </label>
                        {emailValid === false && (
                          <span className="text-[11px] font-medium text-red-400">
                            Invalid
                          </span>
                        )}
                      </div>
                      <input
                        id="email-recipient"
                        name="recipient-email"
                        type="email"
                        autoComplete="email"
                        value={recipientEmail}
                        onChange={(e) => setRecipientEmail(e.target.value)}
                        placeholder="friend@gmail.com"
                        required
                        className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2.5 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="email-sender-name"
                        className="block text-xs font-medium text-[#CBD5E1]"
                      >
                        Your name
                      </label>
                      <input
                        id="email-sender-name"
                        name="lumio-sender-alias"
                        type="text"
                        autoComplete="off"
                        data-1p-ignore
                        data-lpignore="true"
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="David"
                        maxLength={40}
                        required
                        className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2.5 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#CBD5E1]">
                      Claim chain
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {BRIDGE_CHAINS.map((c) => {
                        const active = chain === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setChain(c.id);
                              const supported = EMAIL_CHAIN_ASSETS[c.id];
                              if (
                                !supported.some(
                                  (a) => a.code === emailAssetCode
                                )
                              ) {
                                setEmailAssetCode(supported[0].code);
                              }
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

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#CBD5E1]">Asset</span>
                      {emailAssetAvailable !== null && (
                        <span className="font-mono text-[11px] text-[#8E95A9] tabular-nums">
                          Available:{" "}
                          {formatStellarAmount(emailAssetAvailable.toFixed(2))}{" "}
                          {effectiveEmailAsset.code}
                        </span>
                      )}
                    </div>
                    <div
                      className={`grid gap-2 ${
                        emailChainAssets.length > 1
                          ? "grid-cols-2"
                          : "grid-cols-1"
                      }`}
                    >
                      {emailChainAssets.map((opt) => {
                        const selected = effectiveEmailAsset.code === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => setEmailAssetCode(opt.code)}
                            className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                              selected
                                ? "border-[#10B981]/50 bg-[#10B981]/12"
                                : "border-white/[0.1] bg-[#171A25] hover:border-white/25"
                            }`}
                          >
                            <CoinLogo code={opt.code} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#F8FAFC]">
                                {opt.code}
                              </p>
                              <p className="truncate text-[11px] text-[#8E95A9]">
                                {opt.name}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="email-amount"
                        className="font-medium text-[#CBD5E1]"
                      >
                        Amount
                      </label>
                      <span className="text-[11px] text-[#8E95A9]">
                        +1.6 XLM refundable reserve
                      </span>
                    </div>
                    <input
                      id="email-amount"
                      name="lumio-transfer-amount"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      data-1p-ignore
                      data-lpignore="true"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="10.00"
                      required
                      className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2.5 font-mono text-sm font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="email-note"
                      className="block text-xs font-medium text-[#CBD5E1]"
                    >
                      Note <span className="text-[#6B7280]">(optional)</span>
                    </label>
                    <input
                      id="email-note"
                      name="lumio-transfer-note"
                      type="text"
                      autoComplete="off"
                      data-1p-ignore
                      data-lpignore="true"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={120}
                      placeholder="Notes"
                      className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSending || emailValid === false}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
                  >
                    {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isSending
                      ? "Creating email transfer..."
                      : `Send ${amount || ""} ${effectiveEmailAsset.code} via email`}
                  </button>
                </form>
              )
            ) : bulkSuccess ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#10B981]/30 bg-[#10B981]/10 p-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-semibold text-[#F8FAFC]">
                        {bulkSuccess.kind === "stream"
                          ? `Payment stream launched (${bulkSuccess.intervals}x ${STREAM_CADENCE_LABELS[bulkSuccess.cadence ?? "weekly"].toLowerCase()})`
                          : `Bulk payout sent to ${bulkSuccess.recipientCount} wallets`}
                      </p>
                      <p className="leading-relaxed text-[#A7F3D0]">
                        Total:{" "}
                        <span className="font-mono font-semibold">
                          {formatStellarAmount(String(bulkSuccess.totalAmount))}{" "}
                          {bulkSuccess.assetCode}
                        </span>
                        {bulkSuccess.kind === "bulk" &&
                          bulkSuccess.claimableCount !== undefined &&
                          bulkSuccess.claimableCount > 0 && (
                            <>
                              {" "}
                              ({bulkSuccess.directCount} direct,{" "}
                              {bulkSuccess.claimableCount} sent as claimable
                              balance)
                            </>
                          )}
                        {bulkSuccess.kind === "stream" &&
                          bulkSuccess.finalUnlockIso && (
                            <>
                              {" "}
                              · Final unlock{" "}
                              {new Date(
                                bulkSuccess.finalUnlockIso
                              ).toLocaleDateString()}
                            </>
                          )}
                      </p>
                    </div>
                  </div>
                </div>

                <a
                  href={`${getExplorerUrl(network)}/tx/${bulkSuccess.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11]"
                >
                  View on Stellar Explorer
                  <ExternalLink className="h-4 w-4" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setBulkSuccess(null);
                    setRecipients([makeRecipientRow(), makeRecipientRow()]);
                    setBulkMemo("");
                  }}
                  className="w-full text-center text-xs font-medium text-[#8E95A9] transition hover:text-[#F8FAFC]"
                >
                  Create another bulk / stream payment
                </button>
              </div>
            ) : (
              <form onSubmit={handleBulkOrStreamSubmit} className="space-y-3.5">
                {/* Sub-mode toggle: Bulk Pay vs Time-Locked Stream */}
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.08] bg-[#12141C] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBulkSubMode("bulk");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      bulkSubMode === "bulk"
                        ? "bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/35"
                        : "text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Bulk pay (Instant)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkSubMode("stream");
                      setError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      bulkSubMode === "stream"
                        ? "bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/35"
                        : "text-[#8E95A9] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Payment stream
                  </button>
                </div>

                {/* Asset picker */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#CBD5E1]">Asset</span>
                    {available !== null && (
                      <span className="font-mono text-[11px] text-[#8E95A9] tabular-nums">
                        Available: {formatStellarAmount(available.toFixed(4))}{" "}
                        {activeAsset.code}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTokenPicker(true)}
                    className="flex w-full items-center justify-between rounded-2xl border border-white/[0.1] bg-[#171A25] px-3.5 py-2.5 text-left transition hover:border-white/25"
                  >
                    <div className="flex items-center gap-2.5">
                      <TokenBadge
                        code={activeAsset.code}
                        issuer={activeAsset.issuer}
                        isNative={activeAsset.isNative}
                        size="sm"
                      />
                      <span className="text-sm font-semibold text-[#F8FAFC]">
                        {activeAsset.code}
                      </span>
                      <span className="text-xs text-[#8E95A9]">
                        {activeAsset.name}
                      </span>
                    </div>
                    <ChevronDown className="h-4 w-4 text-[#8E95A9]" />
                  </button>
                </div>

                {/* Stream schedule controls */}
                {bulkSubMode === "stream" && (
                  <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#12141C] p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#CBD5E1]">
                        Unlock cadence
                      </span>
                      <span className="font-mono text-[11px] text-[#8E95A9]">
                        {streamIntervals} unlocks / recipient
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        ["hourly", "daily", "weekly", "monthly"] as StreamCadence[]
                      ).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setStreamCadence(c)}
                          className={`rounded-xl border px-2 py-1.5 text-xs font-medium transition ${
                            streamCadence === c
                              ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                              : "border-white/[0.08] bg-[#171A25] text-[#8E95A9] hover:text-[#F8FAFC]"
                          }`}
                        >
                          {STREAM_CADENCE_LABELS[c]}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-[#8E95A9]">
                          Intervals:
                        </span>
                        {[2, 4, 6, 12].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setStreamIntervals(n)}
                            className={`rounded-lg border px-2 py-1 font-mono text-xs font-semibold transition ${
                              streamIntervals === n
                                ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                                : "border-white/[0.08] bg-[#171A25] text-[#8E95A9]"
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#CBD5E1]">
                        <input
                          type="checkbox"
                          checked={unlockFirstNow}
                          onChange={(e) => setUnlockFirstNow(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#10B981]"
                        />
                        1st unlock now
                      </label>
                    </div>
                  </div>
                )}

                {/* Recipients header + CSV import toggle */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#CBD5E1]">
                      Recipients ({bulkSummary.count})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCsvPaste((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#171A25] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition hover:border-white/25"
                      >
                        <FileSpreadsheet className="h-3 w-3 text-[#10B981]" />
                        {showCsvPaste ? "Hide CSV" : "Import CSV"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRecipients((prev) => [
                            ...prev,
                            makeRecipientRow(),
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-1 text-[11px] font-semibold text-[#10B981]"
                      >
                        <Plus className="h-3 w-3" />
                        Add row
                      </button>
                    </div>
                  </div>

                  {showCsvPaste && (
                    <div className="space-y-2.5 rounded-2xl border border-white/[0.1] bg-[#12141C] p-3">
                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs font-semibold text-[#10B981] transition hover:bg-[#10B981]/15">
                        <Upload className="h-3.5 w-3.5" />
                        Upload .csv file
                        <input
                          type="file"
                          accept=".csv,.txt,text/csv,text/plain"
                          onChange={handleCsvFileChange}
                          className="sr-only"
                        />
                      </label>

                      <textarea
                        rows={3}
                        value={csvText}
                        onChange={(e) => setCsvText(e.target.value)}
                        placeholder={
                          "Or paste rows here:\nGABC...123, 25\nGDEF...456, 50"
                        }
                        className="w-full rounded-xl border border-white/[0.08] bg-[#0B0D14] p-2.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleImportCsv}
                        disabled={!csvText.trim()}
                        className="w-full rounded-xl bg-[#10B981]/20 px-3 py-1.5 text-xs font-semibold text-[#10B981] transition hover:bg-[#10B981]/30 disabled:opacity-40"
                      >
                        Import pasted CSV
                      </button>
                    </div>
                  )}

                  {/* Recipient rows */}
                  <div className="space-y-2">
                    {recipients.map((row, idx) => {
                      const trimmedAddr = row.address.trim();
                      const addrInvalid =
                        trimmedAddr.length > 0 &&
                        !isValidStellarIssuer(trimmedAddr);
                      return (
                        <div
                          key={row.id}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            autoComplete="off"
                            value={row.address}
                            onChange={(e) =>
                              setRecipients((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, address: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder={`Recipient #${idx + 1} (G...)`}
                            maxLength={56}
                            className={`min-w-0 flex-1 rounded-xl border bg-[#0B0D14] px-3 py-2 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:outline-none ${
                              addrInvalid
                                ? "border-red-500/50"
                                : "border-white/[0.1] focus:border-[#10B981]"
                            }`}
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={row.amount}
                            onChange={(e) =>
                              setRecipients((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, amount: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder={
                              bulkSubMode === "stream" ? "Total" : "Amt"
                            }
                            className="w-24 shrink-0 rounded-xl border border-white/[0.1] bg-[#0B0D14] px-2.5 py-2 font-mono text-xs font-semibold text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none tabular-nums"
                          />
                          {recipients.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setRecipients((prev) =>
                                  prev.filter((r) => r.id !== row.id)
                                )
                              }
                              aria-label="Remove recipient"
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Optional batch memo */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="bulk-memo"
                    className="block text-xs font-medium text-[#CBD5E1]"
                  >
                    Memo <span className="text-[#6B7280]">(optional)</span>
                  </label>
                  <input
                    id="bulk-memo"
                    type="text"
                    autoComplete="off"
                    value={bulkMemo}
                    onChange={(e) => setBulkMemo(e.target.value)}
                    maxLength={28}
                    placeholder="Notes"
                    className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                {/* Summary bar */}
                <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#12141C] px-3.5 py-2.5 text-xs">
                  <span className="text-[#8E95A9]">
                    {bulkSubMode === "stream"
                      ? `${bulkSummary.ops} time-locked tranches`
                      : `${bulkSummary.count} recipients · 1 signature`}
                  </span>
                  <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                    {formatStellarAmount(bulkSummary.total.toFixed(4))}{" "}
                    {activeAsset.code}
                  </span>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    isSending ||
                    bulkSummary.count === 0 ||
                    bulkSummary.total <= 0 ||
                    bulkSummary.ops > 100
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
                >
                  {isSending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSending
                    ? bulkSubMode === "stream"
                      ? "Creating stream..."
                      : "Sending bulk payout..."
                    : bulkSubMode === "stream"
                      ? `Start stream (${formatStellarAmount(bulkSummary.total.toFixed(2))} ${activeAsset.code})`
                      : `Pay ${bulkSummary.count} wallet${bulkSummary.count === 1 ? "" : "s"} (${formatStellarAmount(bulkSummary.total.toFixed(2))} ${activeAsset.code})`}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>

      {showTokenPicker && (
        <TokenSelectModal
          title="Select asset to send"
          options={heldOptions}
          selectedId={selectedAssetId}
          snapshot={snapshot}
          onSelect={setSelectedAssetId}
          onClose={() => setShowTokenPicker(false)}
        />
      )}
    </>
  );
}
