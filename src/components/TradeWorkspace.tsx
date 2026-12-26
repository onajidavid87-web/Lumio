"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { OpenOffersAndTrades } from "@/components/OpenOffersAndTrades";
import { OrderBook } from "@/components/OrderBook";
import { PriceChart } from "@/components/PriceChart";
import { TradeForm } from "@/components/TradeForm";
import {
  ChartTimeframe,
  OrderbookSnapshot,
  PricePoint,
  RecentTradeItem,
  TRADE_BASE_CODE,
  UserOpenOffer,
  fetchOrderbook,
  fetchPriceHistory,
  fetchRecentTrades,
  fetchUserOpenOffers,
} from "@/lib/trade";

export function TradeWorkspace() {
  const { address } = useWallet();

  const [timeframe, setTimeframe] = useState<ChartTimeframe>("5m");
  const [orderbook, setOrderbook] = useState<OrderbookSnapshot | null>(null);
  const [recentTrades, setRecentTrades] = useState<RecentTradeItem[]>([]);
  const [chartPoints, setChartPoints] = useState<PricePoint[]>([]);
  const [openOffers, setOpenOffers] = useState<UserOpenOffer[]>([]);

  const [priceInput, setPriceInput] = useState<string>("0.2000");
  const [isLoadingMarket, setIsLoadingMarket] = useState<boolean>(true);
  const [isLoadingOffers, setIsLoadingOffers] = useState<boolean>(false);

  const loadMarket = useCallback(async (tf: ChartTimeframe) => {
    setIsLoadingMarket(true);
    try {
      const [book, trades] = await Promise.all([
        fetchOrderbook(),
        fetchRecentTrades(),
      ]);
      setOrderbook(book);
      setRecentTrades(trades);

      const history = await fetchPriceHistory(tf, trades);
      setChartPoints(history);
    } finally {
      setIsLoadingMarket(false);
    }
  }, []);

  const loadUserOffers = useCallback(async (userAddress: string) => {
    setIsLoadingOffers(true);
    try {
      const offers = await fetchUserOpenOffers(userAddress);
      setOpenOffers(offers);
    } finally {
      setIsLoadingOffers(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [book, trades] = await Promise.all([
          fetchOrderbook(),
          fetchRecentTrades(),
        ]);
        if (!active) return;
        setOrderbook(book);
        setRecentTrades(trades);
        const history = await fetchPriceHistory(timeframe, trades);
        if (!active) return;
        setChartPoints(history);
      } finally {
        if (active) setIsLoadingMarket(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [timeframe]);

  useEffect(() => {
    if (!address) return;
    let active = true;
    fetchUserOpenOffers(address)
      .then((offers) => {
        if (active) setOpenOffers(offers);
      })
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      active = false;
    };
  }, [address]);

  const handleRefreshAll = async () => {
    await Promise.all([
      loadMarket(timeframe),
      address ? loadUserOffers(address) : Promise.resolve(),
    ]);
  };

  return (
    <div className="space-y-5">
      {/* Pair header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#10B981]/15 font-mono text-xs font-bold text-[#10B981] ring-1 ring-[#10B981]/30">
            {TRADE_BASE_CODE}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-[#F8FAFC]">
                {TRADE_BASE_CODE} / XLM
              </h1>
              <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#8E95A9]">
                Order book
              </span>
            </div>
            <p className="text-xs text-[#8E95A9]">
              Stellar Testnet limit orders
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isLoadingMarket}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#12141C] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] transition hover:border-white/20 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoadingMarket ? "animate-spin text-[#10B981]" : "text-[#8E95A9]"}`}
          />
          Refresh
        </button>
      </div>

      {/* Responsive trading grid */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <PriceChart
            points={chartPoints}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            midPrice={orderbook?.midPrice ?? null}
            isLoading={isLoadingMarket}
          />

          <OpenOffersAndTrades
            openOffers={address ? openOffers : []}
            recentTrades={recentTrades}
            isLoadingTrades={isLoadingMarket}
            isLoadingOffers={isLoadingOffers}
            onOfferCancelled={handleRefreshAll}
          />
        </div>

        <div className="space-y-5 lg:col-span-4">
          <TradeForm
            price={priceInput}
            onPriceChange={setPriceInput}
            onOrderSubmitted={handleRefreshAll}
          />

          <OrderBook
            orderbook={orderbook}
            isLoading={isLoadingMarket}
            onSelectPrice={setPriceInput}
          />
        </div>
      </div>
    </div>
  );
}
