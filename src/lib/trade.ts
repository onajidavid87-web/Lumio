import {
  Asset,
  BASE_FEE,
  Horizon,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { getNetworkPassphrase } from "@/lib/network";
import {
  DEFAULT_MARKET_PAIR,
  MarketAsset,
  MarketPair,
  marketAssetToSdk,
} from "@/lib/markets";
import { getHorizonServer } from "@/lib/stellar";

export interface OrderbookLevel {
  price: number;
  amountBase: number;
  totalCounter: number;
  depthPercent: number;
}

export interface OrderbookSnapshot {
  asks: OrderbookLevel[];
  bids: OrderbookLevel[];
  bestAsk: number | null;
  bestBid: number | null;
  midPrice: number | null;
  spreadCounter: number | null;
  spreadPercent: number | null;
}

export interface RecentTradeItem {
  id: string;
  timestamp: string;
  price: number;
  amountBase: number;
  totalCounter: number;
  side: "buy" | "sell";
}

export type ChartTimeframe = "5m" | "15m" | "1H" | "1D";

export interface PricePoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  price: number;
  volumeBase: number;
}

export interface UserOpenOffer {
  id: string;
  side: "buy" | "sell";
  price: number;
  amountBase: number;
  totalCounter: number;
  rawPrice: string;
  selling: { asset_type: string; asset_code?: string; asset_issuer?: string };
  buying: { asset_type: string; asset_code?: string; asset_issuer?: string };
}

function toAssetFromRecord(raw: {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
}): Asset {
  if (raw.asset_type === "native" || !raw.asset_code || !raw.asset_issuer) {
    return Asset.native();
  }
  return new Asset(raw.asset_code, raw.asset_issuer);
}

function matchesMarketAsset(
  raw: { asset_type?: string; asset_code?: string; asset_issuer?: string },
  target: MarketAsset
): boolean {
  if (target.isNative) return raw.asset_type === "native";
  return raw.asset_code === target.code && raw.asset_issuer === target.issuer;
}

function normalizeOrderbookRecord(
  book: Horizon.ServerApi.OrderbookRecord
): OrderbookSnapshot {
  const rawAsks = book.asks.slice(0, 8).map((a) => {
    const price = Number(a.price);
    const amountBase = Number(a.amount);
    return {
      price,
      amountBase,
      totalCounter: price * amountBase,
    };
  });

  const rawBids = book.bids.slice(0, 8).map((b) => {
    const price = Number(b.price);
    const totalCounter = Number(b.amount);
    const amountBase = price > 0 ? totalCounter / price : 0;
    return {
      price,
      amountBase,
      totalCounter,
    };
  });

  const maxAsk = Math.max(1, ...rawAsks.map((a) => a.amountBase));
  const maxBid = Math.max(1, ...rawBids.map((b) => b.amountBase));

  const asks: OrderbookLevel[] = rawAsks.map((a) => ({
    ...a,
    depthPercent: Math.min(100, (a.amountBase / maxAsk) * 100),
  }));

  const bids: OrderbookLevel[] = rawBids.map((b) => ({
    ...b,
    depthPercent: Math.min(100, (b.amountBase / maxBid) * 100),
  }));

  const bestAsk = asks[0]?.price ?? null;
  const bestBid = bids[0]?.price ?? null;
  const midPrice =
    bestAsk !== null && bestBid !== null
      ? (bestAsk + bestBid) / 2
      : bestAsk ?? bestBid;
  const spreadCounter =
    bestAsk !== null && bestBid !== null
      ? Math.max(0, bestAsk - bestBid)
      : null;
  const spreadPercent =
    spreadCounter !== null && midPrice && midPrice > 0
      ? (spreadCounter / midPrice) * 100
      : null;

  return {
    asks,
    bids,
    bestAsk,
    bestBid,
    midPrice,
    spreadCounter,
    spreadPercent,
  };
}

function normalizeTradeRecord(
  t: Horizon.ServerApi.TradeRecord
): RecentTradeItem {
  const price =
    t.price && t.price.d ? Number(t.price.n) / Number(t.price.d) : 0;
  const amountBase = Number(t.base_amount) || 0;
  const totalCounter = Number(t.counter_amount) || 0;
  return {
    id: t.id,
    timestamp: t.ledger_close_time,
    price,
    amountBase,
    totalCounter,
    side: t.base_is_seller ? "buy" : "sell",
  };
}

export async function fetchOrderbook(
  pair: MarketPair = DEFAULT_MARKET_PAIR
): Promise<OrderbookSnapshot> {
  const server = getHorizonServer();
  const base = marketAssetToSdk(pair.base);
  const counter = marketAssetToSdk(pair.counter);
  const book = await server.orderbook(base, counter).limit(10).call();
  return normalizeOrderbookRecord(book);
}

/**
 * Opens a live Horizon SSE stream for orderbook updates. Returns an unsubscribe callback.
 */
export function streamOrderbook(
  pair: MarketPair,
  onUpdate: (snapshot: OrderbookSnapshot) => void,
  onError?: () => void
): () => void {
  const server = getHorizonServer();
  const base = marketAssetToSdk(pair.base);
  const counter = marketAssetToSdk(pair.counter);
  return server
    .orderbook(base, counter)
    .limit(10)
    .stream({
      onmessage: (record) => {
        onUpdate(normalizeOrderbookRecord(record));
      },
      onerror: () => {
        onError?.();
      },
    });
}

export async function fetchRecentTrades(
  pair: MarketPair = DEFAULT_MARKET_PAIR
): Promise<RecentTradeItem[]> {
  const server = getHorizonServer();
  const base = marketAssetToSdk(pair.base);
  const counter = marketAssetToSdk(pair.counter);
  const page = await server
    .trades()
    .forAssetPair(base, counter)
    .order("desc")
    .limit(25)
    .call();

  return page.records.map(normalizeTradeRecord);
}

/**
 * Opens a live Horizon SSE stream for new trades on this pair. Returns an unsubscribe callback.
 */
export function streamRecentTrades(
  pair: MarketPair,
  onTrade: (trade: RecentTradeItem) => void,
  onError?: () => void
): () => void {
  const server = getHorizonServer();
  const base = marketAssetToSdk(pair.base);
  const counter = marketAssetToSdk(pair.counter);
  return server
    .trades()
    .forAssetPair(base, counter)
    .cursor("now")
    .stream({
      onmessage: (record) => {
        onTrade(normalizeTradeRecord(record));
      },
      onerror: () => {
        onError?.();
      },
    });
}

/**
 * Fetches the connected account's recent filled trades filtered to the given pair.
 */
export async function fetchUserRecentTrades(
  accountAddress: string,
  pair: MarketPair = DEFAULT_MARKET_PAIR
): Promise<RecentTradeItem[]> {
  const server = getHorizonServer();
  const page = await server
    .trades()
    .forAccount(accountAddress)
    .order("desc")
    .limit(40)
    .call();

  const result: RecentTradeItem[] = [];
  for (const t of page.records) {
    const baseRec = {
      asset_type: t.base_asset_type,
      asset_code: t.base_asset_code,
      asset_issuer: t.base_asset_issuer,
    };
    const counterRec = {
      asset_type: t.counter_asset_type,
      asset_code: t.counter_asset_code,
      asset_issuer: t.counter_asset_issuer,
    };

    const directMatch =
      matchesMarketAsset(baseRec, pair.base) &&
      matchesMarketAsset(counterRec, pair.counter);
    const inverseMatch =
      matchesMarketAsset(baseRec, pair.counter) &&
      matchesMarketAsset(counterRec, pair.base);

    if (directMatch) {
      const price =
        t.price && t.price.d ? Number(t.price.n) / Number(t.price.d) : 0;
      const isBaseAccount =
        "base_account" in t && t.base_account === accountAddress;
      // If user was base_account and base_is_seller, user sold base; else bought base
      const side: "buy" | "sell" = isBaseAccount
        ? t.base_is_seller
          ? "sell"
          : "buy"
        : t.base_is_seller
          ? "buy"
          : "sell";

      result.push({
        id: t.id,
        timestamp: t.ledger_close_time,
        price,
        amountBase: Number(t.base_amount) || 0,
        totalCounter: Number(t.counter_amount) || 0,
        side,
      });
    } else if (inverseMatch) {
      const rawPrice =
        t.price && t.price.d ? Number(t.price.n) / Number(t.price.d) : 0;
      const price = rawPrice > 0 ? 1 / rawPrice : 0;
      const isBaseAccount =
        "base_account" in t && t.base_account === accountAddress;
      // Here Horizon's base is our counter; if user sold counter, user bought our base
      const side: "buy" | "sell" = isBaseAccount
        ? t.base_is_seller
          ? "buy"
          : "sell"
        : t.base_is_seller
          ? "sell"
          : "buy";

      result.push({
        id: t.id,
        timestamp: t.ledger_close_time,
        price,
        amountBase: Number(t.counter_amount) || 0,
        totalCounter: Number(t.base_amount) || 0,
        side,
      });
    }
  }

  return result;
}

export async function fetchPriceHistory(
  pair: MarketPair,
  timeframe: ChartTimeframe,
  fallbackTrades: RecentTradeItem[] = []
): Promise<PricePoint[]> {
  const server = getHorizonServer();
  const base = marketAssetToSdk(pair.base);
  const counter = marketAssetToSdk(pair.counter);

  const now = Date.now();
  const config: Record<
    ChartTimeframe,
    { resolution: number; lookbackMs: number }
  > = {
    "5m": { resolution: 300_000, lookbackMs: 24 * 60 * 60 * 1000 },
    "15m": { resolution: 900_000, lookbackMs: 48 * 60 * 60 * 1000 },
    "1H": { resolution: 3_600_000, lookbackMs: 7 * 24 * 60 * 60 * 1000 },
    "1D": { resolution: 86_400_000, lookbackMs: 30 * 24 * 60 * 60 * 1000 },
  };
  const { resolution, lookbackMs } = config[timeframe];
  const startTime = now - lookbackMs;

  try {
    const page = await server
      .tradeAggregation(base, counter, startTime, now, resolution, 0)
      .order("asc")
      .limit(120)
      .call();

    const candles: PricePoint[] = page.records.map((r) => ({
      timestamp: Number(r.timestamp),
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      price: Number(r.close),
      volumeBase: Number(r.base_volume),
    }));

    if (candles.length >= 2) {
      return candles;
    }
  } catch {
    // Fall back to recent trades below
  }

  if (fallbackTrades.length > 0) {
    return [...fallbackTrades].reverse().map((t) => ({
      timestamp: new Date(t.timestamp).getTime(),
      open: t.price,
      high: t.price,
      low: t.price,
      close: t.price,
      price: t.price,
      volumeBase: t.amountBase,
    }));
  }

  return [];
}

export async function fetchUserOpenOffers(
  accountAddress: string,
  pair: MarketPair = DEFAULT_MARKET_PAIR
): Promise<UserOpenOffer[]> {
  const server = getHorizonServer();
  const page = await server
    .offers()
    .forAccount(accountAddress)
    .order("desc")
    .limit(50)
    .call();

  const result: UserOpenOffer[] = [];

  for (const offer of page.records) {
    const sellingBase = matchesMarketAsset(offer.selling, pair.base);
    const buyingBase = matchesMarketAsset(offer.buying, pair.base);
    const sellingCounter = matchesMarketAsset(offer.selling, pair.counter);
    const buyingCounter = matchesMarketAsset(offer.buying, pair.counter);

    if (sellingBase && buyingCounter) {
      const price = Number(offer.price);
      const amountBase = Number(offer.amount);
      result.push({
        id: String(offer.id),
        side: "sell",
        price,
        amountBase,
        totalCounter: price * amountBase,
        rawPrice: offer.price,
        selling: offer.selling,
        buying: offer.buying,
      });
    } else if (sellingCounter && buyingBase) {
      const rawPriceNum = Number(offer.price);
      const priceCounterPerBase = rawPriceNum > 0 ? 1 / rawPriceNum : 0;
      const totalCounter = Number(offer.amount);
      const amountBase = totalCounter * rawPriceNum;
      result.push({
        id: String(offer.id),
        side: "buy",
        price: priceCounterPerBase,
        amountBase,
        totalCounter,
        rawPrice: offer.price,
        selling: offer.selling,
        buying: offer.buying,
      });
    }
  }

  return result;
}

async function getSafeFee(): Promise<string> {
  const server = getHorizonServer();
  try {
    const feeStats = await server.feeStats();
    const p90 = Number(feeStats.fee_charged.p90);
    if (Number.isFinite(p90) && p90 > 0) {
      return String(Math.min(Math.max(p90, Number(BASE_FEE)), 100_000));
    }
  } catch {
    // fallback
  }
  return BASE_FEE;
}

export async function buildLimitOfferXdr(params: {
  accountAddress: string;
  pair: MarketPair;
  side: "buy" | "sell";
  price: string;
  amountBase: string;
}): Promise<string> {
  const numericPrice = Number(params.price);
  const numericAmount = Number(params.amountBase);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    throw new Error("Enter a valid price greater than 0.");
  }
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Enter a valid amount greater than 0.");
  }

  const server = getHorizonServer();
  const account = await server.loadAccount(params.accountAddress);
  const fee = await getSafeFee();
  const base = marketAssetToSdk(params.pair.base);
  const counter = marketAssetToSdk(params.pair.counter);

  const op =
    params.side === "buy"
      ? Operation.manageBuyOffer({
          selling: counter,
          buying: base,
          buyAmount: numericAmount.toFixed(7),
          price: numericPrice.toFixed(7),
          offerId: 0,
        })
      : Operation.manageSellOffer({
          selling: base,
          buying: counter,
          amount: numericAmount.toFixed(7),
          price: numericPrice.toFixed(7),
          offerId: 0,
        });

  const tx = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  })
    .addOperation(op)
    .setTimeout(60)
    .build();

  return tx.toXDR();
}

export async function buildCancelOfferXdr(params: {
  accountAddress: string;
  offer: UserOpenOffer;
}): Promise<string> {
  const server = getHorizonServer();
  const account = await server.loadAccount(params.accountAddress);
  const fee = await getSafeFee();

  const tx = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  })
    .addOperation(
      Operation.manageSellOffer({
        selling: toAssetFromRecord(params.offer.selling),
        buying: toAssetFromRecord(params.offer.buying),
        amount: "0",
        price: params.offer.rawPrice,
        offerId: params.offer.id,
      })
    )
    .setTimeout(60)
    .build();

  return tx.toXDR();
}

export function extractTradeErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const maybeHorizon = err as {
      response?: {
        data?: {
          detail?: string;
          extras?: {
            result_codes?: { transaction?: string; operations?: string[] };
          };
        };
      };
      message?: string;
    };

    const opCodes =
      maybeHorizon.response?.data?.extras?.result_codes?.operations ?? [];
    if (opCodes.includes("op_low_reserve")) {
      return "Not enough XLM reserve. Each open offer locks 0.5 XLM until filled or cancelled.";
    }
    if (opCodes.includes("op_underfunded")) {
      return "Not enough balance to place this offer.";
    }
    if (
      opCodes.includes("op_sell_no_trust") ||
      opCodes.includes("op_buy_no_trust")
    ) {
      return "Add the asset to your wallet before placing this offer.";
    }
    if (opCodes.includes("op_cross_self")) {
      return "This offer would cross one of your own open offers. Cancel or adjust your price.";
    }
    if (opCodes.includes("op_not_found")) {
      return "This offer was already filled or cancelled.";
    }

    const msg = maybeHorizon.message ?? maybeHorizon.response?.data?.detail;
    if (msg) {
      const lower = msg.toLowerCase();
      if (
        lower.includes("reject") ||
        lower.includes("declin") ||
        lower.includes("cancel") ||
        lower.includes("denied")
      ) {
        return "Signature rejected in your wallet.";
      }
      return msg;
    }
  }

  return "Could not complete offer action. Please try again.";
}
