"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { MarketPair } from "@/lib/markets";
import {
  TESTNET_EXPLORER_URL,
  formatStellarAmount,
  submitSignedXdr,
} from "@/lib/stellar";
import {
  RecentTradeItem,
  UserOpenOffer,
  buildCancelOfferXdr,
  extractTradeErrorMessage,
} from "@/lib/trade";
import { parseKitError, signTxWithWalletKit } from "@/lib/wallet-kit";

interface OpenOffersAndTradesProps {
  pair: MarketPair;
  openOffers: UserOpenOffer[];
  recentTrades: RecentTradeItem[];
  myTrades: RecentTradeItem[];
  isLoadingTrades: boolean;
  isLoadingOffers: boolean;
  onOfferCancelled: () => Promise<void>;
}

function TradesTable({
  pair,
  trades,
}: {
  pair: MarketPair;
  trades: RecentTradeItem[];
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/[0.06] bg-[#0D0F16]">
      <table className="w-full text-left font-mono text-xs tabular-nums">
        <thead>
          <tr className="border-b border-white/[0.06] text-[11px] text-[#8E95A9]">
            <th className="px-4 py-2.5 font-sans font-medium">
              Price ({pair.counter.code})
            </th>
            <th className="px-4 py-2.5 text-right font-sans font-medium">
              Size ({pair.base.code})
            </th>
            <th className="px-4 py-2.5 text-right font-sans font-medium">
              Total ({pair.counter.code})
            </th>
            <th className="px-4 py-2.5 text-right font-sans font-medium">
              Time
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {trades.map((trade) => (
            <tr key={trade.id}>
              <td
                className={`px-4 py-2.5 font-medium ${
                  trade.side === "buy" ? "text-[#34D399]" : "text-red-400"
                }`}
              >
                {trade.price.toFixed(4)}
              </td>
              <td className="px-4 py-2.5 text-right text-[#F8FAFC]">
                {formatStellarAmount(trade.amountBase.toFixed(2))}
              </td>
              <td className="px-4 py-2.5 text-right text-[#8E95A9]">
                {formatStellarAmount(trade.totalCounter.toFixed(2))}
              </td>
              <td className="px-4 py-2.5 text-right text-[#6B7280]">
                {new Date(trade.timestamp).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OpenOffersAndTrades({
  pair,
  openOffers,
  recentTrades,
  myTrades,
  isLoadingTrades,
  isLoadingOffers,
  onOfferCancelled,
}: OpenOffersAndTradesProps) {
  const { address, isConnected, refreshBalances } = useWallet();
  const [tab, setTab] = useState<"offers" | "trades" | "my-trades">("offers");
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  useAutoDismiss(cancelError, () => setCancelError(null));
  const [cancelSuccess, setCancelSuccess] = useState<{
    offerId: string;
    hash: string;
  } | null>(null);

  const handleCancel = async (offer: UserOpenOffer) => {
    if (!address) return;
    setCancellingId(offer.id);
    setCancelError(null);
    setCancelSuccess(null);

    try {
      const unsignedXdr = await buildCancelOfferXdr({
        accountAddress: address,
        offer,
      });

      let signedXdr: string;
      try {
        signedXdr = await signTxWithWalletKit(unsignedXdr, address);
      } catch (kitErr) {
        throw new Error(await parseKitError(kitErr));
      }

      const result = await submitSignedXdr(signedXdr);
      await Promise.all([refreshBalances(), onOfferCancelled()]);
      setCancelSuccess({ offerId: offer.id, hash: result.hash });
    } catch (err) {
      setCancelError(extractTradeErrorMessage(err));
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="fintech-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-white/[0.08] bg-[#0D0F16] p-1">
          <button
            type="button"
            onClick={() => setTab("offers")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
              tab === "offers"
                ? "bg-[#10B981] text-[#041B11]"
                : "text-[#8E95A9] hover:text-[#F8FAFC]"
            }`}
          >
            Open offers{isConnected ? ` (${openOffers.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setTab("trades")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
              tab === "trades"
                ? "bg-[#10B981] text-[#041B11]"
                : "text-[#8E95A9] hover:text-[#F8FAFC]"
            }`}
          >
            Recent trades
          </button>
          <button
            type="button"
            onClick={() => setTab("my-trades")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
              tab === "my-trades"
                ? "bg-[#10B981] text-[#041B11]"
                : "text-[#8E95A9] hover:text-[#F8FAFC]"
            }`}
          >
            My trades{isConnected && myTrades.length > 0 ? ` (${myTrades.length})` : ""}
          </button>
        </div>
      </div>

      {cancelError && (
        <div className="mb-3 flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{cancelError}</span>
        </div>
      )}

      {cancelSuccess && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
            <span>Offer #{cancelSuccess.offerId} cancelled</span>
          </div>
          <a
            href={`${TESTNET_EXPLORER_URL}/tx/${cancelSuccess.hash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#34D399] hover:underline"
          >
            Receipt
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {tab === "offers" ? (
        !isConnected ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-8 text-center text-xs text-[#8E95A9]">
            Connect your wallet to see and cancel your open {pair.label} offers.
          </div>
        ) : isLoadingOffers && openOffers.length === 0 ? (
          <div className="space-y-2">
            <div className="h-12 w-full animate-pulse rounded-xl bg-white/[0.04]" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-white/[0.04]" />
          </div>
        ) : openOffers.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-8 text-center text-xs text-[#8E95A9]">
            You have no open {pair.label} offers.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0D0F16]">
            {openOffers.map((offer) => (
              <div
                key={offer.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      offer.side === "buy"
                        ? "bg-[#10B981]/15 text-[#34D399]"
                        : "bg-red-500/15 text-red-400"
                    }`}
                  >
                    {offer.side === "buy" ? "Buy" : "Sell"}
                  </span>
                  <div>
                    <p className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                      {formatStellarAmount(offer.amountBase.toFixed(2))}{" "}
                      {pair.base.code} @ {offer.price.toFixed(4)}{" "}
                      {pair.counter.code}
                    </p>
                    <p className="font-mono text-[11px] text-[#8E95A9] tabular-nums">
                      Total {formatStellarAmount(offer.totalCounter.toFixed(2))}{" "}
                      {pair.counter.code}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCancel(offer)}
                  disabled={cancellingId === offer.id}
                  className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#1A1D28] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-red-500/40 hover:text-red-300 disabled:opacity-50"
                >
                  {cancellingId === offer.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <X className="h-3.5 w-3.5" />
                  )}
                  {cancellingId === offer.id ? "Cancelling" : "Cancel"}
                </button>
              </div>
            ))}
          </div>
        )
      ) : tab === "trades" ? (
        isLoadingTrades && recentTrades.length === 0 ? (
          <div className="space-y-2">
            <div className="h-10 w-full animate-pulse rounded-xl bg-white/[0.04]" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-white/[0.04]" />
          </div>
        ) : recentTrades.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-8 text-center text-xs text-[#8E95A9]">
            No recent trades for {pair.label} yet.
          </div>
        ) : (
          <TradesTable pair={pair} trades={recentTrades} />
        )
      ) : !isConnected ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-8 text-center text-xs text-[#8E95A9]">
          Connect your wallet to see your filled {pair.label} trades.
        </div>
      ) : myTrades.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#0D0F16] px-4 py-8 text-center text-xs text-[#8E95A9]">
          You have no filled trades on {pair.label} yet.
        </div>
      ) : (
        <TradesTable pair={pair} trades={myTrades} />
      )}
    </section>
  );
}
