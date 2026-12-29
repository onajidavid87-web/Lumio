"use client";

import { useState } from "react";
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

const TIMEFRAMES: ChartTimeframe[] = ["5m", "15m", "1H"];

export function PriceChart({
  pair,
  points,
  timeframe,
  onTimeframeChange,
  midPrice,
  isLoading,
}: PriceChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const latestPrice =
    points.length > 0 ? points[points.length - 1].price : midPrice;
  const firstPrice = points.length > 0 ? points[0].price : latestPrice;
  const priceChangePct =
    firstPrice && latestPrice && firstPrice > 0
      ? ((latestPrice - firstPrice) / firstPrice) * 100
      : null;

  const activePoint =
    hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;
  const displayPrice = activePoint ? activePoint.price : latestPrice;

  const width = 640;
  const height = 210;
  const padX = 12;
  const padY = 18;

  const prices = points.map((p) => p.price);
  const minP = prices.length ? Math.min(...prices) : 0;
  const maxP = prices.length ? Math.max(...prices) : 1;
  const range = maxP - minP || Math.max(0.01, maxP * 0.05);

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((p.price - minP) / range) * (height - padY * 2);
    return { x, y, point: p };
  });

  const linePath =
    coords.length >= 2
      ? coords
          .map(
            (c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`
          )
          .join(" ")
      : "";

  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`
      : "";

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
            {priceChangePct !== null && !activePoint && (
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
          {activePoint && (
            <p className="mt-0.5 text-[11px] text-[#8E95A9]">
              {new Date(activePoint.timestamp).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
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

      <div className="relative h-52 w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0D0F16]">
        {isLoading && points.length === 0 ? (
          <div className="h-full w-full animate-pulse bg-white/[0.03]" />
        ) : coords.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-[#8E95A9]">
            No trade history yet for {pair.label}. Place a trade to populate the
            chart.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="h-full w-full"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="lumioChartFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {[0.25, 0.5, 0.75].map((ratio) => (
              <line
                key={ratio}
                x1={0}
                x2={width}
                y1={height * ratio}
                y2={height * ratio}
                stroke="rgba(255,255,255,0.05)"
                strokeWidth="1"
              />
            ))}

            {areaPath && <path d={areaPath} fill="url(#lumioChartFill)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#10B981"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {coords.map((c, idx) => (
              <g key={`${c.point.timestamp}-${idx}`}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={hoveredIdx === idx || coords.length === 1 ? 4.5 : 2.5}
                  fill="#10B981"
                  opacity={hoveredIdx === idx || coords.length <= 6 ? 1 : 0}
                />
                <rect
                  x={Math.max(0, c.x - width / Math.max(coords.length * 2, 2))}
                  y={0}
                  width={width / Math.max(coords.length, 1)}
                  height={height}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              </g>
            ))}
          </svg>
        )}
      </div>

      {points.length > 0 && (
        <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[#8E95A9] tabular-nums">
          <span>
            Low {minP.toFixed(4)} {pair.counter.code}
          </span>
          <span>
            High {maxP.toFixed(4)} {pair.counter.code}
          </span>
        </div>
      )}
    </section>
  );
}
