import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  StellarNetworkId,
  getHorizonUrl,
  getNetworkPassphrase,
} from "@/lib/network";

export interface StealthNote {
  id: string;
  network: StellarNetworkId;
  label: string;
  publicKey: string;
  secret: string;
  createdAt: string;
  sweptTxHash?: string;
}

export interface StealthBalanceStatus {
  isFunded: boolean;
  xlmBalance: string;
  otherAssets: Array<{
    code: string;
    issuer: string;
    balance: string;
  }>;
}

const STEALTH_STORAGE_KEY = "lumio_shield_notes_v1";

export function createStealthNote(
  network: StellarNetworkId,
  label: string
): StealthNote {
  const kp = Keypair.random();
  return {
    id: `shield-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    network,
    label: label.trim() || "One-time stealth receive",
    publicKey: kp.publicKey(),
    secret: kp.secret(),
    createdAt: new Date().toISOString(),
  };
}

export function encodeShieldNoteString(note: StealthNote): string {
  const payload = JSON.stringify({
    v: 1,
    n: note.network,
    l: note.label,
    s: note.secret,
  });
  return `lumio-shield-v1:${btoa(payload)}`;
}

export function decodeShieldNoteString(raw: string): StealthNote {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("lumio-shield-v1:")) {
    throw new Error("Note must start with lumio-shield-v1:");
  }
  const encoded = trimmed.slice("lumio-shield-v1:".length);
  const parsed = JSON.parse(atob(encoded)) as {
    v?: number;
    n?: StellarNetworkId;
    l?: string;
    s?: string;
  };
  if (!parsed.s || !StrKey.isValidEd25519SecretSeed(parsed.s)) {
    throw new Error("Invalid secret inside Lumio Shield note.");
  }
  const kp = Keypair.fromSecret(parsed.s);
  return {
    id: `shield-import-${Date.now()}`,
    network: parsed.n === "mainnet" ? "mainnet" : "testnet",
    label: parsed.l || "Imported stealth note",
    publicKey: kp.publicKey(),
    secret: kp.secret(),
    createdAt: new Date().toISOString(),
  };
}

export function loadStealthNotes(network: StellarNetworkId): StealthNote[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STEALTH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as StealthNote[]).filter((n) => n.network === network);
  } catch {
    return [];
  }
}

export function saveStealthNotes(
  network: StellarNetworkId,
  networkNotes: StealthNote[]
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STEALTH_STORAGE_KEY);
    const all: StealthNote[] = raw ? (JSON.parse(raw) as StealthNote[]) : [];
    const others = Array.isArray(all)
      ? all.filter((n) => n.network !== network)
      : [];
    window.localStorage.setItem(
      STEALTH_STORAGE_KEY,
      JSON.stringify([...networkNotes, ...others])
    );
  } catch {
    // ignore storage errors
  }
}

export async function fetchStealthStatus(
  publicKey: string,
  network: StellarNetworkId
): Promise<StealthBalanceStatus> {
  const res = await fetch(`${getHorizonUrl(network)}/accounts/${publicKey}`, {
    cache: "no-store",
  });
  if (res.status === 404) {
    return { isFunded: false, xlmBalance: "0", otherAssets: [] };
  }
  if (!res.ok) {
    throw new Error(`Horizon error (${res.status})`);
  }

  const data = (await res.json()) as {
    balances?: Array<{
      asset_type: string;
      asset_code?: string;
      asset_issuer?: string;
      balance: string;
    }>;
  };

  let xlmBalance = "0";
  const otherAssets: StealthBalanceStatus["otherAssets"] = [];

  for (const b of data.balances ?? []) {
    if (b.asset_type === "native") {
      xlmBalance = b.balance;
    } else if (b.asset_code && b.asset_issuer) {
      otherAssets.push({
        code: b.asset_code,
        issuer: b.asset_issuer,
        balance: b.balance,
      });
    }
  }

  return { isFunded: true, xlmBalance, otherAssets };
}

/**
 * Sweeps 100% of funds from a disposable stealth address into `destination`
 * using Stellar's native `accountMerge` (plus token transfers if any),
 * closing the disposable address cleanly on-ledger with zero XLM left behind.
 */
export async function sweepStealthAccount(params: {
  secret: string;
  destination: string;
  network: StellarNetworkId;
}): Promise<{ txHash: string; sweptXlm: string }> {
  const dest = params.destination.trim();
  if (!StrKey.isValidEd25519PublicKey(dest)) {
    throw new Error("Destination must be a valid Stellar public key (G...).");
  }

  const kp = Keypair.fromSecret(params.secret);
  if (kp.publicKey() === dest) {
    throw new Error("Destination cannot be the same as the stealth address.");
  }

  const server = new Horizon.Server(getHorizonUrl(params.network));
  const account = await server.loadAccount(kp.publicKey());

  let xlmBalance = "0";
  const builder = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: getNetworkPassphrase(params.network),
  });

  // First sweep any issued assets & close their trustlines so accountMerge succeeds
  for (const b of account.balances) {
    if (b.asset_type === "native") {
      xlmBalance = b.balance;
      continue;
    }
    if (
      (b.asset_type === "credit_alphanum4" ||
        b.asset_type === "credit_alphanum12") &&
      b.asset_code &&
      b.asset_issuer
    ) {
      const asset = new Asset(b.asset_code, b.asset_issuer);
      if (Number(b.balance) > 0) {
        builder.addOperation(
          Operation.payment({
            destination: dest,
            asset,
            amount: b.balance,
          })
        );
      }
      builder.addOperation(
        Operation.changeTrust({
          asset,
          limit: "0",
        })
      );
    }
  }

  // Merge account to sweep 100% of XLM (including the 1 XLM base reserve!)
  builder.addOperation(
    Operation.accountMerge({
      destination: dest,
    })
  );

  const tx = builder.setTimeout(60).build();
  tx.sign(kp);

  const result = await server.submitTransaction(tx);
  return {
    txHash: result.hash,
    sweptXlm: xlmBalance,
  };
}
