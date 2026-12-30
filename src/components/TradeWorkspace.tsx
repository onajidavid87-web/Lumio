"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, RefreshCw } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { AssetSafetyBadge } from "@/components/AssetSafetyBadge";
import { MarketSelectModal } from "@/components/MarketSelectModal";
import { OpenOffersAndTrades } from "@/components/OpenOffersAndTrades";
import { OrderBook } from "@/components/OrderBook";
import { PriceChart } from "@/components/PriceChart";
import { TradeForm } from "@/components/TradeForm";
import {
  AssetVerificationInfo,
  MAINNET_MARKET_PAIRS,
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

export function TradeWorkspace({ pair: initialPair }: { pair: MarketPair }) {
  const router = useRouter();
  const { address, network } = useWallet();

  // Never show Testnet-only LUM pair on Mainnet
  const pair = useMemo(() => {
    if (network === "mainnet" && initialPair.base.curatedStatus === "testnet") {
      return MAINNET_MARKET_PAIRS[0];
    }
    return initialPair;
  }, [network, initialPair]);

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
  const [showMarketPicker, setShowMarketPicker] = useState<boolean>(false);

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
      .catch(() => {});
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

  const stats = useMemo(() => {
    const lastPrice =
      chartPoints.length > 0
        ? chartPoints[chartPoints.length - 1].close
        : orderbook?.midPrice ?? null;
    const firstOpen = chartPoints.length > 0 ? chartPoints[0].open : null;
    const changePct =
      firstOpen && lastPrice && firstOpen > 0
        ? ((lastPrice - firstOpen) / firstOpen) * 100
        : null;
    const high = chartPoints.length
      ? Math.max(...chartPoints.map((p) => p.high))
      : null;
    const low = chartPoints.length
      ? Math.min(...chartPoints.map((p) => p.low))
      : null;
    return { lastPrice, changePct, high, low };
  }, [chartPoints, orderbook]);

  return (
    <>
      <div className="space-y-4">
        {/* Pro Market Stats Strip */}
        <section className="fintech-hero rounded-3xl px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 sm:gap-5">
              <div className="flex items-center gap-2.5">
                <Link
                  href="/markets"
                  aria-label="Back to Markets"
                  title="All markets"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:border-white/20 hover:text-[#F8FAFC]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>

                <button
                  type="button"
                  onClick={() => setShowMarketPicker(true)}
                  className="inline-flex items-center gap-2.5 rounded-2xl border border-white/[0.09] bg-[#171A25] px-3 py-1.5 text-left transition hover:border-[#10B981]/45"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#10B981]/15 font-mono text-[11px] font-bold text-[#10B981] ring-1 ring-[#10B981]/30">
                    {pair.base.code.slice(0, 4)}
                  </span>
                  <span className="text-sm font-semibold text-[#F8FAFC]">
                    {pair.label}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#8E95A9]" />
                </button>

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

              <div className="hidden h-7 w-px bg-white/[0.08] md:block" />

              <div className="hidden flex-wrap items-center gap-6 text-xs md:flex">
                <div>
                  <p className="text-[11px] text-[#8E95A9]">Last price</p>
                  <p className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                    {stats.lastPrice !== null
                      ? `${stats.lastPrice.toFixed(4)} ${pair.counter.code}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#8E95A9]">Change</p>
                  <p
                    className={`font-mono font-semibold tabular-nums ${
                      stats.changePct === null
                        ? "text-[#8E95A9]"
                        : stats.changePct >= 0
                          ? "text-[#34D399]"
                          : "text-red-400"
                    }`}
                  >
                    {stats.changePct !== null
                      ? `${stats.changePct >= 0 ? "+" : ""}${stats.changePct.toFixed(2)}%`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#8E95A9]">High / Low</p>
                  <p className="font-mono text-[#CBD5E1] tabular-nums">
                    {stats.high !== null && stats.low !== null
                      ? `${stats.high.toFixed(4)} / ${stats.low.toFixed(4)}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#8E95A9]">Spread</p>
                  <p className="font-mono text-[#CBD5E1] tabular-nums">
                    {orderbook?.spreadPercent !== null &&
                    orderbook?.spreadPercent !== undefined
                      ? `${orderbook.spreadPercent.toFixed(2)}%`
                      : "—"}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isLoadingMarket}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#171A25] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition hover:border-white/20 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingMarket ? "animate-spin text-[#10B981]" : "text-[#8E95A9]"}`}
              />
              Refresh
            </button>
          </div>
        </section>

        <AssetSafetyBadge info={assetInfo} isLoading={isLoadingAssetInfo} />

        {/* Pro 3-column Exchange Terminal on xl, 2-column on lg, 1-column on mobile */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8 xl:col-span-6">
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

          <div className="lg:col-span-4 xl:col-span-3">
            <OrderBook
              pair={pair}
              orderbook={orderbook}
              isLoading={isLoadingMarket}
              onSelectPrice={setPriceInput}
            />
          </div>

          <div className="lg:col-span-12 xl:col-span-3">
            <TradeForm
              pair={pair}
              price={priceInput}
              onPriceChange={setPriceInput}
              onOrderSubmitted={handleRefreshAll}
            />
          </div>
        </div>
      </div>

      {showMarketPicker && (
        <MarketSelectModal
          activeSlug={pair.slug}
          onSelect={(slug) =>
            router.push(`/trade/${encodeURIComponent(slug)}`)
          }
          onClose={() => setShowMarketPicker(false)}
        />
      )}
    </>
  );
}
