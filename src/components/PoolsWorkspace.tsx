"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Droplets,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { MarketAsset } from "@/lib/markets";
import {
  PoolOverview,
  buildDepositLiquidityXdr,
  buildWithdrawLiquidityXdr,
  extractPoolErrorMessage,
  fetchTestnetPools,
  getUserPoolPosition,
  hasPoolTrustline,
} from "@/lib/pools";
import {
  TESTNET_EXPLORER_URL,
  buildChangeTrustXdr,
  extractStellarErrorMessage,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import {
  SwapAssetOption,
  getAvailableBalanceForAsset,
  hasTrustlineForAsset,
} from "@/lib/swap";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

function toSwapOpt(asset: MarketAsset): SwapAssetOption {
  return {
    id: asset.isNative ? "native" : `${asset.code}:${asset.issuer}`,
    code: asset.code,
    name: asset.name,
    issuer: asset.issuer,
    isNative: asset.isNative,
  };
}

export function PoolsWorkspace() {
  const {
    address,
    isConnected,
    isConnecting,
    network,
    snapshot,
    connect,
    refreshBalances,
  } = useWallet();

  const [pools, setPools] = useState<PoolOverview[]>([]);
  const [selectedPoolId, setSelectedPoolId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [actionTab, setActionTab] = useState<"deposit" | "withdraw">("deposit");
  const [amountA, setAmountA] = useState("10");
  const [amountB, setAmountB] = useState("");
  const [withdrawShares, setWithdrawShares] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addingCode, setAddingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(null));
  const [success, setSuccess] = useState<{ text: string; hash: string } | null>(
    null
  );

  const loadPools = async () => {
    setIsLoading(true);
    try {
      const list = await fetchTestnetPools(network);
      setPools(list);
      if (list.length > 0 && !selectedPoolId) {
        setSelectedPoolId(list[0].id);
        if (list[0].reserveA > 0 && list[0].reserveB > 0) {
          const ratio = list[0].reserveB / list[0].reserveA;
          setAmountB((10 * ratio).toFixed(4).replace(/\.?0+$/, ""));
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setIsLoading(true);
    });
    fetchTestnetPools(network)
      .then((list) => {
        if (!active) return;
        setPools(list);
        if (list.length > 0) {
          setSelectedPoolId(list[0].id);
          if (list[0].reserveA > 0 && list[0].reserveB > 0) {
            const ratio = list[0].reserveB / list[0].reserveA;
            setAmountB((10 * ratio).toFixed(4).replace(/\.?0+$/, ""));
          }
        } else {
          setSelectedPoolId(null);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [network]);

  const selectedPool = useMemo(
    () => pools.find((p) => p.id === selectedPoolId) ?? pools[0] ?? null,
    [pools, selectedPoolId]
  );

  const userPosition = useMemo(
    () => (selectedPool ? getUserPoolPosition(snapshot, selectedPool) : null),
    [snapshot, selectedPool]
  );

  const availA = useMemo(
    () =>
      selectedPool
        ? getAvailableBalanceForAsset(snapshot, toSwapOpt(selectedPool.assetA))
        : null,
    [snapshot, selectedPool]
  );
  const availB = useMemo(
    () =>
      selectedPool
        ? getAvailableBalanceForAsset(snapshot, toSwapOpt(selectedPool.assetB))
        : null,
    [snapshot, selectedPool]
  );

  const missingAssets = useMemo(() => {
    if (!selectedPool || !isConnected || !snapshot?.isFunded) {
      return [] as MarketAsset[];
    }
    const missing: MarketAsset[] = [];
    if (!hasTrustlineForAsset(snapshot, toSwapOpt(selectedPool.assetA))) {
      missing.push(selectedPool.assetA);
    }
    if (!hasTrustlineForAsset(snapshot, toSwapOpt(selectedPool.assetB))) {
      missing.push(selectedPool.assetB);
    }
    return missing;
  }, [selectedPool, isConnected, snapshot]);

  const handleChangeAmountA = (val: string) => {
    setAmountA(val);
    setError(null);
    setSuccess(null);
    if (selectedPool && selectedPool.reserveA > 0 && selectedPool.reserveB > 0) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) {
        const proportionalB = n * (selectedPool.reserveB / selectedPool.reserveA);
        setAmountB(proportionalB.toFixed(4).replace(/\.?0+$/, ""));
      } else {
        setAmountB("");
      }
    }
  };

  const handleChangeAmountB = (val: string) => {
    setAmountB(val);
    setError(null);
    setSuccess(null);
    if (selectedPool && selectedPool.reserveA > 0 && selectedPool.reserveB > 0) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) {
        const proportionalA = n * (selectedPool.reserveA / selectedPool.reserveB);
        setAmountA(proportionalA.toFixed(4).replace(/\.?0+$/, ""));
      } else {
        setAmountA("");
      }
    }
  };

  const handleAddMissingAsset = async (asset: MarketAsset) => {
    if (!address || !asset.issuer) return;
    setAddingCode(asset.code);
    setError(null);
    try {
      const xdr = await buildChangeTrustXdr({
        accountAddress: address,
        assetCode: asset.code,
        issuer: asset.issuer,
      });
      let signed: string;
      try {
        signed = await signTxWithWalletKit(xdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }
      await submitSignedXdr(signed);
      await refreshBalances();
    } catch (err) {
      setError(extractStellarErrorMessage(err));
    } finally {
      setAddingCode(null);
    }
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !selectedPool) return;
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const xdr = await buildDepositLiquidityXdr({
        accountAddress: address,
        pool: selectedPool,
        amountA,
        amountB,
        hasExistingPoolTrustline: hasPoolTrustline(snapshot, selectedPool.id),
      });
      let signed: string;
      try {
        signed = await signTxWithWalletKit(xdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }
      const res = await submitSignedXdr(signed);
      await Promise.all([refreshBalances(), loadPools()]);
      setSuccess({
        text: `Added liquidity to ${selectedPool.label}`,
        hash: res.hash,
      });
    } catch (err) {
      setError(extractPoolErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !selectedPool) return;
    setIsSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const xdr = await buildWithdrawLiquidityXdr({
        accountAddress: address,
        pool: selectedPool,
        shareAmount: withdrawShares,
      });
      let signed: string;
      try {
        signed = await signTxWithWalletKit(xdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }
      const res = await submitSignedXdr(signed);
      await Promise.all([refreshBalances(), loadPools()]);
      setWithdrawShares("");
      setSuccess({
        text: `Removed liquidity from ${selectedPool.label}`,
        hash: res.hash,
      });
    } catch (err) {
      setError(extractPoolErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#F8FAFC]">Pools</h1>
          <p className="text-xs text-[#8E95A9]">
            Provide Stellar AMM liquidity and earn 0.30% swap fees
          </p>
        </div>

        <button
          type="button"
          onClick={loadPools}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#12141C] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] transition hover:border-white/20 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-[#10B981]" : "text-[#8E95A9]"}`}
          />
          Refresh
        </button>
      </div>

      {isLoading && pools.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-44 animate-pulse rounded-3xl bg-white/[0.04] lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-3xl bg-white/[0.04] lg:col-span-5" />
        </div>
      ) : pools.length === 0 ? (
        <section className="fintech-card rounded-3xl p-8 text-center text-sm text-[#8E95A9]">
          No Stellar {network === "mainnet" ? "Mainnet" : "Testnet"} liquidity pools found right now.
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Pool cards */}
          <div className="space-y-4 lg:col-span-7">
            {pools.map((pool) => {
              const pos = getUserPoolPosition(snapshot, pool);
              const isSelected = selectedPool?.id === pool.id;

              return (
                <button
                  key={pool.id}
                  type="button"
                  onClick={() => {
                    setSelectedPoolId(pool.id);
                    setError(null);
                    setSuccess(null);
                  }}
                  className={`fintech-card w-full rounded-3xl p-5 text-left transition ${
                    isSelected
                      ? "border-[#10B981]/45 ring-1 ring-[#10B981]/25"
                      : "hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/30">
                        <Droplets className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-semibold text-[#F8FAFC]">
                            {pool.label}
                          </h2>
                          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-[#34D399]">
                            {(pool.feeBps / 100).toFixed(2)}% fee
                          </span>
                        </div>
                        <p className="text-xs text-[#8E95A9]">
                          {pool.totalTrustlines}{" "}
                          {pool.totalTrustlines === 1 ? "provider" : "providers"}
                        </p>
                      </div>
                    </div>

                    {pos && pos.shares > 0 && (
                      <span className="rounded-full bg-[#10B981]/15 px-3 py-1 font-mono text-xs font-semibold text-[#34D399] tabular-nums">
                        {pos.sharePercent.toFixed(2)}% share
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-white/[0.06] bg-[#0D0F16] p-3.5 text-xs">
                    <div>
                      <p className="text-[#8E95A9]">{pool.assetA.code} reserve</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                        {formatStellarAmount(pool.reserveA.toFixed(2))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#8E95A9]">{pool.assetB.code} reserve</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                        {formatStellarAmount(pool.reserveB.toFixed(2))}
                      </p>
                    </div>
                  </div>

                  {pos && pos.shares > 0 && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8E95A9]">
                      <span>Your pooled balance:</span>
                      <span className="font-mono text-[#F8FAFC] tabular-nums">
                        {formatStellarAmount(pos.underlyingA.toFixed(2))}{" "}
                        {pool.assetA.code} +{" "}
                        {formatStellarAmount(pos.underlyingB.toFixed(2))}{" "}
                        {pool.assetB.code}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Deposit / Withdraw form */}
          {selectedPool && (
            <section className="fintech-card rounded-3xl p-5 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F8FAFC]">
                  {selectedPool.label}
                </h2>
                <div className="inline-flex rounded-full border border-white/[0.08] bg-[#0D0F16] p-0.5">
                  {(["deposit", "withdraw"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setActionTab(tab);
                        setError(null);
                        setSuccess(null);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                        actionTab === tab
                          ? "bg-[#10B981] text-[#041B11]"
                          : "text-[#8E95A9] hover:text-[#F8FAFC]"
                      }`}
                    >
                      {tab === "deposit" ? "Add" : "Remove"}
                    </button>
                  ))}
                </div>
              </div>

              {actionTab === "deposit" ? (
                <form onSubmit={handleDeposit} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#8E95A9]">
                      <label htmlFor="pool-a">{selectedPool.assetA.code}</label>
                      {isConnected && availA !== null && (
                        <span className="tabular-nums">
                          Available: {formatStellarAmount(availA.toFixed(2))}
                        </span>
                      )}
                    </div>
                    <input
                      id="pool-a"
                      type="text"
                      inputMode="decimal"
                      value={amountA}
                      onChange={(e) => handleChangeAmountA(e.target.value)}
                      placeholder="0.00"
                      required
                      className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 font-mono text-sm font-semibold text-[#F8FAFC] focus:border-[#10B981] focus:outline-none tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#8E95A9]">
                      <label htmlFor="pool-b">{selectedPool.assetB.code}</label>
                      {isConnected && availB !== null && (
                        <span className="tabular-nums">
                          Available: {formatStellarAmount(availB.toFixed(2))}
                        </span>
                      )}
                    </div>
                    <input
                      id="pool-b"
                      type="text"
                      inputMode="decimal"
                      value={amountB}
                      onChange={(e) => handleChangeAmountB(e.target.value)}
                      placeholder="0.00"
                      required
                      className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 font-mono text-sm font-semibold text-[#F8FAFC] focus:border-[#10B981] focus:outline-none tabular-nums"
                    />
                  </div>

                  {missingAssets.map((asset) => (
                    <div
                      key={`${asset.code}-${asset.issuer}`}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]"
                    >
                      <span>Add {asset.code} before depositing.</span>
                      <button
                        type="button"
                        onClick={() => handleAddMissingAsset(asset)}
                        disabled={addingCode !== null}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#10B981] px-3 py-1 text-xs font-semibold text-[#041B11] hover:bg-[#34D399] disabled:opacity-60"
                      >
                        {addingCode === asset.code ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        Add {asset.code}
                      </button>
                    </div>
                  ))}

                  {error && (
                    <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <span>{error}</span>
                    </div>
                  )}

                  {success && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                        <span>{success.text}</span>
                      </div>
                      <a
                        href={`${TESTNET_EXPLORER_URL}/tx/${success.hash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#34D399] hover:underline"
                      >
                        Receipt
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}

                  {!isConnected ? (
                    <button
                      type="button"
                      onClick={connect}
                      disabled={isConnecting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399]"
                    >
                      <Wallet className="h-4 w-4" />
                      {isConnecting ? "Connecting..." : "Connect wallet"}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={
                        isSubmitting ||
                        missingAssets.length > 0 ||
                        !snapshot?.isFunded
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
                    >
                      {isSubmitting && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      {isSubmitting ? "Adding liquidity..." : "Add liquidity"}
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleWithdraw} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#8E95A9]">
                      <label htmlFor="withdraw-shares">Pool shares</label>
                      <span className="tabular-nums">
                        Your shares:{" "}
                        {userPosition
                          ? formatStellarAmount(userPosition.shares.toFixed(4))
                          : "0.00"}
                      </span>
                    </div>
                    <input
                      id="withdraw-shares"
                      type="text"
                      inputMode="decimal"
                      value={withdrawShares}
                      onChange={(e) => setWithdrawShares(e.target.value)}
                      placeholder="0.00"
                      required
                      className="w-full rounded-2xl border border-white/[0.1] bg-[#1A1D28] px-4 py-2.5 font-mono text-sm font-semibold text-[#F8FAFC] focus:border-[#10B981] focus:outline-none tabular-nums"
                    />

                    {userPosition && userPosition.shares > 0 && (
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {[0.25, 0.5, 0.75, 1].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() =>
                              setWithdrawShares(
                                (userPosition.shares * pct)
                                  .toFixed(7)
                                  .replace(/\.?0+$/, "")
                              )
                            }
                            className="rounded-lg bg-[#1A1D28] py-1 text-[11px] font-medium text-[#8E95A9] hover:text-[#F8FAFC]"
                          >
                            {pct === 1 ? "Max" : `${pct * 100}%`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      <span>{error}</span>
                    </div>
                  )}

                  {success && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                        <span>{success.text}</span>
                      </div>
                      <a
                        href={`${TESTNET_EXPLORER_URL}/tx/${success.hash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#34D399] hover:underline"
                      >
                        Receipt
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}

                  {!isConnected ? (
                    <button
                      type="button"
                      onClick={connect}
                      disabled={isConnecting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399]"
                    >
                      <Wallet className="h-4 w-4" />
                      Connect wallet
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={
                        isSubmitting ||
                        !userPosition ||
                        userPosition.shares <= 0
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6B7280]"
                    >
                      {isSubmitting && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      {isSubmitting
                        ? "Removing liquidity..."
                        : "Remove liquidity"}
                    </button>
                  )}
                </form>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
