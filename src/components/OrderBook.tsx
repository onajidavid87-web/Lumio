"use client";

import { MarketPair } from "@/lib/markets";
import { formatStellarAmount } from "@/lib/stellar";
import { OrderbookSnapshot } from "@/lib/trade";

interface OrderBookProps {
  pair: MarketPair;
  orderbook: OrderbookSnapshot | null;
  isLoading: boolean;
  onSelectPrice: (price: string) => void;
}

export function OrderBook({
  pair,
  orderbook,
  isLoading,
  onSelectPrice,
}: OrderBookProps) {
  const asksReversed = orderbook ? [...orderbook.asks].reverse() : [];
  const bids = orderbook?.bids ?? [];

  return (
    <section className="fintech-card rounded-3xl p-5">
      <div className="mb-3.5 flex items-center justify-between">
        <h2 className="text-base font-semibold text-[#F8FAFC]">Order book</h2>
        <span className="text-xs text-[#8E95A9]">Tap price to fill</span>
      </div>

      <div className="grid grid-cols-3 pb-2 text-[11px] font-medium text-[#8E95A9]">
        <span>Price ({pair.counter.code})</span>
        <span className="text-right">Size ({pair.base.code})</span>
        <span className="text-right">Total ({pair.counter.code})</span>
      </div>

      {isLoading && !orderbook ? (
        <div className="space-y-1.5 py-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-7 w-full animate-pulse rounded-lg bg-white/[0.04]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-1">
          <div className="space-y-1">
            {asksReversed.length === 0 ? (
              <p className="py-3 text-center text-xs text-[#6B7280]">
                No sell offers
              </p>
            ) : (
              asksReversed.map((ask, idx) => (
                <button
                  key={`ask-${ask.price}-${idx}`}
                  type="button"
                  onClick={() => onSelectPrice(ask.price.toFixed(4))}
                  className="relative grid w-full grid-cols-3 overflow-hidden rounded-lg px-2 py-1.5 font-mono text-xs tabular-nums transition hover:bg-white/[0.04]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 bg-red-500/[0.10]"
                    style={{ width: `${ask.depthPercent}%` }}
                  />
                  <span className="relative text-left font-medium text-red-400">
                    {ask.price.toFixed(4)}
                  </span>
                  <span className="relative text-right text-[#F8FAFC]">
                    {formatStellarAmount(ask.amountBase.toFixed(2))}
                  </span>
                  <span className="relative text-right text-[#8E95A9]">
                    {formatStellarAmount(ask.totalCounter.toFixed(2))}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="my-2 flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0D0F16] px-3 py-2 text-xs">
            <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
              {orderbook?.midPrice !== null && orderbook?.midPrice !== undefined
                ? `${orderbook.midPrice.toFixed(4)} ${pair.counter.code}`
                : "—"}
            </span>
            <span className="text-[11px] text-[#8E95A9] tabular-nums">
              {orderbook?.spreadPercent !== null &&
              orderbook?.spreadPercent !== undefined
                ? `Spread ${orderbook.spreadPercent.toFixed(2)}%`
                : "Spread —"}
            </span>
          </div>

          <div className="space-y-1">
            {bids.length === 0 ? (
              <p className="py-3 text-center text-xs text-[#6B7280]">
                No buy offers
              </p>
            ) : (
              bids.map((bid, idx) => (
                <button
                  key={`bid-${bid.price}-${idx}`}
                  type="button"
                  onClick={() => onSelectPrice(bid.price.toFixed(4))}
                  className="relative grid w-full grid-cols-3 overflow-hidden rounded-lg px-2 py-1.5 font-mono text-xs tabular-nums transition hover:bg-white/[0.04]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 bg-[#10B981]/[0.12]"
                    style={{ width: `${bid.depthPercent}%` }}
                  />
                  <span className="relative text-left font-medium text-[#34D399]">
                    {bid.price.toFixed(4)}
                  </span>
                  <span className="relative text-right text-[#F8FAFC]">
                    {formatStellarAmount(bid.amountBase.toFixed(2))}
                  </span>
                  <span className="relative text-right text-[#8E95A9]">
                    {formatStellarAmount(bid.totalCounter.toFixed(2))}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
