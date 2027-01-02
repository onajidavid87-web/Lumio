import {
  Asset,
  BASE_FEE,
  Claimant,
  Memo,
  Operation,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  StellarNetworkId,
  getActiveNetwork,
  getNetworkPassphrase,
} from "@/lib/network";
import { getHorizonServer } from "@/lib/stellar";

export interface BulkRecipient {
  id: string;
  address: string;
  amount: string;
  label?: string;
}

export type StreamCadence = "hourly" | "daily" | "weekly" | "monthly";

export const STREAM_CADENCE_SECONDS: Record<StreamCadence, number> = {
  hourly: 3_600,
  daily: 86_400,
  weekly: 604_800,
  monthly: 2_592_000, // 30 days
};

export const STREAM_CADENCE_LABELS: Record<StreamCadence, string> = {
  hourly: "Hourly",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

export interface BuiltBulkPayment {
  xdr: string;
  totalAmount: number;
  directCount: number;
  claimableCount: number;
}

export interface BuiltStreamPayment {
  xdr: string;
  totalAmount: number;
  operationCount: number;
  firstUnlockIso: string;
  finalUnlockIso: string;
}

export interface SavedStreamRecord {
  id: string;
  createdAt: string;
  network: StellarNetworkId;
  assetCode: string;
  totalAmount: string;
  recipientCount: number;
  intervals: number;
  cadence: StreamCadence;
  firstUnlockIso: string;
  finalUnlockIso: string;
  txHash: string;
}

const STREAMS_STORAGE_KEY = "lumio_payment_streams_v1";

function toStellarAmount(num: number): string {
  return num.toFixed(7).replace(/\.?0+$/, "") || "0";
}

function buildAsset(assetCode?: string, assetIssuer?: string): Asset {
  if (!assetCode || assetCode.toUpperCase() === "XLM" || !assetIssuer) {
    return Asset.native();
  }
  return new Asset(assetCode.trim(), assetIssuer.trim());
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === "," || ch === ";" || ch === "\t") && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());

  // Fallback to whitespace splitting if there were no delimiters
  if (cells.length === 1 && /\s+/.test(cells[0])) {
    return cells[0]
      .split(/\s+/)
      .map((s) => s.replace(/^["']|["']$/g, "").trim())
      .filter(Boolean);
  }

  return cells
    .map((s) => s.replace(/^["']|["']$/g, "").trim())
    .filter((s) => s.length > 0);
}

/**
 * Parses CSV or line-separated recipient rows in any common column order:
 *   GABC...123, 25.5
 *   GABC...123, 25.5, Alice
 *   Alice, GABC...123, 25.5
 */
export function parseBulkRecipientsCsv(raw: string): BulkRecipient[] {
  const cleaned = raw.replace(/^\uFEFF/, ""); // strip UTF-8 BOM from Excel CSVs
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: BulkRecipient[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const tokens = splitCsvLine(line);
    if (tokens.length === 0) continue;

    // Skip header rows (e.g. "address,amount,label" or "name,wallet,amount")
    if (
      tokens.some((t) => /^(address|wallet|recipient|public.?key)$/i.test(t)) &&
      tokens.some((t) => /^(amount|value|qty|sum|usdc|xlm)$/i.test(t))
    ) {
      continue;
    }

    // Auto-detect Stellar G-address column regardless of column order
    let addrIndex = tokens.findIndex((t) =>
      StrKey.isValidEd25519PublicKey(t.trim())
    );
    if (addrIndex === -1) {
      addrIndex = tokens.findIndex((t) => /^G[A-Z0-9]{10,}$/i.test(t.trim()));
    }
    if (addrIndex === -1) {
      addrIndex = 0;
    }

    const addr = tokens[addrIndex] ?? "";
    const remaining = tokens.filter((_, i) => i !== addrIndex);

    // Auto-detect numeric amount column (strips $ and thousands commas)
    let amt = "";
    const labels: string[] = [];
    for (const token of remaining) {
      const normalizedNum = token.replace(/[$,\s]/g, "");
      if (
        !amt &&
        normalizedNum.length > 0 &&
        /^\d*\.?\d+$/.test(normalizedNum) &&
        Number.isFinite(Number(normalizedNum))
      ) {
        amt = normalizedNum;
      } else {
        labels.push(token);
      }
    }

    if (!addr) continue;

    parsed.push({
      id: `csv-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      address: addr,
      amount: amt,
      label: labels.join(" ") || undefined,
    });
  }

  return parsed;
}

/**
 * Builds a single atomic Stellar transaction paying up to 100 recipients.
 * Automatically falls back to ClaimableBalance (or createAccount for XLM >= 1)
 * when a recipient lacks a trustline or isn't funded yet so the batch never fails.
 */
export async function buildBulkPaymentXdr({
  sourceAddress,
  assetCode,
  assetIssuer,
  recipients,
  memoText,
  network = getActiveNetwork(),
}: {
  sourceAddress: string;
  assetCode?: string;
  assetIssuer?: string;
  recipients: BulkRecipient[];
  memoText?: string;
  network?: StellarNetworkId;
}): Promise<BuiltBulkPayment> {
  if (!StrKey.isValidEd25519PublicKey(sourceAddress)) {
    throw new Error("Invalid source wallet address.");
  }
  if (recipients.length === 0) {
    throw new Error("Add at least one recipient.");
  }
  if (recipients.length > 100) {
    throw new Error("Stellar supports up to 100 recipients per transaction.");
  }

  const normalized = recipients.map((r, i) => {
    const address = r.address.trim();
    const numeric = Number(r.amount.trim());
    if (!StrKey.isValidEd25519PublicKey(address)) {
      throw new Error(`Recipient #${i + 1} has an invalid Stellar G-address.`);
    }
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new Error(`Recipient #${i + 1} must have an amount greater than 0.`);
    }
    return { address, numeric, formatted: toStellarAmount(numeric) };
  });

  const asset = buildAsset(assetCode, assetIssuer);
  const isNative = asset.isNative();
  const server = getHorizonServer(network);
  const sourceAccount = await server.loadAccount(sourceAddress);

  // Deduplicate recipient account lookups to check existence & trustlines
  const uniqueAddresses = Array.from(new Set(normalized.map((r) => r.address)));
  const accountMap = new Map<
    string,
    { exists: boolean; hasTrustline: boolean }
  >();

  await Promise.all(
    uniqueAddresses.map(async (addr) => {
      try {
        const acc = await server.loadAccount(addr);
        const hasTrustline = isNative
          ? true
          : acc.balances.some(
              (b) =>
                b.asset_type !== "native" &&
                b.asset_type !== "liquidity_pool_shares" &&
                b.asset_code === asset.getCode() &&
                b.asset_issuer === asset.getIssuer()
            );
        accountMap.set(addr, { exists: true, hasTrustline });
      } catch {
        accountMap.set(addr, { exists: false, hasTrustline: false });
      }
    })
  );

  const builder = new TransactionBuilder(sourceAccount, {
    fee: String(Number(BASE_FEE) * Math.max(2, normalized.length)),
    networkPassphrase: getNetworkPassphrase(network),
  });

  let directCount = 0;
  let claimableCount = 0;
  let totalAmount = 0;

  for (const r of normalized) {
    totalAmount += r.numeric;
    const info = accountMap.get(r.address) ?? {
      exists: false,
      hasTrustline: false,
    };

    if (isNative) {
      if (info.exists) {
        builder.addOperation(
          Operation.payment({
            destination: r.address,
            asset,
            amount: r.formatted,
          })
        );
        directCount++;
      } else if (r.numeric >= 1) {
        builder.addOperation(
          Operation.createAccount({
            destination: r.address,
            startingBalance: r.formatted,
          })
        );
        // Mark as created in case the same address appears twice in one batch
        accountMap.set(r.address, { exists: true, hasTrustline: true });
        directCount++;
      } else {
        builder.addOperation(
          Operation.createClaimableBalance({
            asset,
            amount: r.formatted,
            claimants: [
              new Claimant(r.address, Claimant.predicateUnconditional()),
            ],
          })
        );
        claimableCount++;
      }
    } else if (info.exists && info.hasTrustline) {
      builder.addOperation(
        Operation.payment({
          destination: r.address,
          asset,
          amount: r.formatted,
        })
      );
      directCount++;
    } else {
      builder.addOperation(
        Operation.createClaimableBalance({
          asset,
          amount: r.formatted,
          claimants: [
            new Claimant(r.address, Claimant.predicateUnconditional()),
          ],
        })
      );
      claimableCount++;
    }
  }

  if (memoText?.trim()) {
    builder.addMemo(Memo.text(memoText.trim().slice(0, 28)));
  }

  const tx = builder.setTimeout(180).build();
  return {
    xdr: tx.toXDR(),
    totalAmount,
    directCount,
    claimableCount,
  };
}

/**
 * Builds a single atomic Stellar transaction that creates time-locked
 * streaming payment tranches using native ClaimableBalance predicates.
 * Works on both Stellar Mainnet and Testnet with zero custom smart contracts.
 */
export async function buildStreamPaymentXdr({
  sourceAddress,
  assetCode,
  assetIssuer,
  recipients,
  intervals,
  cadence,
  unlockFirstImmediately = false,
  memoText,
  network = getActiveNetwork(),
}: {
  sourceAddress: string;
  assetCode?: string;
  assetIssuer?: string;
  recipients: BulkRecipient[];
  intervals: number;
  cadence: StreamCadence;
  unlockFirstImmediately?: boolean;
  memoText?: string;
  network?: StellarNetworkId;
}): Promise<BuiltStreamPayment> {
  if (!StrKey.isValidEd25519PublicKey(sourceAddress)) {
    throw new Error("Invalid source wallet address.");
  }
  if (recipients.length === 0) {
    throw new Error("Add at least one stream recipient.");
  }

  const cleanIntervals = Math.floor(intervals);
  if (!Number.isFinite(cleanIntervals) || cleanIntervals < 2 || cleanIntervals > 50) {
    throw new Error("Stream intervals must be between 2 and 50.");
  }

  const totalOps = recipients.length * cleanIntervals;
  if (totalOps > 100) {
    throw new Error(
      `This stream needs ${totalOps} tranches, exceeding Stellar's 100-operation atomic limit. Lower recipients or intervals.`
    );
  }

  const normalized = recipients.map((r, i) => {
    const address = r.address.trim();
    const numeric = Number(r.amount.trim());
    if (!StrKey.isValidEd25519PublicKey(address)) {
      throw new Error(`Recipient #${i + 1} has an invalid Stellar G-address.`);
    }
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new Error(`Recipient #${i + 1} must have a total amount greater than 0.`);
    }
    return { address, numeric };
  });

  const asset = buildAsset(assetCode, assetIssuer);
  const server = getHorizonServer(network);
  const sourceAccount = await server.loadAccount(sourceAddress);

  const builder = new TransactionBuilder(sourceAccount, {
    fee: String(Number(BASE_FEE) * Math.max(2, totalOps)),
    networkPassphrase: getNetworkPassphrase(network),
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const stepSec = STREAM_CADENCE_SECONDS[cadence];

  let firstUnlockSec = nowSec;
  let finalUnlockSec = nowSec;
  let totalAmount = 0;

  for (const r of normalized) {
    totalAmount += r.numeric;
    const baseTranche = Math.floor((r.numeric / cleanIntervals) * 1e7) / 1e7;
    if (baseTranche <= 0) {
      throw new Error(
        `Amount ${r.numeric} is too small to split across ${cleanIntervals} intervals.`
      );
    }

    for (let k = 0; k < cleanIntervals; k++) {
      const isLast = k === cleanIntervals - 1;
      const trancheAmount = isLast
        ? Math.max(0.0000001, r.numeric - baseTranche * (cleanIntervals - 1))
        : baseTranche;

      const offsetSteps = unlockFirstImmediately ? k : k + 1;
      const unlockSec = nowSec + offsetSteps * stepSec;

      if (k === 0) firstUnlockSec = unlockSec;
      if (unlockSec > finalUnlockSec) finalUnlockSec = unlockSec;

      const predicate =
        unlockFirstImmediately && k === 0
          ? Claimant.predicateUnconditional()
          : Claimant.predicateNot(
              Claimant.predicateBeforeAbsoluteTime(String(unlockSec))
            );

      builder.addOperation(
        Operation.createClaimableBalance({
          asset,
          amount: toStellarAmount(trancheAmount),
          claimants: [new Claimant(r.address, predicate)],
        })
      );
    }
  }

  if (memoText?.trim()) {
    builder.addMemo(Memo.text(memoText.trim().slice(0, 28)));
  }

  const tx = builder.setTimeout(180).build();
  return {
    xdr: tx.toXDR(),
    totalAmount,
    operationCount: totalOps,
    firstUnlockIso: new Date(firstUnlockSec * 1000).toISOString(),
    finalUnlockIso: new Date(finalUnlockSec * 1000).toISOString(),
  };
}

export interface LiveStreamTranche {
  id: string;
  assetCode: string;
  assetIssuer?: string;
  amount: string;
  recipient: string;
  unlockTimeMs: number | null; // null = unlocked unconditionally
}

function parsePredicateUnlockMs(predicate: unknown): number | null {
  if (!predicate || typeof predicate !== "object") return null;
  const p = predicate as Record<string, unknown>;
  if (p.not && typeof p.not === "object") {
    const inner = p.not as Record<string, unknown>;
    if (typeof inner.abs_before_epoch === "string") {
      const sec = Number(inner.abs_before_epoch);
      if (Number.isFinite(sec) && sec > 0) return sec * 1000;
    }
    if (typeof inner.abs_before === "string") {
      const ms = Date.parse(inner.abs_before);
      if (Number.isFinite(ms)) return ms;
    }
  }
  return null;
}

/**
 * Queries Stellar Horizon for all unclaimed time-locked stream tranches
 * sponsored by `sponsorAddress` on the active network.
 */
export async function fetchSponsoredStreamTranches(
  sponsorAddress: string,
  network: StellarNetworkId = getActiveNetwork()
): Promise<LiveStreamTranche[]> {
  if (!StrKey.isValidEd25519PublicKey(sponsorAddress)) return [];
  const server = getHorizonServer(network);
  const res = await server
    .claimableBalances()
    .sponsor(sponsorAddress)
    .order("desc")
    .limit(100)
    .call();

  const tranches: LiveStreamTranche[] = [];
  for (const rec of res.records) {
    // Only include balances that have a time-locked claimant predicate
    const claimant = rec.claimants.find((c) => {
      const unlockMs = parsePredicateUnlockMs(c.predicate);
      return unlockMs !== null;
    });
    if (!claimant) continue;

    const unlockTimeMs = parsePredicateUnlockMs(claimant.predicate);
    const [assetCode, assetIssuer] =
      rec.asset === "native" ? ["XLM", undefined] : rec.asset.split(":");

    tranches.push({
      id: rec.id,
      assetCode: assetCode || "XLM",
      assetIssuer,
      amount: rec.amount,
      recipient: claimant.destination,
      unlockTimeMs,
    });
  }
  return tranches;
}

export function savePaymentStreamRecord(record: SavedStreamRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadPaymentStreamRecords();
    const next = [record, ...existing].slice(0, 25);
    window.localStorage.setItem(STREAMS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("lumio:streams-updated"));
  } catch {
    // ignore storage quota errors
  }
}

export function loadPaymentStreamRecords(): SavedStreamRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STREAMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedStreamRecord[]) : [];
  } catch {
    return [];
  }
}
