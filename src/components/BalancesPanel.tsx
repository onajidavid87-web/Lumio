"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { usePrivacy } from "@/context/PrivacyContext";
import { useWallet } from "@/context/WalletContext";
import {
  AccountBalanceItem,
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  formatShortAddress,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

function AssetIcon({ code, isNative }: { code: string; isNative: boolean }) {
  if (isNative) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/30">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="5.5"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <path
            d="M4 16L20 8M4 12.5L20 4.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (code.toUpperCase() === "USDC") {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2775CA]/15 text-[#2775CA] ring-1 ring-[#2775CA]/35">
        <span className="text-base font-bold">$</span>
      </div>
    );
  }

  if (code.toUpperCase() === "LUM") {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-violet-500 ring-1 ring-violet-500/35">
        <span className="text-xs font-bold tracking-tight">LUM</span>
      </div>
    );
  }

  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30">
      <Coins className="h-4 w-4" />
    </div>
  );
}

function getAssetSubtitle(item: AccountBalanceItem): string {
  if (item.assetType === "native") return "Stellar Lumens";
  if (item.assetCode.toUpperCase() === "USDC") return "USD Coin";
  if (item.assetType === "liquidity_pool_shares") return "Pool shares";
  return "Stellar asset";
}

export function BalancesPanel({
  onOpenAddAsset,
}: {
  onOpenAddAsset?: () => void;
}) {
  const {
    address,
    isConnected,
    snapshot,
    isLoadingBalances,
    refreshBalances,
  } = useWallet();
  const { mask } = usePrivacy();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [xlmUsd, setXlmUsd] = useState<number>(0.25);
  const [removeMessage, setRemoveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/prices")
      .then((r) => r.json())
      .then((data: { xlmUsd?: number }) => {
        if (active && typeof data.xlmUsd === "number") {
          setXlmUsd(data.xlmUsd);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const getUsdValue = (item: AccountBalanceItem): string | null => {
    const bal = Number(item.balance) || 0;
    let usd: number | null = null;
    if (item.assetType === "native") usd = bal * xlmUsd;
    else if (item.assetCode.toUpperCase() === "USDC") usd = bal;
    else if (item.assetCode.toUpperCase() === "LUM") usd = bal * 0.2 * xlmUsd;
    if (usd === null) return null;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(usd);
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleRemoveAsset = async (item: AccountBalanceItem) => {
    if (!address || !item.assetIssuer) return;
    setRemovingId(item.id);
    setRemoveMessage(null);
    try {
      const xdr = await buildChangeTrustXdr({
        accountAddress: address,
        assetCode: item.assetCode,
        issuer: item.assetIssuer,
        limit: "0",
      });

      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(xdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      await submitSignedXdr(signedXdr);
      await refreshBalances();
      setRemoveMessage({
        type: "success",
        text: `${item.assetCode} removed from your wallet.`,
      });
    } catch (err) {
      setRemoveMessage({
        type: "error",
        text: extractStellarErrorMessage(err),
      });
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="fintech-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-[#F8FAFC]">Your assets</h2>
          {isConnected && snapshot?.isFunded && (
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#8E95A9]">
              {snapshot.balances.length}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAddAsset}
          aria-label="Add asset"
          title="Add asset"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#10B981]/15 text-[#34D399] ring-1 ring-[#10B981]/30 transition hover:bg-[#10B981] hover:text-[#041B11]"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {removeMessage && (
        <div
          className={`mb-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs ${
            removeMessage.type === "success"
              ? "border-[#10B981]/25 bg-[#10B981]/10 text-[#A7F3D0]"
              : "border-red-500/25 bg-red-500/10 text-red-200"
          }`}
        >
          {removeMessage.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          )}
          <span>{removeMessage.text}</span>
        </div>
      )}

      {!isConnected || !address ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-3.5 opacity-65 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
            <div className="flex items-center gap-3">
              <AssetIcon code="XLM" isNative />
              <div>
                <p className="text-sm font-medium text-[#F8FAFC]">XLM</p>
                <p className="text-xs text-[#8E95A9]">Stellar Lumens</p>
              </div>
            </div>
            <p className="font-mono text-sm text-[#8E95A9] tabular-nums">—</p>
          </div>
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-3.5 opacity-65 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
            <div className="flex items-center gap-3">
              <AssetIcon code="USDC" isNative={false} />
              <div>
                <p className="text-sm font-medium text-[#F8FAFC]">USDC</p>
                <p className="text-xs text-[#8E95A9]">USD Coin</p>
              </div>
            </div>
            <p className="font-mono text-sm text-[#8E95A9] tabular-nums">—</p>
          </div>
        </div>
      ) : isLoadingBalances && !snapshot ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-[#8E95A9]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
            <span>Loading your balances...</span>
          </div>
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
      ) : snapshot && !snapshot.isFunded ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-6 text-center">
          <p className="text-sm font-medium text-[#F8FAFC]">No assets yet</p>
          <p className="mt-1 text-xs text-[#8E95A9]">
            Tap &ldquo;Get test XLM&rdquo; above to activate your wallet.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {snapshot?.balances.map((item) => {
            const isZeroBalance = Number(item.balance) === 0;
            const canRemove =
              item.assetType !== "native" &&
              item.assetType !== "liquidity_pool_shares" &&
              Boolean(item.assetIssuer) &&
              isZeroBalance;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition hover:border-white/20 hover:bg-[#1F2332]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AssetIcon
                    code={item.assetCode}
                    isNative={item.assetType === "native"}
                  />

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {item.assetCode}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#8E95A9]">
                      <span className="truncate">{getAssetSubtitle(item)}</span>
                      {item.assetIssuer && (
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.assetIssuer!)}
                          title={item.assetIssuer}
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6B7280] transition hover:text-[#F8FAFC]"
                        >
                          <span>
                            ({formatShortAddress(item.assetIssuer, 4, 4)})
                          </span>
                          {copiedId === item.id ? (
                            <Check className="h-3 w-3 text-[#10B981]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                      {mask(formatStellarAmount(item.balance), "••••")}
                    </p>
                    {getUsdValue(item) && (
                      <p className="mt-0.5 font-mono text-[11px] text-[#8E95A9] tabular-nums">
                        {mask(getUsdValue(item)!, "••••")}
                      </p>
                    )}
                  </div>

                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAsset(item)}
                      disabled={removingId === item.id}
                      title="Remove asset from wallet"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#1A1D28] text-[#8E95A9] transition hover:border-red-500/30 hover:text-red-400 disabled:opacity-50"
                    >
                      {removingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
