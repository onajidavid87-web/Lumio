"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Gift,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { usePrivacy } from "@/context/PrivacyContext";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import {
  ClaimableBalanceItem,
  buildClaimBalanceXdr,
  extractStellarErrorMessage,
  fetchClaimableBalances,
  formatShortAddress,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

function ClaimAssetIcon({
  code,
  isNative,
}: {
  code: string;
  isNative: boolean;
}) {
  if (isNative) {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
        <span className="font-mono text-xs font-bold">✦</span>
      </div>
    );
  }
  if (code.toUpperCase() === "USDC") {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2775CA]/15 text-[#2775CA] ring-1 ring-[#2775CA]/35">
        <span className="text-sm font-bold">$</span>
      </div>
    );
  }
  if (code.toUpperCase() === "LUM") {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-violet-500 ring-1 ring-violet-500/35">
        <span className="text-[10px] font-bold">LUM</span>
      </div>
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30">
      <Coins className="h-4 w-4" />
    </div>
  );
}

export function ClaimableBalancesPanel() {
  const { address, isConnected, network, snapshot, refreshBalances } =
    useWallet();
  const { toast } = useToast();
  const { mask } = usePrivacy();

  const [items, setItems] = useState<ClaimableBalanceItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadItems = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);
    try {
      const next = await fetchClaimableBalances(address, 20);
      setItems(next);
    } catch {
      // ignore transient Horizon errors
    } finally {
      setIsLoading(false);
    }
  }, [address]);

  useEffect(() => {
    if (!isConnected || !address) {
      queueMicrotask(() => {
        setItems([]);
        setFeedback(null);
      });
      return;
    }

    let cancelled = false;
    fetchClaimableBalances(address, 20)
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isConnected, address, network]);

  const hasTrustline = (item: ClaimableBalanceItem): boolean => {
    if (item.isNative) return true;
    if (!snapshot?.balances) return false;
    return snapshot.balances.some(
      (b) =>
        b.assetCode.toUpperCase() === item.assetCode.toUpperCase() &&
        b.assetIssuer === item.assetIssuer
    );
  };

  const handleClaim = async (item: ClaimableBalanceItem) => {
    if (!address) return;
    setClaimingId(item.id);
    setFeedback(null);

    try {
      const needsTrustline = !hasTrustline(item);
      const xdr = await buildClaimBalanceXdr({
        accountAddress: address,
        balanceId: item.id,
        assetCode: item.assetCode,
        assetIssuer: item.assetIssuer,
        isNative: item.isNative,
        needsTrustline,
      });

      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(xdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      await submitSignedXdr(signedXdr);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      await refreshBalances();

      const msg = `Claimed ${formatStellarAmount(item.amount)} ${item.assetCode}`;
      setFeedback({ type: "success", text: `${msg} into your wallet.` });
      toast(msg, "success");
    } catch (err) {
      const msg = extractStellarErrorMessage(err);
      setFeedback({ type: "error", text: msg });
      toast(msg, "error");
    } finally {
      setClaimingId(null);
    }
  };

  // Stay completely hidden unless the user has pending incoming tokens (or recent feedback)
  if (!isConnected || !address || (items.length === 0 && !feedback)) {
    return null;
  }

  return (
    <section className="fintech-card rounded-3xl p-5 sm:p-6">
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
            <Gift className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Pending to claim
          </h2>
          {items.length > 0 && (
            <span className="rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[11px] font-semibold text-[#34D399]">
              {items.length}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={loadItems}
          disabled={isLoading}
          aria-label="Refresh claimable balances"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-[#10B981]" : ""}`}
          />
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-3.5 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
            feedback.type === "success"
              ? "border-[#10B981]/25 bg-[#10B981]/10 text-[#A7F3D0]"
              : "border-red-500/25 bg-red-500/10 text-red-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-2.5">
          {items.map((item) => {
            const needsTrustline = !hasTrustline(item);
            const isClaiming = claimingId === item.id;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#171A25] px-4 py-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ClaimAssetIcon
                    code={item.assetCode}
                    isNative={item.isNative}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                      {mask(
                        `+${formatStellarAmount(item.amount)} ${item.assetCode}`,
                        `•••• ${item.assetCode}`
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#8E95A9]">
                      {item.sponsor
                        ? `From ${formatShortAddress(item.sponsor, 4, 4)}`
                        : "Incoming Stellar balance"}
                      {needsTrustline ? " · Auto-adds asset" : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleClaim(item)}
                  disabled={Boolean(claimingId)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-50"
                >
                  {isClaiming && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {isClaiming ? "Claiming..." : "Claim"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
