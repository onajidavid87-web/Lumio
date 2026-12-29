"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  type UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { useTheme } from "@/context/ThemeContext";
import { MarketPair } from "@/lib/markets";
import { ChartTimeframe, PricePoint } from "@/lib/trade";

interface PriceChartProps {
  pair: MarketPair;
  points: PricePoint[];
  timeframe: ChartTimeframe;
  onTimeframeChange: (tf: ChartTimeframe) => void;
  midPrice: number | null;
  isLoading: boolean;
}

const TIMEFRAMES: ChartTimeframe[] = ["5m", "15m", "1H", "1D"];

export function PriceChart({
  pair,
  points,
  timeframe,
  onTimeframeChange,
  midPrice,
  isLoading,
}: PriceChartProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [chartType, setChartType] = useState<"candles" | "line">("candles");

  // Deduplicate & strictly sort by UTC seconds for lightweight-charts
  const normalizedPoints = useMemo(() => {
    const bySec = new Map<number, PricePoint>();
    for (const p of points) {
      const sec = Math.floor(p.timestamp / 1000);
      if (!Number.isFinite(sec) || !Number.isFinite(p.close)) continue;
      const existing = bySec.get(sec);
      if (!existing) {
        bySec.set(sec, { ...p, timestamp: sec * 1000 });
      } else {
        bySec.set(sec, {
          timestamp: sec * 1000,
          open: existing.open,
          high: Math.max(existing.high, p.high),
          low: Math.min(existing.low, p.low),
          close: p.close,
          price: p.close,
          volumeBase: existing.volumeBase + p.volumeBase,
        });
      }
    }
    return Array.from(bySec.values()).sort((a, b) => a.timestamp - b.timestamp);
  }, [points]);

  const latestPoint =
    normalizedPoints.length > 0
      ? normalizedPoints[normalizedPoints.length - 1]
      : null;
  const firstPoint = normalizedPoints.length > 0 ? normalizedPoints[0] : null;
  const displayPrice = latestPoint ? latestPoint.close : midPrice;
  const priceChangePct =
    firstPoint && latestPoint && firstPoint.open > 0
      ? ((latestPoint.close - firstPoint.open) / firstPoint.open) * 100
      : null;

  const lowPrice = useMemo(
    () =>
      normalizedPoints.length
        ? Math.min(...normalizedPoints.map((p) => p.low))
        : null,
    [normalizedPoints]
  );
  const highPrice = useMemo(
    () =>
      normalizedPoints.length
        ? Math.max(...normalizedPoints.map((p) => p.high))
        : null,
    [normalizedPoints]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || normalizedPoints.length === 0) return;

    const isLight = theme === "light";
    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: isLight ? "#F8FAFC" : "#0D0F16" },
        textColor: isLight ? "#475569" : "#8E95A9",
        fontFamily: "var(--font-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: {
          color: isLight ? "rgba(15, 23, 42, 0.06)" : "rgba(255, 255, 255, 0.04)",
        },
        horzLines: {
          color: isLight ? "rgba(15, 23, 42, 0.06)" : "rgba(255, 255, 255, 0.04)",
        },
      },
      rightPriceScale: {
        borderColor: isLight
          ? "rgba(15, 23, 42, 0.1)"
          : "rgba(255, 255, 255, 0.08)",
        scaleMargins: { top: 0.12, bottom: 0.24 },
      },
      timeScale: {
        borderColor: isLight
          ? "rgba(15, 23, 42, 0.1)"
          : "rgba(255, 255, 255, 0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: "rgba(16, 185, 129, 0.45)", width: 1 },
        horzLine: { color: "rgba(16, 185, 129, 0.45)", width: 1 },
      },
      width: container.clientWidth,
      height: 310,
    });

    if (chartType === "candles") {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#10B981",
        downColor: "#EF4444",
        borderVisible: false,
        wickUpColor: "#34D399",
        wickDownColor: "#F87171",
        priceFormat: {
          type: "price",
          precision: 4,
          minMove: 0.0001,
        },
      });
      candleSeries.setData(
        normalizedPoints.map((p) => ({
          time: Math.floor(p.timestamp / 1000) as UTCTimestamp,
          open: p.open,
          high: p.high,
          low: p.low,
          close: p.close,
        }))
      );
    } else {
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: "#10B981",
        topColor: "rgba(16, 185, 129, 0.28)",
        bottomColor: "rgba(16, 185, 129, 0.0)",
        lineWidth: 2,
        priceFormat: {
          type: "price",
          precision: 4,
          minMove: 0.0001,
        },
      });
      areaSeries.setData(
        normalizedPoints.map((p) => ({
          time: Math.floor(p.timestamp / 1000) as UTCTimestamp,
          value: p.close,
        }))
      );
    }

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });
    volumeSeries.setData(
      normalizedPoints.map((p) => ({
        time: Math.floor(p.timestamp / 1000) as UTCTimestamp,
        value: p.volumeBase,
        color:
          p.close >= p.open
            ? "rgba(16, 185, 129, 0.28)"
            : "rgba(239, 68, 68, 0.28)",
      }))
    );

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [normalizedPoints, chartType, theme]);

  return (
    <section className="fintech-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#8E95A9]">
            {pair.label} price
          </p>
          <div className="mt-1 flex items-baseline gap-2.5">
            <p className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums sm:text-3xl">
              {displayPrice !== null ? displayPrice.toFixed(4) : "—"}{" "}
              <span className="text-sm font-medium text-[#8E95A9]">
                {pair.counter.code}
              </span>
            </p>
            {priceChangePct !== null && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-xs font-medium tabular-nums ${
                  priceChangePct >= 0
                    ? "bg-[#10B981]/15 text-[#34D399]"
                    : "bg-red-500/15 text-red-400"
                }`}
              >
                {priceChangePct >= 0 ? "+" : ""}
                {priceChangePct.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#0D0F16] p-1">
            {(["candles", "line"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setChartType(mode)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize transition ${
                  chartType === mode
                    ? "bg-white/[0.12] text-[#F8FAFC]"
                    : "text-[#8E95A9] hover:text-[#F8FAFC]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#0D0F16] p-1">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                  timeframe === tf
                    ? "bg-[#10B981] text-[#041B11]"
                    : "text-[#8E95A9] hover:text-[#F8FAFC]"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative min-h-[310px] w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0D0F16]">
        {isLoading && normalizedPoints.length === 0 ? (
          <div className="h-[310px] w-full animate-pulse bg-white/[0.03]" />
        ) : normalizedPoints.length === 0 ? (
          <div className="flex h-[310px] items-center justify-center px-4 text-center text-xs text-[#8E95A9]">
            No trade history yet for {pair.label}. Place a trade to populate the
            chart.
          </div>
        ) : (
          <div ref={containerRef} className="h-[310px] w-full" />
        )}
      </div>

      {lowPrice !== null && highPrice !== null && (
        <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[#8E95A9] tabular-nums">
          <span>
            Low {lowPrice.toFixed(4)} {pair.counter.code}
          </span>
          <span>
            High {highPrice.toFixed(4)} {pair.counter.code}
          </span>
        </div>
      )}
    </section>
  );
}
