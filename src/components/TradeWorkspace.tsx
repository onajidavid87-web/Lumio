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
  fetchUserRecentTrades,
  streamOrderbook,
  streamRecentTrades,
} from "@/lib/trade";

export function TradeWorkspace({ pair }: { pair: MarketPair }) {
  const router = useRouter();
  const { address } = useWallet();

  const [timeframe, setTimeframe] = useState<ChartTimeframe>("5m");
  const [orderbook, setOrderbook] = useState<OrderbookSnapshot | null>(null);
  const [recentTrades, setRecentTrades] = useState<RecentTradeItem[]>([]);
  const [chartPoints, setChartPoints] = useState<PricePoint[]>([]);
  const [openOffers, setOpenOffers] = useState<UserOpenOffer[]>([]);
  const [myTrades, setMyTrades] = useState<RecentTradeItem[]>([]);
  const [assetInfo, setAssetInfo] = useState<AssetVerificationInfo | null>(null);

  const [priceInput, setPriceInput] = useState<string>("0.2000");
  const [isLoadingMarket, setIsLoadingMarket] = useState<boolean>(true);
  const [isLoadingOffers, setIsLoadingOffers] = useState<boolean>(false);
  const [isLoadingAssetInfo, setIsLoadingAssetInfo] = useState<boolean>(true);
  const [isLiveStream, setIsLiveStream] = useState<boolean>(false);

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

  const loadUserActivity = useCallback(
    async (userAddress: string) => {
      setIsLoadingOffers(true);
      try {
        const [offers, userTrades] = await Promise.all([
          fetchUserOpenOffers(userAddress, pair),
          fetchUserRecentTrades(userAddress, pair),
        ]);
        setOpenOffers(offers);
        setMyTrades(userTrades);
      } finally {
        setIsLoadingOffers(false);
      }
    },
    [pair]
  );

  // Initial load + timeframe refresh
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

  // Live Horizon SSE streams for orderbook + incoming trades
  useEffect(() => {
    let active = true;

    const closeBookStream = streamOrderbook(
      pair,
      (snapshot) => {
        if (!active) return;
        setOrderbook(snapshot);
        setIsLiveStream(true);
      },
      () => {
        if (active) setIsLiveStream(false);
      }
    );

    const closeTradesStream = streamRecentTrades(
      pair,
      (incoming) => {
        if (!active) return;
        setIsLiveStream(true);
        setRecentTrades((prev) => {
          if (prev.some((t) => t.id === incoming.id)) return prev;
          return [incoming, ...prev].slice(0, 25);
        });
        setChartPoints((prev) => {
          const ts = new Date(incoming.timestamp).getTime();
          return [
            ...prev,
            {
              timestamp: ts,
              open: incoming.price,
              high: incoming.price,
              low: incoming.price,
              close: incoming.price,
              price: incoming.price,
              volumeBase: incoming.amountBase,
            },
          ];
        });
      },
      () => {
        if (active) setIsLiveStream(false);
      }
    );

    return () => {
      active = false;
      closeBookStream();
      closeTradesStream();
    };
  }, [pair]);

  // SEP-1 asset verification & issuer flags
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

  // Connected user's open offers + filled trades
  useEffect(() => {
    if (!address) return;
    let active = true;
    Promise.all([
      fetchUserOpenOffers(address, pair),
      fetchUserRecentTrades(address, pair),
    ])
      .then(([offers, userTrades]) => {
        if (!active) return;
        setOpenOffers(offers);
        setMyTrades(userTrades);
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
      address ? loadUserActivity(address) : Promise.resolve(),
    ]);
  };

  const isCuratedPair = DEFAULT_MARKET_PAIRS.some((p) => p.slug === pair.slug);

  return (
    <div className="space-y-5">
      {/* Pair header + Switcher + Live stream badge + SEP-1 Verification */}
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

                  {isLiveStream && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                      </span>
                      Live
                    </span>
                  )}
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
            myTrades={address ? myTrades : []}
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
