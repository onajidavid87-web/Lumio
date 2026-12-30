import {
  Asset,
  BASE_FEE,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  MAINNET_USDC_ISSUER,
  StellarNetworkId,
  getActiveNetwork,
  getNetworkPassphrase,
} from "@/lib/network";
import {
  AccountSnapshot,
  calculateXlmReserves,
  getHorizonServer,
} from "@/lib/stellar";
import testnetToken from "@/lib/testnet-token.json";

export interface SwapAssetOption {
  id: string;
  code: string;
  name: string;
  issuer?: string;
  isNative: boolean;
}

export interface SwapPathHop {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
}

export type SwapDirectionMode = "strict-send" | "strict-receive";

export interface SwapRouteQuote {
  mode: SwapDirectionMode;
  sourceAmount: string;
  destinationAmount: string;
  rate: number;
  priceImpactPercent: number | null;
  path: SwapPathHop[];
  hopLabels: string[];
}

export const NATIVE_XLM_OPTION: SwapAssetOption = {
  id: "native",
  code: "XLM",
  name: "Stellar Lumens",
  isNative: true,
};

export const LUM_TESTNET_OPTION: SwapAssetOption = {
  id: `${testnetToken.code}:${testnetToken.issuer}`,
  code: testnetToken.code,
  name: testnetToken.name,
  issuer: testnetToken.issuer,
  isNative: false,
};

export const USDC_TESTNET_OPTION: SwapAssetOption = {
  id: "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  code: "USDC",
  name: "USD Coin",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  isNative: false,
};

export const USDC_MAINNET_OPTION: SwapAssetOption = {
  id: `USDC:${MAINNET_USDC_ISSUER}`,
  code: "USDC",
  name: "USD Coin",
  issuer: MAINNET_USDC_ISSUER,
  isNative: false,
};

export const AQUA_MAINNET_OPTION: SwapAssetOption = {
  id: "AQUA:GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
  code: "AQUA",
  name: "Aquarius",
  issuer: "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
  isNative: false,
};

export const YXLM_MAINNET_OPTION: SwapAssetOption = {
  id: "yXLM:GARDNV3Q7YGT4AKSDF25LT32YSCCW4EV22Y2TV3I2PU2MMXJTEDL5T55",
  code: "yXLM",
  name: "Ultra Stellar yXLM",
  issuer: "GARDNV3Q7YGT4AKSDF25LT32YSCCW4EV22Y2TV3I2PU2MMXJTEDL5T55",
  isNative: false,
};

export const EURC_MAINNET_OPTION: SwapAssetOption = {
  id: "EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
  code: "EURC",
  name: "Euro Coin",
  issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
  isNative: false,
};

export const DEFAULT_SWAP_ASSETS: SwapAssetOption[] = [
  NATIVE_XLM_OPTION,
  LUM_TESTNET_OPTION,
  USDC_TESTNET_OPTION,
];

export const MAINNET_SWAP_ASSETS: SwapAssetOption[] = [
  NATIVE_XLM_OPTION,
  USDC_MAINNET_OPTION,
  AQUA_MAINNET_OPTION,
  YXLM_MAINNET_OPTION,
  EURC_MAINNET_OPTION,
];

export function getDefaultSwapAssets(
  network: StellarNetworkId = getActiveNetwork()
): SwapAssetOption[] {
  return network === "mainnet" ? MAINNET_SWAP_ASSETS : DEFAULT_SWAP_ASSETS;
}

export function buildSwapAssetOptions(
  snapshot: AccountSnapshot | null,
  network: StellarNetworkId = getActiveNetwork()
): SwapAssetOption[] {
  const byId = new Map<string, SwapAssetOption>();
  for (const asset of getDefaultSwapAssets(network)) {
    byId.set(asset.id, asset);
  }

  if (snapshot?.balances) {
    for (const line of snapshot.balances) {
      if (
        line.assetType === "native" ||
        line.assetType === "liquidity_pool_shares"
      ) {
        continue;
      }
      if (!line.assetIssuer) continue;
      const id = `${line.assetCode}:${line.assetIssuer}`;
      if (!byId.has(id)) {
        byId.set(id, {
          id,
          code: line.assetCode,
          name: "Stellar asset",
          issuer: line.assetIssuer,
          isNative: false,
        });
      }
    }
  }

  return Array.from(byId.values());
}

export function toSdkAsset(option: SwapAssetOption): Asset {
  if (option.isNative || !option.issuer) {
    return Asset.native();
  }
  return new Asset(option.code, option.issuer);
}

export function toSdkHopAsset(hop: SwapPathHop): Asset {
  if (hop.asset_type === "native" || !hop.asset_code || !hop.asset_issuer) {
    return Asset.native();
  }
  return new Asset(hop.asset_code, hop.asset_issuer);
}

export function getAvailableBalanceForAsset(
  snapshot: AccountSnapshot | null,
  option: SwapAssetOption
): number | null {
  if (!snapshot || !snapshot.isFunded) return null;
  if (option.isNative) {
    return calculateXlmReserves(snapshot).availableXlm;
  }
  const match = snapshot.balances.find(
    (b) =>
      b.assetType !== "native" &&
      b.assetCode === option.code &&
      b.assetIssuer === option.issuer
  );
  if (!match) return null;
  const balance = Number(match.balance) || 0;
  const selling = Number(match.sellingLiabilities) || 0;
  return Math.max(0, balance - selling);
}

export function hasTrustlineForAsset(
  snapshot: AccountSnapshot | null,
  option: SwapAssetOption
): boolean {
  if (option.isNative) return true;
  if (!snapshot || !snapshot.isFunded) return false;
  return snapshot.balances.some(
    (b) =>
      b.assetType !== "native" &&
      b.assetCode === option.code &&
      b.assetIssuer === option.issuer
  );
}

export function computeMinimumReceived(
  destinationAmount: string,
  slippagePercent: number
): string {
  const numericDest = Number(destinationAmount);
  if (!Number.isFinite(numericDest) || numericDest <= 0) return "0.0000001";
  const clampedSlippage = Math.min(Math.max(slippagePercent, 0), 50);
  const minVal = numericDest * (1 - clampedSlippage / 100);
  return Math.max(0.0000001, minVal).toFixed(7);
}

export function computeMaximumSent(
  sourceAmount: string,
  slippagePercent: number
): string {
  const numericSrc = Number(sourceAmount);
  if (!Number.isFinite(numericSrc) || numericSrc <= 0) return "0.0000001";
  const clampedSlippage = Math.min(Math.max(slippagePercent, 0), 50);
  const maxVal = numericSrc * (1 + clampedSlippage / 100);
  return maxVal.toFixed(7);
}

async function fetchSpotRateProbe(
  sourceAsset: SwapAssetOption,
  destAsset: SwapAssetOption
): Promise<number | null> {
  try {
    const server = getHorizonServer();
    const probeAmount = "0.1000000";
    const page = await server
      .strictSendPaths(toSdkAsset(sourceAsset), probeAmount, [
        toSdkAsset(destAsset),
      ])
      .call();
    if (!page.records?.length) return null;
    const best = page.records.reduce((acc, cur) =>
      Number(cur.destination_amount) > Number(acc.destination_amount) ? cur : acc
    );
    const dest = Number(best.destination_amount);
    return Number.isFinite(dest) && dest > 0 ? dest / 0.1 : null;
  } catch {
    return null;
  }
}

/**
 * Queries Stellar Testnet Horizon strict-send path finding and computes price impact.
 */
export async function findStrictSendRoute(params: {
  sourceAsset: SwapAssetOption;
  sourceAmount: string;
  destAsset: SwapAssetOption;
}): Promise<SwapRouteQuote | null> {
  const numericAmount = Number(params.sourceAmount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return null;
  }
  if (params.sourceAsset.id === params.destAsset.id) {
    return null;
  }

  const formattedAmount = numericAmount.toFixed(7);
  const server = getHorizonServer();
  const [page, spotRate] = await Promise.all([
    server
      .strictSendPaths(toSdkAsset(params.sourceAsset), formattedAmount, [
        toSdkAsset(params.destAsset),
      ])
      .call(),
    numericAmount > 0.2
      ? fetchSpotRateProbe(params.sourceAsset, params.destAsset)
      : Promise.resolve(null),
  ]);

  if (!page.records || page.records.length === 0) {
    return null;
  }

  const best = page.records.reduce((acc, cur) =>
    Number(cur.destination_amount) > Number(acc.destination_amount) ? cur : acc
  );

  const destNum = Number(best.destination_amount);
  if (!Number.isFinite(destNum) || destNum <= 0) {
    return null;
  }

  const executionRate = destNum / numericAmount;
  const priceImpactPercent =
    spotRate && spotRate > 0
      ? Math.max(0, ((spotRate - executionRate) / spotRate) * 100)
      : null;

  const path: SwapPathHop[] = (best.path ?? []).map((hop) => ({
    asset_type: hop.asset_type,
    asset_code: hop.asset_code,
    asset_issuer: hop.asset_issuer,
  }));

  const hopLabels = [
    params.sourceAsset.code,
    ...path.map((h) =>
      h.asset_type === "native" ? "XLM" : h.asset_code ?? "?"
    ),
    params.destAsset.code,
  ];

  return {
    mode: "strict-send",
    sourceAmount: best.source_amount,
    destinationAmount: best.destination_amount,
    rate: executionRate,
    priceImpactPercent,
    path,
    hopLabels,
  };
}

/**
 * Queries Stellar Testnet Horizon strict-receive path finding ("I want to receive exact Y").
 */
export async function findStrictReceiveRoute(params: {
  sourceAsset: SwapAssetOption;
  destAsset: SwapAssetOption;
  destAmount: string;
}): Promise<SwapRouteQuote | null> {
  const numericDest = Number(params.destAmount);
  if (!Number.isFinite(numericDest) || numericDest <= 0) {
    return null;
  }
  if (params.sourceAsset.id === params.destAsset.id) {
    return null;
  }

  const formattedDest = numericDest.toFixed(7);
  const server = getHorizonServer();
  const [page, spotRate] = await Promise.all([
    server
      .strictReceivePaths(
        [toSdkAsset(params.sourceAsset)],
        toSdkAsset(params.destAsset),
        formattedDest
      )
      .call(),
    fetchSpotRateProbe(params.sourceAsset, params.destAsset),
  ]);

  if (!page.records || page.records.length === 0) {
    return null;
  }

  // Pick route with lowest source_amount required
  const best = page.records.reduce((acc, cur) =>
    Number(cur.source_amount) < Number(acc.source_amount) ? cur : acc
  );

  const srcNum = Number(best.source_amount);
  if (!Number.isFinite(srcNum) || srcNum <= 0) {
    return null;
  }

  const executionRate = numericDest / srcNum;
  const priceImpactPercent =
    spotRate && spotRate > 0
      ? Math.max(0, ((spotRate - executionRate) / spotRate) * 100)
      : null;

  const path: SwapPathHop[] = (best.path ?? []).map((hop) => ({
    asset_type: hop.asset_type,
    asset_code: hop.asset_code,
    asset_issuer: hop.asset_issuer,
  }));

  const hopLabels = [
    params.sourceAsset.code,
    ...path.map((h) =>
      h.asset_type === "native" ? "XLM" : h.asset_code ?? "?"
    ),
    params.destAsset.code,
  ];

  return {
    mode: "strict-receive",
    sourceAmount: best.source_amount,
    destinationAmount: best.destination_amount,
    rate: executionRate,
    priceImpactPercent,
    path,
    hopLabels,
  };
}

async function getSwapFee(): Promise<string> {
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

/**
 * Builds an unsigned PathPaymentStrictSend transaction XDR for Stellar Testnet.
 */
export async function buildSwapStrictSendXdr(params: {
  accountAddress: string;
  sourceAsset: SwapAssetOption;
  sendAmount: string;
  destAsset: SwapAssetOption;
  destMin: string;
  path: SwapPathHop[];
}): Promise<string> {
  const numericSend = Number(params.sendAmount);
  if (!Number.isFinite(numericSend) || numericSend <= 0) {
    throw new Error("Enter an amount greater than 0.");
  }

  const server = getHorizonServer();
  const [account, fee] = await Promise.all([
    server.loadAccount(params.accountAddress),
    getSwapFee(),
  ]);

  const tx = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  })
    .addOperation(
      Operation.pathPaymentStrictSend({
        sendAsset: toSdkAsset(params.sourceAsset),
        sendAmount: numericSend.toFixed(7),
        destination: params.accountAddress,
        destAsset: toSdkAsset(params.destAsset),
        destMin: params.destMin,
        path: params.path.map(toSdkHopAsset),
      })
    )
    .setTimeout(60)
    .build();

  return tx.toXDR();
}

/**
 * Builds an unsigned PathPaymentStrictReceive transaction XDR for Stellar Testnet.
 */
export async function buildSwapStrictReceiveXdr(params: {
  accountAddress: string;
  sourceAsset: SwapAssetOption;
  sendMax: string;
  destAsset: SwapAssetOption;
  destAmount: string;
  path: SwapPathHop[];
}): Promise<string> {
  const numericDest = Number(params.destAmount);
  if (!Number.isFinite(numericDest) || numericDest <= 0) {
    throw new Error("Enter a receive amount greater than 0.");
  }

  const server = getHorizonServer();
  const [account, fee] = await Promise.all([
    server.loadAccount(params.accountAddress),
    getSwapFee(),
  ]);

  const tx = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  })
    .addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: toSdkAsset(params.sourceAsset),
        sendMax: params.sendMax,
        destination: params.accountAddress,
        destAsset: toSdkAsset(params.destAsset),
        destAmount: numericDest.toFixed(7),
        path: params.path.map(toSdkHopAsset),
      })
    )
    .setTimeout(60)
    .build();

  return tx.toXDR();
}

export function extractSwapErrorMessage(err: unknown): string {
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
    if (opCodes.includes("op_no_trust")) {
      return "You need to add the receiving asset to your wallet before swapping.";
    }
    if (opCodes.includes("op_underfunded")) {
      return "Not enough balance to cover this swap and network reserve.";
    }
    if (
      opCodes.includes("op_under_destmin") ||
      opCodes.includes("op_over_source_max") ||
      opCodes.includes("op_too_few_offers")
    ) {
      return "Price moved beyond your slippage tolerance. Try increasing slippage or lowering the amount.";
    }
    if (opCodes.includes("op_line_full")) {
      return "Your receiving asset balance limit is too low for this swap.";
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
        return "Signature rejected in your wallet. No swap was submitted.";
      }
      return msg;
    }
  }

  return "Swap could not be completed. Please try again.";
}
