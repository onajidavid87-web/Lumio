import {
  Asset,
  BASE_FEE,
  Claimant,
  Keypair,
  Memo,
  Operation,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { BridgeChainId } from "@/lib/cctp";
import {
  StellarNetworkId,
  getActiveNetwork,
  getNetworkPassphrase,
} from "@/lib/network";
import { getHorizonServer } from "@/lib/stellar";

export interface EmailClaimPayload {
  /** Ephemeral escrow secret key (S...) */
  s: string;
  /** Stellar network where funds are escrowed */
  n: StellarNetworkId;
  /** Asset code (e.g. XLM, USDC, AQUA) */
  a: string;
  /** Asset issuer (omitted for native XLM) */
  i?: string;
  /** Preferred destination chain selected by sender */
  c: BridgeChainId;
  /** Human-readable amount sent */
  amt: string;
  /** Sender display name */
  from: string;
  /** Optional personal note */
  note?: string;
  /** Sender public key (for XLM reserve refund on token claims) */
  sender?: string;
}

export interface SentEmailDropRecord {
  id: string;
  createdAt: string;
  recipientEmail: string;
  senderName: string;
  amount: string;
  assetCode: string;
  assetIssuer?: string;
  chain: BridgeChainId;
  network: StellarNetworkId;
  note?: string;
  dropPublicKey: string;
  claimUrl: string;
  txHash: string;
  emailSent: boolean;
}

export interface EmailDropLiveStatus {
  status: "ready" | "claimed" | "unknown";
  xlmBalance: string;
  tokenBalance: string;
  claimableBalanceId?: string;
}

const STORAGE_KEY = "lumio_sent_email_drops_v1";
const MIN_XLM_ESCROW = 1.5;
const TOKEN_ESCROW_XLM_RESERVE = "1.6000000";

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeClaimPayload(payload: EmailClaimPayload): string {
  return toBase64Url(JSON.stringify(payload));
}

export function decodeClaimPayload(
  rawHashOrToken: string
): EmailClaimPayload | null {
  try {
    let token = rawHashOrToken.trim();
    if (token.startsWith("#")) token = token.slice(1);
    if (token.startsWith("d=")) token = token.slice(2);
    if (!token) return null;
    const parsed = JSON.parse(fromBase64Url(token)) as Partial<EmailClaimPayload>;
    if (
      !parsed ||
      typeof parsed.s !== "string" ||
      !StrKey.isValidEd25519SecretSeed(parsed.s) ||
      typeof parsed.a !== "string" ||
      typeof parsed.amt !== "string"
    ) {
      return null;
    }
    return {
      s: parsed.s,
      n: parsed.n === "mainnet" ? "mainnet" : "testnet",
      a: parsed.a,
      i: typeof parsed.i === "string" ? parsed.i : undefined,
      c: parsed.c ?? "stellar",
      amt: parsed.amt,
      from: typeof parsed.from === "string" && parsed.from.trim() ? parsed.from.trim() : "Someone",
      note: typeof parsed.note === "string" && parsed.note.trim() ? parsed.note.trim() : undefined,
      sender:
        typeof parsed.sender === "string" && StrKey.isValidEd25519PublicKey(parsed.sender)
          ? parsed.sender
          : undefined,
    };
  } catch {
    return null;
  }
}

export function buildClaimUrl(origin: string, payload: EmailClaimPayload): string {
  const encoded = encodeClaimPayload(payload);
  return `${origin.replace(/\/$/, "")}/claim#d=${encoded}`;
}

export function createEphemeralEscrowKeypair(): {
  publicKey: string;
  secret: string;
} {
  const kp = Keypair.random();
  return {
    publicKey: kp.publicKey(),
    secret: kp.secret(),
  };
}

/**
 * Builds ONE atomic Stellar transaction signed by the sender to fund an email drop.
 * - Native XLM: creates the ephemeral escrow account with `amount` XLM (min 1.5 XLM).
 * - Issued tokens (USDC, AQUA, EURC, etc.): creates the ephemeral account with 1.6 XLM reserve
 *   AND creates a Stellar native Claimable Balance claimable by the escrow key (or refunded to sender).
 */
export async function buildFundEmailDropXdr(params: {
  senderAddress: string;
  dropPublicKey: string;
  amount: string;
  assetCode: string;
  assetIssuer?: string;
  network?: StellarNetworkId;
}): Promise<string> {
  const network = params.network ?? getActiveNetwork();
  const numAmount = Number(params.amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    throw new Error("Enter a valid amount greater than 0.");
  }

  const isNative = params.assetCode.toUpperCase() === "XLM" || !params.assetIssuer;
  if (isNative && numAmount < MIN_XLM_ESCROW) {
    throw new Error(
      `Minimum XLM email transfer is ${MIN_XLM_ESCROW} XLM to cover the temporary Stellar escrow reserve (100% sweeps to the recipient).`
    );
  }

  const server = getHorizonServer(network);
  const account = await server.loadAccount(params.senderAddress);
  const formatted = numAmount.toFixed(7);

  const txBuilder = new TransactionBuilder(account, {
    fee: String(Number(BASE_FEE) * 4),
    networkPassphrase: getNetworkPassphrase(network),
  });

  if (isNative) {
    txBuilder.addOperation(
      Operation.createAccount({
        destination: params.dropPublicKey,
        startingBalance: formatted,
      })
    );
  } else {
    const asset = new Asset(params.assetCode, params.assetIssuer!);
    txBuilder.addOperation(
      Operation.createAccount({
        destination: params.dropPublicKey,
        startingBalance: TOKEN_ESCROW_XLM_RESERVE,
      })
    );
    txBuilder.addOperation(
      Operation.createClaimableBalance({
        asset,
        amount: formatted,
        claimants: [
          new Claimant(params.dropPublicKey, Claimant.predicateUnconditional()),
          new Claimant(params.senderAddress, Claimant.predicateUnconditional()),
        ],
      })
    );
  }

  txBuilder.addMemo(Memo.text("Lumio Email Drop"));
  return txBuilder.setTimeout(180).build().toXDR();
}

/**
 * Queries Horizon live to check if an email drop is still ready to claim or already claimed.
 */
export async function checkEmailDropStatus(params: {
  dropPublicKey: string;
  assetCode: string;
  assetIssuer?: string;
  network: StellarNetworkId;
}): Promise<EmailDropLiveStatus> {
  const server = getHorizonServer(params.network);
  const isNative = params.assetCode.toUpperCase() === "XLM" || !params.assetIssuer;

  try {
    const account = await server.loadAccount(params.dropPublicKey);
    const native = account.balances.find((b) => b.asset_type === "native");
    const xlmBalance = native ? native.balance : "0";

    if (isNative) {
      return {
        status: Number(xlmBalance) > 0.01 ? "ready" : "claimed",
        xlmBalance,
        tokenBalance: "0",
      };
    }

    // For issued tokens, check for an unclaimed claimable balance first, or direct balance
    const cbRes = await server
      .claimableBalances()
      .claimant(params.dropPublicKey)
      .limit(10)
      .call();

    const targetAssetStr = `${params.assetCode}:${params.assetIssuer}`;
    const cbMatch = cbRes.records.find((r) => r.asset === targetAssetStr);
    if (cbMatch) {
      return {
        status: "ready",
        xlmBalance,
        tokenBalance: cbMatch.amount,
        claimableBalanceId: cbMatch.id,
      };
    }

    const direct = account.balances.find(
      (b) =>
        b.asset_type !== "native" &&
        b.asset_type !== "liquidity_pool_shares" &&
        b.asset_code === params.assetCode &&
        b.asset_issuer === params.assetIssuer
    );
    if (direct && Number(direct.balance) > 0) {
      return {
        status: "ready",
        xlmBalance,
        tokenBalance: direct.balance,
      };
    }

    return {
      status: "claimed",
      xlmBalance,
      tokenBalance: "0",
    };
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 404) {
      return { status: "claimed", xlmBalance: "0", tokenBalance: "0" };
    }
    return { status: "unknown", xlmBalance: "0", tokenBalance: "0" };
  }
}

/**
 * Checks if a Stellar destination account exists and whether it already trusts an issued asset.
 */
export async function checkRecipientStellarAccount(params: {
  destinationAddress: string;
  assetCode: string;
  assetIssuer?: string;
  network: StellarNetworkId;
}): Promise<{ exists: boolean; hasTrustline: boolean }> {
  const server = getHorizonServer(params.network);
  const isNative = params.assetCode.toUpperCase() === "XLM" || !params.assetIssuer;

  try {
    const acc = await server.loadAccount(params.destinationAddress);
    if (isNative) return { exists: true, hasTrustline: true };
    const found = acc.balances.some(
      (b) =>
        b.asset_type !== "native" &&
        b.asset_type !== "liquidity_pool_shares" &&
        b.asset_code === params.assetCode &&
        b.asset_issuer === params.assetIssuer
    );
    return { exists: true, hasTrustline: found };
  } catch {
    return { exists: false, hasTrustline: isNative };
  }
}

/**
 * Claims an email drop directly into a Stellar address using the link's ephemeral key.
 * 100% gasless for the recipient!
 */
export async function claimEmailDropToStellar(params: {
  secret: string;
  destinationAddress: string;
  assetCode: string;
  assetIssuer?: string;
  senderRefundAddress?: string;
  network: StellarNetworkId;
}): Promise<{ hash: string; claimedAmount: string }> {
  const dest = params.destinationAddress.trim();
  if (!StrKey.isValidEd25519PublicKey(dest)) {
    throw new Error("Enter a valid Stellar G... address.");
  }

  const kp = Keypair.fromSecret(params.secret);
  const dropPublic = kp.publicKey();
  const server = getHorizonServer(params.network);
  const isNative = params.assetCode.toUpperCase() === "XLM" || !params.assetIssuer;

  const live = await checkEmailDropStatus({
    dropPublicKey: dropPublic,
    assetCode: params.assetCode,
    assetIssuer: params.assetIssuer,
    network: params.network,
  });

  if (live.status === "claimed") {
    throw new Error("These funds have already been claimed.");
  }

  const recipientInfo = await checkRecipientStellarAccount({
    destinationAddress: dest,
    assetCode: params.assetCode,
    assetIssuer: params.assetIssuer,
    network: params.network,
  });

  const dropAccount = await server.loadAccount(dropPublic);
  const txBuilder = new TransactionBuilder(dropAccount, {
    fee: String(Number(BASE_FEE) * 6),
    networkPassphrase: getNetworkPassphrase(params.network),
  });

  let claimedAmount = live.xlmBalance;

  if (isNative) {
    if (recipientInfo.exists) {
      // Sweeps 100% of XLM (including the 1 XLM base reserve) to the recipient!
      txBuilder.addOperation(
        Operation.accountMerge({
          destination: dest,
        })
      );
    } else {
      // If recipient's Stellar account isn't funded yet, activate it with available XLM
      const total = Number(live.xlmBalance);
      const sendable = Math.max(0, total - 1.001);
      if (sendable < 1) {
        throw new Error(
          "Your Stellar wallet isn't activated on-chain yet and needs at least 1 XLM to activate. Connect an active wallet or fund it first."
        );
      }
      claimedAmount = sendable.toFixed(7);
      txBuilder.addOperation(
        Operation.createAccount({
          destination: dest,
          startingBalance: claimedAmount,
        })
      );
    }
  } else {
    if (!recipientInfo.exists) {
      throw new Error(
        `Your Stellar account must be activated before receiving ${params.assetCode}.`
      );
    }
    if (!recipientInfo.hasTrustline) {
      throw new Error(
        `NEEDS_TRUSTLINE:${params.assetCode}:${params.assetIssuer}`
      );
    }

    const asset = new Asset(params.assetCode, params.assetIssuer!);
    claimedAmount = live.tokenBalance;

    if (live.claimableBalanceId) {
      txBuilder.addOperation(Operation.changeTrust({ asset }));
      txBuilder.addOperation(
        Operation.claimClaimableBalance({ balanceId: live.claimableBalanceId })
      );
    }

    txBuilder.addOperation(
      Operation.payment({
        destination: dest,
        asset,
        amount: Number(claimedAmount).toFixed(7),
      })
    );
    txBuilder.addOperation(
      Operation.changeTrust({
        asset,
        limit: "0",
      })
    );

    // Return the temporary 1.6 XLM escrow reserve back to the sender (or recipient if sender unknown)
    const refundDest =
      params.senderRefundAddress &&
      StrKey.isValidEd25519PublicKey(params.senderRefundAddress)
        ? params.senderRefundAddress
        : dest;
    txBuilder.addOperation(
      Operation.accountMerge({
        destination: refundDest,
      })
    );
  }

  txBuilder.addMemo(Memo.text("Lumio Email Claim"));
  const tx = txBuilder.setTimeout(180).build();
  tx.sign(kp);

  const submitted = await server.submitTransaction(tx);
  return { hash: submitted.hash, claimedAmount };
}

export function buildMailtoFallbackUrl(params: {
  recipientEmail: string;
  senderName: string;
  amount: string;
  assetCode: string;
  note?: string;
  claimUrl: string;
}): string {
  const subject = `${params.senderName} sent you ${params.amount} ${params.assetCode} on Lumio`;
  const lines = [
    `Hi,`,
    ``,
    `${params.senderName} sent you ${params.amount} ${params.assetCode} via Lumio.`,
    ...(params.note ? [``, `Note: "${params.note}"`] : []),
    ``,
    `Click the link below to connect any wallet and claim your funds:`,
    params.claimUrl,
  ];
  return `mailto:${encodeURIComponent(params.recipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
}

export function loadSentEmailDrops(): SentEmailDropRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SentEmailDropRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSentEmailDrop(record: SentEmailDropRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadSentEmailDrops();
    const next = [record, ...existing].slice(0, 25);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}
