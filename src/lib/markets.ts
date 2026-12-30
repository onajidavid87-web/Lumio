import { Asset, StrKey } from "@stellar/stellar-sdk";
import {
  MAINNET_USDC_ISSUER,
  StellarNetworkId,
  getActiveNetwork,
} from "@/lib/network";
import { getHorizonServer } from "@/lib/stellar";
import testnetToken from "@/lib/testnet-token.json";

export interface MarketAsset {
  code: string;
  name: string;
  issuer?: string;
  isNative: boolean;
  curatedStatus?: "verified" | "testnet";
}

export interface MarketPair {
  slug: string;
  label: string;
  base: MarketAsset;
  counter: MarketAsset;
}

export interface MarketTicker {
  slug: string;
  lastPrice: number | null;
  change24hPercent: number | null;
  volume24hBase: number;
  spreadPercent: number | null;
  bestBid: number | null;
  bestAsk: number | null;
}

export interface AssetVerificationInfo {
  code: string;
  issuer?: string;
  isNative: boolean;
  status: "native" | "verified" | "testnet" | "unverified";
  homeDomain?: string;
  name?: string;
  orgName?: string;
  description?: string;
  image?: string;
  flags: {
    authRequired: boolean;
    authRevocable: boolean;
    authImmutable: boolean;
    authClawbackEnabled: boolean;
  };
  warnings: string[];
}

export const XLM_MARKET_ASSET: MarketAsset = {
  code: "XLM",
  name: "Stellar Lumens",
  isNative: true,
  curatedStatus: "verified",
};

export const LUM_MARKET_ASSET: MarketAsset = {
  code: testnetToken.code,
  name: testnetToken.name,
  issuer: testnetToken.issuer,
  isNative: false,
  curatedStatus: "testnet",
};

export const USDC_MARKET_ASSET: MarketAsset = {
  code: "USDC",
  name: "USD Coin",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  isNative: false,
  curatedStatus: "verified",
};

export const MAINNET_USDC_MARKET_ASSET: MarketAsset = {
  code: "USDC",
  name: "USD Coin",
  issuer: MAINNET_USDC_ISSUER,
  isNative: false,
  curatedStatus: "verified",
};

export const MAINNET_AQUA_MARKET_ASSET: MarketAsset = {
  code: "AQUA",
  name: "Aquarius",
  issuer: "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
  isNative: false,
  curatedStatus: "verified",
};

export const MAINNET_YXLM_MARKET_ASSET: MarketAsset = {
  code: "yXLM",
  name: "Ultra Stellar yXLM",
  issuer: "GARDNV3Q7YGT4AKSDF25LT32YSCCW4EV22Y2TV3I2PU2MMXJTEDL5T55",
  isNative: false,
  curatedStatus: "verified",
};

export const MAINNET_EURC_MARKET_ASSET: MarketAsset = {
  code: "EURC",
  name: "Euro Coin",
  issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
  isNative: false,
  curatedStatus: "verified",
};

export const DEFAULT_MARKET_PAIRS: MarketPair[] = [
  {
    slug: `${LUM_MARKET_ASSET.code}-XLM`,
    label: `${LUM_MARKET_ASSET.code} / XLM`,
    base: LUM_MARKET_ASSET,
    counter: XLM_MARKET_ASSET,
  },
  {
    slug: "USDC-XLM",
    label: "USDC / XLM",
    base: USDC_MARKET_ASSET,
    counter: XLM_MARKET_ASSET,
  },
  {
    slug: `${LUM_MARKET_ASSET.code}-USDC`,
    label: `${LUM_MARKET_ASSET.code} / USDC`,
    base: LUM_MARKET_ASSET,
    counter: USDC_MARKET_ASSET,
  },
];

export const MAINNET_MARKET_PAIRS: MarketPair[] = [
  {
    slug: "USDC-XLM",
    label: "USDC / XLM",
    base: MAINNET_USDC_MARKET_ASSET,
    counter: XLM_MARKET_ASSET,
  },
  {
    slug: "AQUA-XLM",
    label: "AQUA / XLM",
    base: MAINNET_AQUA_MARKET_ASSET,
    counter: XLM_MARKET_ASSET,
  },
  {
    slug: "yXLM-XLM",
    label: "yXLM / XLM",
    base: MAINNET_YXLM_MARKET_ASSET,
    counter: XLM_MARKET_ASSET,
  },
  {
    slug: "EURC-USDC",
    label: "EURC / USDC",
    base: MAINNET_EURC_MARKET_ASSET,
    counter: MAINNET_USDC_MARKET_ASSET,
  },
];

export function getMarketPairs(
  network: StellarNetworkId = getActiveNetwork()
): MarketPair[] {
  return network === "mainnet" ? MAINNET_MARKET_PAIRS : DEFAULT_MARKET_PAIRS;
}

export const DEFAULT_MARKET_PAIR = DEFAULT_MARKET_PAIRS[0];

export function marketAssetToSdk(asset: MarketAsset): Asset {
  if (asset.isNative || !asset.issuer) {
    return Asset.native();
  }
  return new Asset(asset.code, asset.issuer);
}

export function buildCustomPairSlug(
  assetCode: string,
  issuer: string,
  counterCode: "XLM" | "USDC" = "XLM"
): string {
  return `${assetCode.trim()}:${issuer.trim()}-${counterCode}`;
}

/**
 * Resolves a dynamic `/trade/[pair]` slug to a MarketPair.
 * Supports curated slugs (`LUM-XLM`, `USDC-XLM`, `LUM-USDC`) and custom slugs
 * (`CODE:ISSUER-XLM` or `CODE:ISSUER-USDC`).
 */
export function parseMarketSlug(
  rawSlug: string,
  network: StellarNetworkId = getActiveNetwork()
): MarketPair | null {
  const decoded = decodeURIComponent(rawSlug).trim();
  const pairs = getMarketPairs(network);
  const curated = pairs.find(
    (p) => p.slug.toLowerCase() === decoded.toLowerCase()
  );
  if (curated) return curated;

  // Custom format: CODE:ISSUER-XLM or CODE:ISSUER-USDC
  const match = decoded.match(/^([a-zA-Z0-9]{1,12}):(G[A-Z2-7]{55})-(XLM|USDC)$/i);
  if (!match) return null;

  const code = match[1];
  const issuer = match[2].toUpperCase();
  const counterKey = match[3].toUpperCase();

  if (!StrKey.isValidEd25519PublicKey(issuer)) return null;

  const counter =
    counterKey === "USDC"
      ? network === "mainnet"
        ? MAINNET_USDC_MARKET_ASSET
        : USDC_MARKET_ASSET
      : XLM_MARKET_ASSET;

  return {
    slug: `${code}:${issuer}-${counter.code}`,
    label: `${code} / ${counter.code}`,
    base: {
      code,
      name: `${code} (Custom)`,
      issuer,
      isNative: false,
    },
    counter,
  };
}

/**
 * Fetches live orderbook mid/spread + 24h trade volume and change for a market pair.
 */
export async function fetchMarketTicker(pair: MarketPair): Promise<MarketTicker> {
  const server = getHorizonServer();
  const base = marketAssetToSdk(pair.base);
  const counter = marketAssetToSdk(pair.counter);

  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;

  const [bookRes, aggRes, latestTradeRes] = await Promise.allSettled([
    server.orderbook(base, counter).limit(1).call(),
    server
      .tradeAggregation(base, counter, dayAgo, now, 3_600_000, 0)
      .order("asc")
      .limit(24)
      .call(),
    server.trades().forAssetPair(base, counter).order("desc").limit(1).call(),
  ]);

  let bestAsk: number | null = null;
  let bestBid: number | null = null;
  let spreadPercent: number | null = null;

  if (bookRes.status === "fulfilled") {
    const ask = bookRes.value.asks[0];
    const bid = bookRes.value.bids[0];
    bestAsk = ask ? Number(ask.price) : null;
    bestBid = bid ? Number(bid.price) : null;
    if (bestAsk !== null && bestBid !== null && bestAsk + bestBid > 0) {
      const mid = (bestAsk + bestBid) / 2;
      spreadPercent = Math.max(0, ((bestAsk - bestBid) / mid) * 100);
    }
  }

  let volume24hBase = 0;
  let change24hPercent: number | null = null;
  let aggClose: number | null = null;

  if (aggRes.status === "fulfilled" && aggRes.value.records.length > 0) {
    const records = aggRes.value.records;
    volume24hBase = records.reduce(
      (sum, r) => sum + (Number(r.base_volume) || 0),
      0
    );
    const open = Number(records[0].open);
    const close = Number(records[records.length - 1].close);
    aggClose = Number.isFinite(close) && close > 0 ? close : null;
    if (Number.isFinite(open) && open > 0 && Number.isFinite(close)) {
      change24hPercent = ((close - open) / open) * 100;
    }
  }

  let latestTradePrice: number | null = null;
  if (
    latestTradeRes.status === "fulfilled" &&
    latestTradeRes.value.records.length > 0
  ) {
    const t = latestTradeRes.value.records[0];
    if (t.price && t.price.d) {
      const p = Number(t.price.n) / Number(t.price.d);
      if (Number.isFinite(p) && p > 0) latestTradePrice = p;
    }
  }

  const midPrice =
    bestAsk !== null && bestBid !== null
      ? (bestAsk + bestBid) / 2
      : bestAsk ?? bestBid;

  return {
    slug: pair.slug,
    lastPrice: latestTradePrice ?? aggClose ?? midPrice,
    change24hPercent,
    volume24hBase,
    spreadPercent,
    bestBid,
    bestAsk,
  };
}

export async function fetchAssetVerification(
  asset: MarketAsset
): Promise<AssetVerificationInfo> {
  if (asset.isNative || !asset.issuer) {
    return {
      code: "XLM",
      isNative: true,
      status: "native",
      name: "Stellar Lumens",
      orgName: "Stellar Network",
      flags: {
        authRequired: false,
        authRevocable: false,
        authImmutable: true,
        authClawbackEnabled: false,
      },
      warnings: [],
    };
  }

  const res = await fetch(
    `/api/asset-info?code=${encodeURIComponent(asset.code)}&issuer=${encodeURIComponent(asset.issuer)}&network=${getActiveNetwork()}`
  );
  if (!res.ok) {
    return {
      code: asset.code,
      issuer: asset.issuer,
      isNative: false,
      status: asset.curatedStatus ?? "unverified",
      name: asset.name,
      flags: {
        authRequired: false,
        authRevocable: false,
        authImmutable: false,
        authClawbackEnabled: false,
      },
      warnings: ["Could not fetch issuer metadata right now."],
    };
  }
  return (await res.json()) as AssetVerificationInfo;
}
