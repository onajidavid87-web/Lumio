"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { CoinLogo } from "@/components/CoinLogo";
import { useWallet } from "@/context/WalletContext";
import { getExplorerUrl, getUsdcIssuer } from "@/lib/network";
import {
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  isValidStellarIssuer,
  submitSignedXdr,
} from "@/lib/stellar";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

type SubmitStage = "idle" | "building" | "signing" | "submitting";

export function TrustlineForm({ onClose }: { onClose?: () => void }) {
  const { address, isConnected, network, snapshot, refreshBalances } =
    useWallet();
  const usdcAsset = useMemo(
    () => ({ code: "USDC", issuer: getUsdcIssuer(network) }),
    [network]
  );

  const [showCustom, setShowCustom] = useState(false);
  const [assetCode, setAssetCode] = useState("");
  const [issuer, setIssuer] = useState("");
  const [limit, setLimit] = useState("");

  const [stage, setStage] = useState<SubmitStage>("idle");
  const [activeAssetLabel, setActiveAssetLabel] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    assetCode: string;
    hash: string;
  } | null>(null);

  const hasUsdc = useMemo(() => {
    if (!snapshot?.balances.length) return false;
    return snapshot.balances.some(
      (b) =>
        b.assetType !== "native" &&
        b.assetCode === usdcAsset.code &&
        b.assetIssuer === usdcAsset.issuer
    );
  }, [snapshot, usdcAsset]);

  const issuerState = useMemo(() => {
    const trimmed = issuer.trim();
    if (!trimmed) return "empty";
    return isValidStellarIssuer(trimmed) ? "valid" : "invalid";
  }, [issuer]);

  const isBusy = stage !== "idle";
  const canTransact = Boolean(isConnected && address && snapshot?.isFunded);

  const submitAddAsset = async (
    targetCode: string,
    targetIssuer: string,
    targetLimit?: string
  ) => {
    if (!address) return;
    setError(null);
    setSuccess(null);
    setActiveAssetLabel(targetCode.trim());

    try {
      setStage("building");
      const unsignedXdr = await buildChangeTrustXdr({
        accountAddress: address,
        assetCode: targetCode,
        issuer: targetIssuer,
        limit: targetLimit?.trim() ? targetLimit.trim() : undefined,
      });

      setStage("signing");
      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(unsignedXdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      setStage("submitting");
      const result = await submitSignedXdr(signedXdr);
      await refreshBalances();
      setSuccess({ assetCode: targetCode.trim(), hash: result.hash });
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setStage("idle");
    }
  };

  const handleOneTapUsdc = async () => {
    await submitAddAsset(usdcAsset.code, usdcAsset.issuer);
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitAddAsset(assetCode, issuer, limit);
  };

  const loadingText = (() => {
    switch (stage) {
      case "building":
        return `Preparing ${activeAssetLabel}...`;
      case "signing":
        return `Approve adding ${activeAssetLabel} in your wallet...`;
      case "submitting":
        return `Confirming ${activeAssetLabel} on ${network === "mainnet" ? "Mainnet" : "Testnet"}...`;
      default:
        return "";
    }
  })();

  return (
    <section
      id="add-asset"
      className="fintech-hero lumio-fade-in w-full rounded-3xl p-5 sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#F8FAFC]">Add asset</h2>
          <p className="mt-0.5 text-xs text-[#8E95A9]">
            Add an asset to your wallet so you can receive and hold it.
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add asset modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#1A1D28] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="space-y-4">
        {/* One-tap USDC */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#1A1D28] p-4">
          <div className="flex items-center gap-3">
            <CoinLogo code="USDC" size="lg" />
            <div>
              <p className="text-sm font-semibold text-[#F8FAFC]">USDC</p>
              <p className="text-xs text-[#8E95A9]">
                USD Coin on {network === "mainnet" ? "Mainnet" : "Testnet"}
              </p>
            </div>
          </div>

          {hasUsdc ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/15 px-3 py-1.5 text-xs font-semibold text-[#34D399]">
              <Check className="h-3.5 w-3.5" />
              Added
            </span>
          ) : (
            <button
              type="button"
              onClick={handleOneTapUsdc}
              disabled={!canTransact || isBusy}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
            >
              {isBusy && activeAssetLabel === "USDC" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Add USDC
            </button>
          )}
        </div>

        {/* Status messages: loading, success, error */}
        {isBusy && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs text-[#A7F3D0]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#10B981]" />
            <span>{loadingText}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-4 py-3 text-xs text-[#A7F3D0]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
              <span className="font-medium">
                {success.assetCode} added to your wallet
              </span>
            </div>
            <a
              href={`${getExplorerUrl(network)}/tx/${success.hash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#34D399] hover:underline"
            >
              Receipt
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {/* Collapsible Custom asset section (hides issuer by default) */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D0F16]">
          <button
            type="button"
            onClick={() => setShowCustom((prev) => !prev)}
            aria-expanded={showCustom}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-[#F8FAFC] transition hover:bg-white/[0.03]"
          >
            <span>Custom asset</span>
            <ChevronDown
              className={`h-4 w-4 text-[#8E95A9] transition-transform duration-200 ${
                showCustom ? "rotate-180" : ""
              }`}
            />
          </button>

          {showCustom && (
            <form
              onSubmit={handleCustomSubmit}
              className="space-y-4 border-t border-white/[0.07] px-4 py-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="asset-code"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Asset code
                </label>
                <input
                  id="asset-code"
                  type="text"
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder="e.g. EURC"
                  maxLength={12}
                  required
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12141C] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="asset-issuer"
                    className="block text-xs font-medium text-[#CBD5E1]"
                  >
                    Issuer address
                  </label>
                  {issuerState === "valid" && (
                    <span className="text-[11px] font-medium text-[#10B981]">
                      Valid address
                    </span>
                  )}
                  {issuerState === "invalid" && (
                    <span className="text-[11px] font-medium text-red-400">
                      Invalid address
                    </span>
                  )}
                </div>
                <input
                  id="asset-issuer"
                  type="text"
                  value={issuer}
                  onChange={(e) => setIssuer(e.target.value)}
                  placeholder="G..."
                  maxLength={56}
                  required
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12141C] px-3.5 py-2.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="trust-limit"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Max balance <span className="text-[#6B7280]">(optional)</span>
                </label>
                <input
                  id="trust-limit"
                  type="text"
                  inputMode="decimal"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  placeholder="No limit"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#12141C] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={!canTransact || isBusy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
              >
                {isBusy && activeAssetLabel !== "USDC" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add asset
              </button>
            </form>
          )}
        </div>

        {!isConnected && (
          <p className="text-center text-xs text-[#6B7280]">
            Connect your wallet to add assets.
          </p>
        )}
        {isConnected && snapshot && !snapshot.isFunded && (
          <p className="text-center text-xs text-[#6B7280]">
            Get test XLM first before adding new assets.
          </p>
        )}
      </div>
    </section>
  );
}
