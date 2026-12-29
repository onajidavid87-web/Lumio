"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { AssetSafetyBadge } from "@/components/AssetSafetyBadge";
import { OpenOffersAndTrades } from "@/components/OpenOffersAndTrades";
import { OrderBook } from "@/components/OrderBook";
import { PriceChart } from "@/components/PriceChart";
import { TradeForm } from "@/components/TradeForm";
import {
  AssetVerificationInfo,
  DEFAULT_MARKET_PAIRS,
  MarketPair,
  fetchAssetVerification,
} from "@/lib/markets";
import {
  ChartTimeframe,
  OrderbookSnapshot,
  PricePoint,
  RecentTradeItem,
  UserOpenOffer,
  fetchOrderbook,
  fetchPriceHistory,
  fetchRecentTrades,
  fetchUserOpenOffers,
} from "@/lib/trade";

export function TradeWorkspace({ pair }: { pair: MarketPair }) {
  const router = useRouter();
  const { address } = useWallet();

  const [timeframe, setTimeframe] = useState<ChartTimeframe>("5m");
  const [orderbook, setOrderbook] = useState<OrderbookSnapshot | null>(null);
  const [recentTrades, setRecentTrades] = useState<RecentTradeItem[]>([]);
  const [chartPoints, setChartPoints] = useState<PricePoint[]>([]);
  const [openOffers, setOpenOffers] = useState<UserOpenOffer[]>([]);
  const [assetInfo, setAssetInfo] = useState<AssetVerificationInfo | null>(null);

  const [priceInput, setPriceInput] = useState<string>("0.2000");
  const [isLoadingMarket, setIsLoadingMarket] = useState<boolean>(true);
  const [isLoadingOffers, setIsLoadingOffers] = useState<boolean>(false);
  const [isLoadingAssetInfo, setIsLoadingAssetInfo] = useState<boolean>(true);

  const loadMarket = useCallback(
    async (tf: ChartTimeframe) => {
      setIsLoadingMarket(true);
      try {
        const [book, trades] = await Promise.all([
          fetchOrderbook(pair),
          fetchRecentTrades(pair),
        ]);
        setOrderbook(book);
        setRecentTrades(trades);
        const history = await fetchPriceHistory(pair, tf, trades);
        setChartPoints(history);
      } finally {
        setIsLoadingMarket(false);
      }
    },
    [pair]
  );

  const loadUserOffers = useCallback(
    async (userAddress: string) => {
      setIsLoadingOffers(true);
      try {
        const offers = await fetchUserOpenOffers(userAddress, pair);
        setOpenOffers(offers);
      } finally {
        setIsLoadingOffers(false);
      }
    },
    [pair]
  );

  // Load market data when pair or timeframe changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [book, trades] = await Promise.all([
          fetchOrderbook(pair),
          fetchRecentTrades(pair),
        ]);
        if (!active) return;
        setOrderbook(book);
        setRecentTrades(trades);
        if (book.midPrice) {
          setPriceInput(book.midPrice.toFixed(4));
        }
        const history = await fetchPriceHistory(pair, timeframe, trades);
        if (!active) return;
        setChartPoints(history);
      } finally {
        if (active) setIsLoadingMarket(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [pair, timeframe]);

  // Load SEP-1 asset verification & issuer flags for base asset
  useEffect(() => {
    let active = true;
    fetchAssetVerification(pair.base)
      .then((info) => {
        if (active) setAssetInfo(info);
      })
      .finally(() => {
        if (active) setIsLoadingAssetInfo(false);
      });
    return () => {
      active = false;
    };
  }, [pair.base]);

  // Load user's open offers for this pair
  useEffect(() => {
    if (!address) return;
    let active = true;
    fetchUserOpenOffers(address, pair)
      .then((offers) => {
        if (active) setOpenOffers(offers);
      })
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      active = false;
    };
  }, [address, pair]);

  const handleRefreshAll = async () => {
    await Promise.all([
      loadMarket(timeframe),
      address ? loadUserOffers(address) : Promise.resolve(),
    ]);
  };

  const isCuratedPair = DEFAULT_MARKET_PAIRS.some((p) => p.slug === pair.slug);

  return (
    <div className="space-y-5">
      {/* Pair header + Switcher + SEP-1 Verification */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/markets"
              aria-label="Back to Markets"
              title="All markets"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#12141C] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#10B981]/15 font-mono text-xs font-bold text-[#10B981] ring-1 ring-[#10B981]/30">
                {pair.base.code.slice(0, 4)}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Switch trading pair"
                    value={pair.slug}
                    onChange={(e) =>
                      router.push(`/trade/${encodeURIComponent(e.target.value)}`)
                    }
                    className="rounded-xl border border-white/[0.09] bg-[#12141C] px-2.5 py-1 text-base font-semibold text-[#F8FAFC] focus:border-[#10B981] focus:outline-none"
                  >
                    {DEFAULT_MARKET_PAIRS.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.label}
                      </option>
                    ))}
                    {!isCuratedPair && (
                      <option value={pair.slug}>{pair.label} (Custom)</option>
                    )}
                  </select>
                </div>
                <p className="mt-0.5 text-xs text-[#8E95A9]">
                  {pair.base.name}
                </p>
              </div>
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

        <AssetSafetyBadge info={assetInfo} isLoading={isLoadingAssetInfo} />
      </div>

      {/* Responsive trading grid */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <PriceChart
            pair={pair}
            points={chartPoints}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            midPrice={orderbook?.midPrice ?? null}
            isLoading={isLoadingMarket}
          />

          <OpenOffersAndTrades
            pair={pair}
            openOffers={address ? openOffers : []}
            recentTrades={recentTrades}
            isLoadingTrades={isLoadingMarket}
            isLoadingOffers={isLoadingOffers}
            onOfferCancelled={handleRefreshAll}
          />
        </div>

        <div className="space-y-5 lg:col-span-4">
          <TradeForm
            pair={pair}
            price={priceInput}
            onPriceChange={setPriceInput}
            onOrderSubmitted={handleRefreshAll}
          />

          <OrderBook
            pair={pair}
            orderbook={orderbook}
            isLoading={isLoadingMarket}
            onSelectPrice={setPriceInput}
          />
        </div>
      </div>
    </div>
  );
}
