"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  Send,
  X,
} from "lucide-react";
import { TokenBadge, TokenSelectModal } from "@/components/TokenSelectModal";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import { getExplorerUrl } from "@/lib/network";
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

  const [selectedAssetId, setSelectedAssetId] = useState(NATIVE_XLM_OPTION.id);
  const [showTokenPicker, setShowTokenPicker] = useState(false);
  const [destination, setDestination] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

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

  const destValid = destination.trim()
    ? isValidStellarIssuer(destination.trim())
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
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
        signed = await signTxWithWalletKit(xdr, address);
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

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Send Stellar asset"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
      >
        <section
          onClick={(e) => e.stopPropagation()}
          className="fintech-hero lumio-fade-in w-full max-w-md rounded-3xl p-5 sm:p-6"
        >
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30">
                <Send className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#F8FAFC]">Send</h2>
                <p className="text-xs text-[#8E95A9]">
                  Transfer assets on Stellar{" "}
                  {network === "mainnet" ? "Mainnet" : "Testnet"}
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

          <form onSubmit={handleSubmit} className="space-y-3.5">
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
