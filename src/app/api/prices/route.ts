import { NextResponse } from "next/server";

/**
 * GET /api/prices
 * Returns live XLM/USD spot price (cached 60s) with safe fallback if upstream rate-limits.
 */
export async function GET() {
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=stellar&vs_currencies=usd&include_24hr_change=true",
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 60 },
      }
    );

    if (res.ok) {
      const data = (await res.json()) as {
        stellar?: { usd?: number; usd_24h_change?: number };
      };
      if (data.stellar?.usd && Number.isFinite(data.stellar.usd)) {
        return NextResponse.json(
          {
            xlmUsd: data.stellar.usd,
            xlmChange24h: data.stellar.usd_24h_change ?? null,
            source: "coingecko",
          },
          {
            headers: {
              "Cache-Control":
                "public, s-maxage=60, stale-while-revalidate=300",
            },
          }
        );
      }
    }
  } catch {
    // fallback below
  }

  return NextResponse.json(
    {
      xlmUsd: 0.25,
      xlmChange24h: null,
      source: "fallback",
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}
