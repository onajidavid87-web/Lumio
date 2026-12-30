"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Send,
  Wallet,
  X,
} from "lucide-react";
import { ChainLogo, CoinLogo } from "@/components/CoinLogo";
import { TokenBadge, TokenSelectModal } from "@/components/TokenSelectModal";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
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

type SendMode = "wallet" | "email";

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

  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<EmailSendSuccess | null>(
    null
  );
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

  const handleCopyClaimLink = async () => {
    if (!emailSuccess) return;
    await navigator.clipboard.writeText(emailSuccess.claimUrl);
    setCopiedLink(true);
    toast("Claim link copied", "success");
    setTimeout(() => setCopiedLink(false), 1800);
  };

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
          className="fintech-hero lumio-fade-in flex max-h-[88dvh] w-full max-w-md flex-col rounded-3xl"
        >
          <div className="shrink-0 px-5 pt-5 sm:px-6 sm:pt-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30">
                  {mode === "email" ? (
                    <Mail className="h-4 w-4" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#F8FAFC]">Send</h2>
                  <p className="text-xs text-[#8E95A9]">
                    {mode === "email"
                      ? "Send funds via email claim link"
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

            {/* Mode Switcher: Wallet Address vs Send to Email */}
            <div
              role="tablist"
              aria-label="Send method"
              className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.09] bg-[#0D0F16] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "wallet"}
                onClick={() => {
                  setMode("wallet");
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  mode === "wallet"
                    ? "lumio-silver-glass"
                    : "text-[#8E95A9] hover:text-[#F8FAFC]"
                }`}
              >
                <Wallet className="h-3.5 w-3.5" />
                Wallet address
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "email"}
                onClick={() => {
                  setMode("email");
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  mode === "email"
                    ? "lumio-silver-glass"
                    : "text-[#8E95A9] hover:text-[#F8FAFC]"
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                Send to email
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6 sm:pb-6">
            {mode === "wallet" ? (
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
                    placeholder="Note or exchange memo"
                    className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0D14] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{error}</span>
                  </div>
                )}

                {txHash && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                      <span>Transfer confirmed</span>
                    </div>
                    <a
                      href={`${getExplorerUrl(network)}/tx/${txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#34D399] hover:underline"
                    >
                      Receipt
                      <ExternalLink className="h-3 w-3" />
                    </a>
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
            ) : emailSuccess ? (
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
                              !supported.some((a) => a.code === emailAssetCode)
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
                      emailChainAssets.length > 1 ? "grid-cols-2" : "grid-cols-1"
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
                    placeholder="For dinner last night!"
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
