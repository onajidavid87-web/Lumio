import {
  Asset,
  BASE_FEE,
  Horizon,
  LiquidityPoolAsset,
  LiquidityPoolFeeV18,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  StellarNetworkId,
  getActiveNetwork,
  getNetworkPassphrase,
} from "@/lib/network";
import {
  LUM_MARKET_ASSET,
  MAINNET_AQUA_MARKET_ASSET,
  MAINNET_USDC_MARKET_ASSET,
  MAINNET_YXLM_MARKET_ASSET,
  MarketAsset,
  USDC_MARKET_ASSET,
  XLM_MARKET_ASSET,
  marketAssetToSdk,
} from "@/lib/markets";
import { AccountSnapshot, getHorizonServer } from "@/lib/stellar";
import testnetToken from "@/lib/testnet-token.json";

export interface PoolOverview {
  id: string;
  label: string;
  feeBps: number;
  assetA: MarketAsset;
  assetB: MarketAsset;
  reserveA: number;
  reserveB: number;
  totalShares: number;
  totalTrustlines: number;
}

export interface UserPoolPosition {
  shares: number;
  sharePercent: number;
  underlyingA: number;
  underlyingB: number;
}

const MAINNET_POOL_IDS = [
  "a468d41d8e9b8f3c7209651608b74b7db7ac9952dcae0cdf24871d1d9c7b0088", // XLM / USDC
  "59fa1dc57433dcfbd2db7319d26cb3da1f28f2d8095a3ec36ad4ef9cadb0013e", // XLM / AQUA
];

function parseReserveAsset(assetStr: string): MarketAsset {
  if (assetStr === "native") return XLM_MARKET_ASSET;
  const [code, issuer] = assetStr.split(":");
  if (code === LUM_MARKET_ASSET.code && issuer === LUM_MARKET_ASSET.issuer) {
    return LUM_MARKET_ASSET;
  }
  if (code === USDC_MARKET_ASSET.code && issuer === USDC_MARKET_ASSET.issuer) {
    return USDC_MARKET_ASSET;
  }
  if (
    code === MAINNET_USDC_MARKET_ASSET.code &&
    issuer === MAINNET_USDC_MARKET_ASSET.issuer
  ) {
    return MAINNET_USDC_MARKET_ASSET;
  }
  if (
    code === MAINNET_AQUA_MARKET_ASSET.code &&
    issuer === MAINNET_AQUA_MARKET_ASSET.issuer
  ) {
    return MAINNET_AQUA_MARKET_ASSET;
  }
  if (
    code === MAINNET_YXLM_MARKET_ASSET.code &&
    issuer === MAINNET_YXLM_MARKET_ASSET.issuer
  ) {
    return MAINNET_YXLM_MARKET_ASSET;
  }
  return {
    code: code || "ASSET",
    name: code || "Stellar asset",
    issuer,
    isNative: false,
  };
}

function normalizePoolRecord(
  record: Horizon.ServerApi.LiquidityPoolRecord
): PoolOverview | null {
  if (!record.reserves || record.reserves.length < 2) return null;
  const assetA = parseReserveAsset(record.reserves[0].asset);
  const assetB = parseReserveAsset(record.reserves[1].asset);
  return {
    id: record.id,
    label: `${assetA.code} / ${assetB.code}`,
    feeBps: record.fee_bp,
    assetA,
    assetB,
    reserveA: Number(record.reserves[0].amount) || 0,
    reserveB: Number(record.reserves[1].amount) || 0,
    totalShares: Number(record.total_shares) || 0,
    totalTrustlines: Number(record.total_trustlines) || 0,
  };
}

/**
 * Fetches curated Stellar AMM pools for the active network
 * (Mainnet: XLM/USDC + XLM/AQUA; Testnet: XLM/LUM + XLM/USDC).
 */
export async function fetchTestnetPools(
  network: StellarNetworkId = getActiveNetwork()
): Promise<PoolOverview[]> {
  const server = getHorizonServer();
  const results: PoolOverview[] = [];

  if (network === "mainnet") {
    const settled = await Promise.allSettled(
      MAINNET_POOL_IDS.map((id) =>
        server.liquidityPools().liquidityPoolId(id).call()
      )
    );
    for (const res of settled) {
      if (res.status === "fulfilled") {
        const parsed = normalizePoolRecord(res.value);
        if (parsed && !results.some((p) => p.id === parsed.id)) {
          results.push(parsed);
        }
      }
    }
    return results;
  }

  const [lumPoolRes, usdcPoolsRes] = await Promise.allSettled([
    server.liquidityPools().liquidityPoolId(testnetToken.poolId).call(),
    server
      .liquidityPools()
      .forAssets(Asset.native(), marketAssetToSdk(USDC_MARKET_ASSET))
      .limit(1)
      .call(),
  ]);

  if (lumPoolRes.status === "fulfilled") {
    const parsed = normalizePoolRecord(lumPoolRes.value);
    if (parsed) results.push(parsed);
  }

  if (
    usdcPoolsRes.status === "fulfilled" &&
    usdcPoolsRes.value.records.length > 0
  ) {
    const parsed = normalizePoolRecord(usdcPoolsRes.value.records[0]);
    if (parsed && !results.some((p) => p.id === parsed.id)) {
      results.push(parsed);
    }
  }

  return results;
}

export function getUserPoolPosition(
  snapshot: AccountSnapshot | null,
  pool: PoolOverview
): UserPoolPosition | null {
  if (!snapshot || !snapshot.isFunded) return null;
  const match = snapshot.balances.find(
    (b) =>
      b.assetType === "liquidity_pool_shares" && b.liquidityPoolId === pool.id
  );
  if (!match) return null;

  const shares = Number(match.balance) || 0;
  if (shares <= 0 || pool.totalShares <= 0) {
    return { shares: 0, sharePercent: 0, underlyingA: 0, underlyingB: 0 };
  }

  const ratio = shares / pool.totalShares;
  return {
    shares,
    sharePercent: ratio * 100,
    underlyingA: pool.reserveA * ratio,
    underlyingB: pool.reserveB * ratio,
  };
}

export function hasPoolTrustline(
  snapshot: AccountSnapshot | null,
  poolId: string
): boolean {
  if (!snapshot || !snapshot.isFunded) return false;
  return snapshot.balances.some(
    (b) => b.assetType === "liquidity_pool_shares" && b.liquidityPoolId === poolId
  );
}

async function getPoolFee(): Promise<string> {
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

export async function buildDepositLiquidityXdr(params: {
  accountAddress: string;
  pool: PoolOverview;
  amountA: string;
  amountB: string;
  hasExistingPoolTrustline: boolean;
}): Promise<string> {
  const numA = Number(params.amountA);
  const numB = Number(params.amountB);
  if (!Number.isFinite(numA) || numA <= 0 || !Number.isFinite(numB) || numB <= 0) {
    throw new Error("Enter valid amounts for both assets.");
  }

  const server = getHorizonServer();
  const [account, fee] = await Promise.all([
    server.loadAccount(params.accountAddress),
    getPoolFee(),
  ]);

  const sdkA = marketAssetToSdk(params.pool.assetA);
  const sdkB = marketAssetToSdk(params.pool.assetB);
  const lpAsset = new LiquidityPoolAsset(sdkA, sdkB, LiquidityPoolFeeV18);

  // Price bounds around current pool ratio (±5% tolerance)
  const spotRatio =
    params.pool.reserveA > 0 && params.pool.reserveB > 0
      ? params.pool.reserveA / params.pool.reserveB
      : numA / numB;
  const minPrice = Math.max(0.000001, spotRatio * 0.95).toFixed(7);
  const maxPrice = (spotRatio * 1.05).toFixed(7);

  const builder = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  });

  if (!params.hasExistingPoolTrustline) {
    builder.addOperation(
      Operation.changeTrust({
        asset: lpAsset,
      })
    );
  }

  builder.addOperation(
    Operation.liquidityPoolDeposit({
      liquidityPoolId: params.pool.id,
      maxAmountA: numA.toFixed(7),
      maxAmountB: numB.toFixed(7),
      minPrice,
      maxPrice,
    })
  );

  return builder.setTimeout(60).build().toXDR();
}

export async function buildWithdrawLiquidityXdr(params: {
  accountAddress: string;
  pool: PoolOverview;
  shareAmount: string;
}): Promise<string> {
  const numShares = Number(params.shareAmount);
  if (!Number.isFinite(numShares) || numShares <= 0) {
    throw new Error("Enter a valid pool share amount to withdraw.");
  }

  const server = getHorizonServer();
  const [account, fee] = await Promise.all([
    server.loadAccount(params.accountAddress),
    getPoolFee(),
  ]);

  const ratio =
    params.pool.totalShares > 0 ? numShares / params.pool.totalShares : 0;
  const minAmountA = Math.max(0, params.pool.reserveA * ratio * 0.99).toFixed(7);
  const minAmountB = Math.max(0, params.pool.reserveB * ratio * 0.99).toFixed(7);

  const tx = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  })
    .addOperation(
      Operation.liquidityPoolWithdraw({
        liquidityPoolId: params.pool.id,
        amount: numShares.toFixed(7),
        minAmountA,
        minAmountB,
      })
    )
    .setTimeout(60)
    .build();

  return tx.toXDR();
}

export function extractPoolErrorMessage(err: unknown): string {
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
      return "Not enough XLM reserve. Joining a liquidity pool requires +1.0 XLM base reserve.";
    }
    if (opCodes.includes("op_underfunded")) {
      return "Not enough balance in one of the pool assets.";
    }
    if (opCodes.includes("op_bad_price")) {
      return "Pool price shifted during confirmation. Please try again.";
    }
    if (opCodes.includes("op_no_trust")) {
      return "Add both pool assets to your wallet before depositing.";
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
  return "Liquidity pool transaction failed. Please try again.";
}
