"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  ExternalLink,
  Globe,
  Loader2,
  X,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

interface AnchorAssetInfo {
  code: string;
  minAmount: number | null;
  maxAmount: number | null;
  feeFixed: number | null;
  feePercent: number | null;
}

interface AnchorDiscovery {
  domain: string;
  orgName: string;
  webAuthEndpoint: string | null;
  transferServer: string;
  depositAssets: AnchorAssetInfo[];
  withdrawAssets: AnchorAssetInfo[];
}

export function AnchorModal({
  flow,
  onClose,
}: {
  flow: "deposit" | "withdraw";
  onClose: () => void;
}) {
  const { address, isConnected, network } = useWallet();

  const defaultDomain =
    network === "mainnet" ? "anchor.mykobo.co" : "testanchor.stellar.org";
  const [domainInput, setDomainInput] = useState(defaultDomain);
  const [anchor, setAnchor] = useState<AnchorDiscovery | null>(null);
  const [isLoadingAnchor, setIsLoadingAnchor] = useState(false);

  const [selectedAsset, setSelectedAsset] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [stageText, setStageText] = useState<string>("");
  const [interactiveUrl, setInteractiveUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(null));

  const isDeposit = flow === "deposit";

  const loadAnchor = async (targetDomain: string) => {
    setIsLoadingAnchor(true);
    setError(null);
    setInteractiveUrl(null);
    try {
      const res = await fetch(
        `/api/sep24?domain=${encodeURIComponent(targetDomain.trim())}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not load anchor info.");
      }
      const discovered = data as AnchorDiscovery;
      setAnchor(discovered);
      const list = isDeposit
        ? discovered.depositAssets
        : discovered.withdrawAssets;
      setSelectedAsset(list[0]?.code ?? "");
    } catch (err) {
      setAnchor(null);
      setError(
        err instanceof Error ? err.message : "Could not connect to anchor."
      );
    } finally {
      setIsLoadingAnchor(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(`/api/sep24?domain=${encodeURIComponent(defaultDomain)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load anchor info.");
        return data as AnchorDiscovery;
      })
      .then((discovered) => {
        if (!active) return;
        setAnchor(discovered);
        const list =
          flow === "deposit"
            ? discovered.depositAssets
            : discovered.withdrawAssets;
        setSelectedAsset(list[0]?.code ?? "");
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setAnchor(null);
        setError(
          err instanceof Error ? err.message : "Could not connect to anchor."
        );
      });
    return () => {
      active = false;
    };
  }, [defaultDomain, flow]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const activeAssets = anchor
    ? isDeposit
      ? anchor.depositAssets
      : anchor.withdrawAssets
    : [];

  const selectedAssetInfo =
    activeAssets.find((a) => a.code === selectedAsset) ?? null;

  const numericAmount = amount.trim() ? Number(amount.trim()) : null;
  const amountLimitError = (() => {
    if (numericAmount === null) return null;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return "Enter a valid amount greater than 0, or leave blank.";
    }
    if (
      selectedAssetInfo?.minAmount !== null &&
      selectedAssetInfo?.minAmount !== undefined &&
      numericAmount < selectedAssetInfo.minAmount
    ) {
      return `Minimum ${flow} amount for ${selectedAssetInfo.code} is ${selectedAssetInfo.minAmount}.`;
    }
    if (
      selectedAssetInfo?.maxAmount !== null &&
      selectedAssetInfo?.maxAmount !== undefined &&
      numericAmount > selectedAssetInfo.maxAmount
    ) {
      return `Maximum ${flow} amount for ${selectedAssetInfo.code} is ${selectedAssetInfo.maxAmount}.`;
    }
    return null;
  })();

  const amountPlaceholder =
    selectedAssetInfo?.minAmount !== null &&
    selectedAssetInfo?.minAmount !== undefined &&
    selectedAssetInfo?.maxAmount !== null &&
    selectedAssetInfo?.maxAmount !== undefined
      ? `${selectedAssetInfo.minAmount}–${selectedAssetInfo.maxAmount}`
      : "Optional";

  const handleStartFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !anchor || !selectedAsset) return;
    if (!anchor.webAuthEndpoint) {
      setError(
        "This anchor does not advertise a SEP-10 authentication endpoint."
      );
      return;
    }

    setError(null);
    setInteractiveUrl(null);

    try {
      setStageText("Requesting anchor sign-in challenge...");
      const challengeRes = await fetch("/api/sep24", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "challenge",
          webAuthEndpoint: anchor.webAuthEndpoint,
          account: address,
        }),
      });
      const challengeData = await challengeRes.json();
      if (!challengeRes.ok || !challengeData.transaction) {
        throw new Error(
          challengeData.error || "Anchor did not return a SEP-10 challenge."
        );
      }

      setStageText("Approve sign-in challenge in your wallet...");
      let signedChallengeXdr: string;
      try {
        signedChallengeXdr = await signTxWithWalletKit(
          challengeData.transaction,
          address
        );
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      setStageText("Verifying sign-in with anchor...");
      const tokenRes = await fetch("/api/sep24", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "token",
          webAuthEndpoint: anchor.webAuthEndpoint,
          signedChallengeXdr,
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.token) {
        throw new Error(
          tokenData.error || "Anchor rejected the SEP-10 sign-in."
        );
      }

      setStageText(`Opening ${flow} session...`);
      const interactiveRes = await fetch("/api/sep24", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "interactive",
          transferServer: anchor.transferServer,
          jwt: tokenData.token,
          flow,
          assetCode: selectedAsset,
          account: address,
          amount: amount.trim() || undefined,
        }),
      });
      const interactiveData = await interactiveRes.json();
      if (!interactiveRes.ok || !interactiveData.url) {
        throw new Error(
          interactiveData.error ||
            `Anchor could not start interactive ${flow} session.`
        );
      }

      setInteractiveUrl(interactiveData.url);
      window.open(interactiveData.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anchor flow failed.");
    } finally {
      setStageText("");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isDeposit ? "Deposit via Stellar Anchor" : "Withdraw via Stellar Anchor"}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="fintech-hero lumio-fade-in w-full max-w-md rounded-3xl p-5 sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1 ${
                isDeposit
                  ? "bg-emerald-500/15 text-emerald-500 ring-emerald-500/30"
                  : "bg-amber-500/15 text-amber-500 ring-amber-500/30"
              }`}
            >
              {isDeposit ? (
                <ArrowDownToLine className="h-4 w-4" />
              ) : (
                <ArrowUpFromLine className="h-4 w-4" />
              )}
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                {isDeposit ? "Deposit" : "Withdraw"}
              </h2>
              <p className="mt-0.5 text-xs text-[#8E95A9]">
                {isDeposit
                  ? "Add funds to your wallet via a Stellar anchor"
                  : "Cash out from your wallet via a Stellar anchor"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#1A1D28] text-[#8E95A9] transition hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Anchor domain loader */}
        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              placeholder="testanchor.stellar.org"
              className="w-full rounded-xl border border-white/[0.1] bg-[#0D0F16] py-2 pl-8 pr-3 font-mono text-xs text-[#F8FAFC] focus:border-[#10B981] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => loadAnchor(domainInput)}
            disabled={isLoadingAnchor}
            className="rounded-xl border border-white/[0.1] bg-[#1A1D28] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25 disabled:opacity-50"
          >
            {isLoadingAnchor ? "Loading..." : "Load"}
          </button>
        </div>

        {anchor && (
          <form onSubmit={handleStartFlow} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="sep24-asset"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                {isDeposit ? "Asset to deposit" : "Asset to withdraw"} (
                {anchor.orgName})
              </label>
              <select
                id="sep24-asset"
                value={selectedAsset}
                onChange={(e) => setSelectedAsset(e.target.value)}
                className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-3.5 py-2.5 text-sm font-semibold text-[#F8FAFC] focus:border-[#10B981] focus:outline-none"
              >
                {activeAssets.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code}
                    {a.minAmount !== null && a.maxAmount !== null
                      ? ` (${a.minAmount}–${a.maxAmount})`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="sep24-amount"
                  className="font-medium text-[#CBD5E1]"
                >
                  Amount <span className="text-[#6B7280]">(optional)</span>
                </label>
                {selectedAssetInfo &&
                  (selectedAssetInfo.minAmount !== null ||
                    selectedAssetInfo.maxAmount !== null) && (
                    <span className="font-mono text-[11px] text-[#8E95A9] tabular-nums">
                      Limit: {selectedAssetInfo.minAmount ?? 0}–
                      {selectedAssetInfo.maxAmount ?? "∞"}{" "}
                      {selectedAssetInfo.code}
                    </span>
                  )}
              </div>
              <input
                id="sep24-amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError(null);
                }}
                placeholder={amountPlaceholder}
                className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
              />
            </div>

            {amountLimitError && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>{amountLimitError}</span>
              </div>
            )}

            {stageText && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#10B981]" />
                <span>{stageText}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {interactiveUrl && (
              <a
                href={interactiveUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs font-semibold text-[#34D399] hover:underline"
              >
                <span>Open anchor {flow} window</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="submit"
              disabled={
                !isConnected ||
                !selectedAsset ||
                Boolean(amountLimitError) ||
                Boolean(stageText)
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
            >
              {stageText && <Loader2 className="h-4 w-4 animate-spin" />}
              {!isConnected ? "Connect wallet first" : `Continue to ${flow}`}
            </button>
          </form>
        )}

        {!anchor && error && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}
      </section>
    </div>
  );
}
