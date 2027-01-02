import {
  Asset,
  BASE_FEE,
  Horizon,
  Memo,
  Operation,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  StellarNetworkId,
  getHorizonUrl,
  getNetworkPassphrase,
} from "@/lib/network";

export const TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const TESTNET_FRIENDBOT_URL = "https://friendbot.stellar.org";
export const TESTNET_EXPLORER_URL = "https://stellar.expert/explorer/testnet";
export const BASE_RESERVE_XLM = 0.5;

export interface ReserveBreakdown {
  totalXlm: number;
  reservedXlm: number;
  availableXlm: number;
}

/**
 * Computes Stellar minimum balance reserve: (2 + subentryCount) * 0.5 XLM + selling liabilities.
 */
export function calculateXlmReserves(snapshot: AccountSnapshot): ReserveBreakdown {
  const native = snapshot.balances.find((b) => b.assetType === "native");
  const totalXlm = native ? Number(native.balance) || 0 : 0;
  const sellingLiabilities = native ? Number(native.sellingLiabilities) || 0 : 0;
  const reservedXlm = (2 + snapshot.subentryCount) * BASE_RESERVE_XLM;
  const availableXlm = Math.max(0, totalXlm - reservedXlm - sellingLiabilities);
  return { totalXlm, reservedXlm, availableXlm };
}

export function isValidStellarIssuer(address: string): boolean {
  return StrKey.isValidEd25519PublicKey(address.trim());
}

export interface AccountBalanceItem {
  id: string;
  assetType: "native" | "credit_alphanum4" | "credit_alphanum12" | "liquidity_pool_shares";
  assetCode: string;
  assetIssuer?: string;
  balance: string;
  limit?: string;
  buyingLiabilities?: string;
  sellingLiabilities?: string;
  isAuthorized?: boolean;
  liquidityPoolId?: string;
}

export interface AccountSnapshot {
  accountId: string;
  isFunded: boolean;
  sequence: string;
  subentryCount: number;
  balances: AccountBalanceItem[];
}

export function getHorizonServer(network?: StellarNetworkId): Horizon.Server {
  return new Horizon.Server(getHorizonUrl(network));
}

export function formatShortAddress(address: string, head = 6, tail = 6): string {
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

export function formatStellarAmount(value: string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 7,
  }).format(num);
}

function isNotFoundError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const maybeErr = err as { response?: { status?: number }; status?: number };
  return maybeErr.response?.status === 404 || maybeErr.status === 404;
}

/**
 * Loads an account from Stellar Testnet Horizon and normalizes all balance lines.
 * Returns `isFunded: false` when Horizon responds with 404 (account not yet created on-ledger).
 */
export async function fetchAccountSnapshot(address: string): Promise<AccountSnapshot> {
  const server = getHorizonServer();

  try {
    const account = await server.loadAccount(address);

    const balances: AccountBalanceItem[] = account.balances.map((line, index) => {
      if (line.asset_type === "native") {
        return {
          id: `native-${index}`,
          assetType: "native",
          assetCode: "XLM",
          balance: line.balance,
          buyingLiabilities: line.buying_liabilities,
          sellingLiabilities: line.selling_liabilities,
        };
      }

      if (line.asset_type === "liquidity_pool_shares") {
        return {
          id: `lp-${line.liquidity_pool_id}`,
          assetType: "liquidity_pool_shares",
          assetCode: "LP Shares",
          balance: line.balance,
          limit: line.limit,
          isAuthorized: line.is_authorized,
          liquidityPoolId: line.liquidity_pool_id,
        };
      }

      return {
        id: `${line.asset_code}:${line.asset_issuer}`,
        assetType: line.asset_type,
        assetCode: line.asset_code,
        assetIssuer: line.asset_issuer,
        balance: line.balance,
        limit: line.limit,
        buyingLiabilities: line.buying_liabilities,
        sellingLiabilities: line.selling_liabilities,
        isAuthorized: line.is_authorized,
      };
    });

    // Sort native XLM first, then issued assets alphabetically by asset code
    balances.sort((a, b) => {
      if (a.assetType === "native") return -1;
      if (b.assetType === "native") return 1;
      return a.assetCode.localeCompare(b.assetCode);
    });

    return {
      accountId: account.accountId(),
      isFunded: true,
      sequence: account.sequenceNumber(),
      subentryCount: account.subentry_count,
      balances,
    };
  } catch (err) {
    if (isNotFoundError(err)) {
      return {
        accountId: address,
        isFunded: false,
        sequence: "0",
        subentryCount: 0,
        balances: [],
      };
    }
    throw err;
  }
}

/**
 * Requests Testnet XLM from Stellar Friendbot for an unfunded account.
 */
export async function fundWithFriendbot(address: string): Promise<void> {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error("Invalid Stellar public key.");
  }

  const res = await fetch(
    `${TESTNET_FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Friendbot request failed (${res.status}): ${body || res.statusText}`
    );
  }
}

export interface BuildChangeTrustParams {
  accountAddress: string;
  assetCode: string;
  issuer: string;
  limit?: string;
}

/**
 * Validates asset inputs and builds an unsigned ChangeTrust transaction XDR for Stellar Testnet.
 */
export async function buildChangeTrustXdr({
  accountAddress,
  assetCode,
  issuer,
  limit,
}: BuildChangeTrustParams): Promise<string> {
  const trimmedCode = assetCode.trim();
  const trimmedIssuer = issuer.trim();
  const trimmedLimit = limit?.trim();

  if (!trimmedCode || !/^[a-zA-Z0-9]{1,12}$/.test(trimmedCode)) {
    throw new Error(
      "Asset code must be 1 to 12 alphanumeric characters (e.g. USDC)."
    );
  }

  if (!StrKey.isValidEd25519PublicKey(trimmedIssuer)) {
    throw new Error(
      "Issuer must be a valid Stellar public key starting with G (56 characters)."
    );
  }

  if (trimmedIssuer === accountAddress) {
    throw new Error("You cannot add a trustline to your own account as issuer.");
  }

  if (trimmedLimit !== undefined && trimmedLimit !== "") {
    if (!/^\d+(\.\d{1,7})?$/.test(trimmedLimit)) {
      throw new Error(
        "Limit must be a non-negative number with up to 7 decimal places."
      );
    }
  }

  const server = getHorizonServer();
  const account = await server.loadAccount(accountAddress);
  const asset = new Asset(trimmedCode, trimmedIssuer);

  let fee = BASE_FEE;
  try {
    const feeStats = await server.feeStats();
    const p90 = Number(feeStats.fee_charged.p90);
    if (Number.isFinite(p90) && p90 > 0) {
      fee = String(Math.min(Math.max(p90, Number(BASE_FEE)), 100_000));
    }
  } catch {
    fee = BASE_FEE;
  }

  const tx = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  })
    .addOperation(
      Operation.changeTrust({
        asset,
        ...(trimmedLimit !== undefined && trimmedLimit !== ""
          ? { limit: trimmedLimit }
          : {}),
      })
    )
    .setTimeout(60)
    .build();

  return tx.toXDR();
}

export interface BuildPaymentParams {
  sourceAddress: string;
  destination: string;
  assetCode?: string;
  assetIssuer?: string;
  amount: string;
  memoText?: string;
}

/**
 * Builds an unsigned Stellar payment transaction XDR for native XLM or an issued asset.
 */
export async function buildPaymentXdr({
  sourceAddress,
  destination,
  assetCode,
  assetIssuer,
  amount,
  memoText,
}: BuildPaymentParams): Promise<string> {
  if (!StrKey.isValidEd25519PublicKey(destination)) {
    throw new Error("Recipient must be a valid Stellar public key (G...).");
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Enter an amount greater than 0.");
  }

  const asset =
    assetCode && assetIssuer
      ? new Asset(assetCode, assetIssuer)
      : Asset.native();

  const server = getHorizonServer();
  const account = await server.loadAccount(sourceAddress);

  let fee = BASE_FEE;
  try {
    const feeStats = await server.feeStats();
    const p90 = Number(feeStats.fee_charged.p90);
    if (Number.isFinite(p90) && p90 > 0) {
      fee = String(Math.min(Math.max(p90, Number(BASE_FEE)), 100_000));
    }
  } catch {
    fee = BASE_FEE;
  }

  const builder = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
    ...(memoText ? { memo: Memo.text(memoText.slice(0, 28)) } : {}),
  })
    .addOperation(
      Operation.payment({
        destination,
        asset,
        amount: numericAmount.toFixed(7),
      })
    )
    .setTimeout(60);

  return builder.build().toXDR();
}

/**
 * Parses a signed XDR envelope and submits it to Stellar Testnet Horizon.
 */
export async function submitSignedXdr(signedTxXdr: string) {
  const server = getHorizonServer();
  const transaction = TransactionBuilder.fromXDR(
    signedTxXdr,
    getNetworkPassphrase()
  );
  return server.submitTransaction(transaction);
}

export interface AccountActivityItem {
  id: string;
  kind:
    | "received"
    | "sent"
    | "swap"
    | "trustline"
    | "offer"
    | "pool"
    | "funded"
    | "other";
  title: string;
  subtitle: string;
  amountLabel: string;
  isPositive?: boolean;
  createdAt: string;
  txHash: string;
}

interface HorizonOperationRecord {
  id: string;
  type: string;
  created_at: string;
  transaction_hash: string;
  from?: string;
  to?: string;
  funder?: string;
  account?: string;
  starting_balance?: string;
  amount?: string;
  source_amount?: string;
  asset_type?: string;
  asset_code?: string;
  source_asset_type?: string;
  source_asset_code?: string;
  buying_asset_type?: string;
  buying_asset_code?: string;
  selling_asset_type?: string;
  selling_asset_code?: string;
  limit?: string;
  shares_received?: string;
  shares?: string;
}

function opAssetCode(type?: string, code?: string): string {
  if (type === "native") return "XLM";
  return code || "ASSET";
}

/**
 * Fetches the most recent successful Horizon operations for an account
 * and formats them into clean wallet activity rows.
 */
export async function fetchAccountActivity(
  accountAddress: string,
  limit = 12
): Promise<AccountActivityItem[]> {
  if (!StrKey.isValidEd25519PublicKey(accountAddress)) {
    return [];
  }

  const res = await fetch(
    `${getHorizonUrl()}/accounts/${accountAddress}/operations?order=desc&limit=${limit}&include_failed=false`,
    { cache: "no-store" }
  );

  if (res.status === 404) {
    return [];
  }
  if (!res.ok) {
    throw new Error(`Horizon activity error (${res.status})`);
  }

  const data = (await res.json()) as {
    _embedded?: { records?: HorizonOperationRecord[] };
  };
  const records = data._embedded?.records ?? [];

  return records.map((op): AccountActivityItem => {
    const base = {
      id: op.id,
      createdAt: op.created_at,
      txHash: op.transaction_hash,
    };

    if (op.type === "create_account") {
      const isIncoming = op.account === accountAddress;
      const amt = formatStellarAmount(op.starting_balance ?? "0");
      return {
        ...base,
        kind: isIncoming ? "funded" : "sent",
        title: isIncoming ? "Wallet activated" : "Funded account",
        subtitle: isIncoming
          ? `From ${formatShortAddress(op.funder ?? "", 4, 4)}`
          : `To ${formatShortAddress(op.account ?? "", 4, 4)}`,
        amountLabel: `${isIncoming ? "+" : "-"}${amt} XLM`,
        isPositive: isIncoming,
      };
    }

    if (op.type === "payment") {
      const code = opAssetCode(op.asset_type, op.asset_code);
      const isIncoming = op.to === accountAddress;
      const amt = formatStellarAmount(op.amount ?? "0");
      return {
        ...base,
        kind: isIncoming ? "received" : "sent",
        title: isIncoming ? `Received ${code}` : `Sent ${code}`,
        subtitle: isIncoming
          ? `From ${formatShortAddress(op.from ?? "", 4, 4)}`
          : `To ${formatShortAddress(op.to ?? "", 4, 4)}`,
        amountLabel: `${isIncoming ? "+" : "-"}${amt} ${code}`,
        isPositive: isIncoming,
      };
    }

    if (
      op.type === "path_payment_strict_send" ||
      op.type === "path_payment_strict_receive"
    ) {
      const fromCode = opAssetCode(op.source_asset_type, op.source_asset_code);
      const toCode = opAssetCode(op.asset_type, op.asset_code);
      const fromAmt = formatStellarAmount(op.source_amount ?? "0");
      const toAmt = formatStellarAmount(op.amount ?? "0");
      return {
        ...base,
        kind: "swap",
        title: `Swapped ${fromCode} → ${toCode}`,
        subtitle: `${fromAmt} ${fromCode} paid`,
        amountLabel: `+${toAmt} ${toCode}`,
        isPositive: true,
      };
    }

    if (op.type === "change_trust") {
      const code = opAssetCode(op.asset_type, op.asset_code);
      const isRemove = Number(op.limit ?? "1") === 0;
      return {
        ...base,
        kind: "trustline",
        title: isRemove ? `Removed ${code}` : `Added ${code}`,
        subtitle: isRemove ? "Trustline closed" : "Asset enabled in wallet",
        amountLabel: isRemove ? "Removed" : "Enabled",
      };
    }

    if (op.type === "manage_sell_offer" || op.type === "manage_buy_offer") {
      const sellCode = opAssetCode(
        op.selling_asset_type,
        op.selling_asset_code
      );
      const buyCode = opAssetCode(op.buying_asset_type, op.buying_asset_code);
      const isCancel = Number(op.amount ?? "1") === 0;
      return {
        ...base,
        kind: "offer",
        title: isCancel
          ? `Cancelled ${sellCode}/${buyCode}`
          : `Limit order ${sellCode} → ${buyCode}`,
        subtitle: isCancel ? "Order book" : "Stellar DEX order book",
        amountLabel: isCancel
          ? "Cancelled"
          : `${formatStellarAmount(op.amount ?? "0")} ${op.type === "manage_sell_offer" ? sellCode : buyCode}`,
      };
    }

    if (
      op.type === "liquidity_pool_deposit" ||
      op.type === "liquidity_pool_withdraw"
    ) {
      const isDeposit = op.type === "liquidity_pool_deposit";
      const shares = formatStellarAmount(
        (isDeposit ? op.shares_received : op.shares) ?? "0"
      );
      return {
        ...base,
        kind: "pool",
        title: isDeposit ? "Added liquidity" : "Removed liquidity",
        subtitle: "Stellar AMM pool",
        amountLabel: `${isDeposit ? "+" : "-"}${shares} LP`,
        isPositive: isDeposit,
      };
    }

    return {
      ...base,
      kind: "other",
      title: op.type.replace(/_/g, " "),
      subtitle: "Stellar ledger operation",
      amountLabel: "Confirmed",
    };
  });
}

export interface ClaimableBalanceItem {
  id: string;
  assetCode: string;
  assetIssuer: string | null;
  isNative: boolean;
  amount: string;
  sponsor: string | null;
  lastModifiedTime: string;
}

interface HorizonClaimableBalanceRecord {
  id: string;
  asset: string;
  amount: string;
  sponsor?: string;
  last_modified_time?: string;
  claimants?: { destination: string; predicate: unknown }[];
}

function isPredicateClaimableNow(
  predicate: unknown,
  nowMs: number,
  createdMs: number
): boolean {
  if (!predicate || typeof predicate !== "object") return true;
  const p = predicate as Record<string, unknown>;

  if (p.unconditional === true) return true;
  if (typeof p.abs_before_epoch === "string") {
    const sec = Number(p.abs_before_epoch);
    if (Number.isFinite(sec)) return nowMs < sec * 1000;
  }
  if (typeof p.abs_before === "string") {
    const ms = Date.parse(p.abs_before);
    if (Number.isFinite(ms)) return nowMs < ms;
  }
  if (typeof p.rel_before === "string") {
    const sec = Number(p.rel_before);
    if (Number.isFinite(sec)) return nowMs < createdMs + sec * 1000;
  }
  if (p.not && typeof p.not === "object") {
    return !isPredicateClaimableNow(p.not, nowMs, createdMs);
  }
  if (Array.isArray(p.and)) {
    return p.and.every((sub) => isPredicateClaimableNow(sub, nowMs, createdMs));
  }
  if (Array.isArray(p.or)) {
    return p.or.some((sub) => isPredicateClaimableNow(sub, nowMs, createdMs));
  }
  return true;
}

function parseCanonicalAsset(assetStr: string): {
  assetCode: string;
  assetIssuer: string | null;
  isNative: boolean;
} {
  if (assetStr === "native") {
    return { assetCode: "XLM", assetIssuer: null, isNative: true };
  }
  const [code, issuer] = assetStr.split(":");
  return {
    assetCode: code || "ASSET",
    assetIssuer: issuer || null,
    isNative: false,
  };
}

/**
 * Fetches pending Stellar Claimable Balances waiting for an account on Horizon.
 */
export async function fetchClaimableBalances(
  accountAddress: string,
  limit = 20
): Promise<ClaimableBalanceItem[]> {
  if (!StrKey.isValidEd25519PublicKey(accountAddress)) {
    return [];
  }

  const res = await fetch(
    `${getHorizonUrl()}/claimable_balances?claimant=${accountAddress}&limit=${limit}&order=desc`,
    { cache: "no-store" }
  );

  if (res.status === 404) {
    return [];
  }
  if (!res.ok) {
    throw new Error(`Horizon claimable balances error (${res.status})`);
  }

  const data = (await res.json()) as {
    _embedded?: { records?: HorizonClaimableBalanceRecord[] };
  };
  const records = data._embedded?.records ?? [];
  const nowMs = Date.now();

  return records
    .filter((rec) => {
      if (!Array.isArray(rec.claimants) || rec.claimants.length === 0) {
        return true;
      }
      const claimant = rec.claimants.find(
        (c) => c.destination === accountAddress
      );
      if (!claimant) return false;
      const createdMs = rec.last_modified_time
        ? Date.parse(rec.last_modified_time) || nowMs
        : nowMs;
      return isPredicateClaimableNow(claimant.predicate, nowMs, createdMs);
    })
    .map((rec) => {
      const parsed = parseCanonicalAsset(rec.asset);
      return {
        id: rec.id,
        assetCode: parsed.assetCode,
        assetIssuer: parsed.assetIssuer,
        isNative: parsed.isNative,
        amount: rec.amount,
        sponsor: rec.sponsor ?? null,
        lastModifiedTime: rec.last_modified_time ?? "",
      };
    });
}

export interface BuildClaimBalanceParams {
  accountAddress: string;
  balanceId: string;
  assetCode: string;
  assetIssuer: string | null;
  isNative: boolean;
  needsTrustline: boolean;
}

/**
 * Builds an atomic Stellar transaction XDR that adds the missing trustline (if needed)
 * and claims a pending Claimable Balance in a single signature.
 */
export async function buildClaimBalanceXdr({
  accountAddress,
  balanceId,
  assetCode,
  assetIssuer,
  isNative,
  needsTrustline,
}: BuildClaimBalanceParams): Promise<string> {
  const server = getHorizonServer();
  const account = await server.loadAccount(accountAddress);

  let fee = BASE_FEE;
  try {
    const feeStats = await server.feeStats();
    const p90 = Number(feeStats.fee_charged.p90);
    if (Number.isFinite(p90) && p90 > 0) {
      fee = String(Math.min(Math.max(p90, Number(BASE_FEE)), 100_000));
    }
  } catch {
    fee = BASE_FEE;
  }

  const builder = new TransactionBuilder(account, {
    fee,
    networkPassphrase: getNetworkPassphrase(),
  });

  if (needsTrustline && !isNative && assetIssuer) {
    builder.addOperation(
      Operation.changeTrust({
        asset: new Asset(assetCode, assetIssuer),
      })
    );
  }

  builder.addOperation(
    Operation.claimClaimableBalance({
      balanceId,
    })
  );

  return builder.setTimeout(60).build().toXDR();
}

/**
 * Extracts a human-readable error message from Horizon or Stellar SDK errors.
 */
export function extractStellarErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const maybeHorizon = err as {
      response?: {
        data?: {
          title?: string;
          detail?: string;
          extras?: { result_codes?: { transaction?: string; operations?: string[] } };
        };
      };
      message?: string;
    };

    const resultCodes = maybeHorizon.response?.data?.extras?.result_codes;
    if (resultCodes) {
      const opCode = resultCodes.operations?.join(", ");
      if (opCode?.includes("op_low_reserve")) {
        return "Insufficient XLM reserve: each trustline requires an additional 0.5 XLM base reserve.";
      }
      if (opCode?.includes("op_no_issuer")) {
        return "Issuer account does not exist on Stellar Testnet.";
      }
      if (opCode?.includes("op_invalid_limit")) {
        return "Trustline limit cannot be lower than your current balance or liabilities.";
      }
      return `Transaction failed (${resultCodes.transaction}${opCode ? `: ${opCode}` : ""}).`;
    }

    if (maybeHorizon.response?.data?.detail) {
      return maybeHorizon.response.data.detail;
    }
    if (maybeHorizon.message) {
      return maybeHorizon.message;
    }
  }

  return "An unexpected Stellar network error occurred.";
}
