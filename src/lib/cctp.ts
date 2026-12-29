import { StrKey } from "@stellar/stellar-sdk";
import { StellarNetworkId } from "@/lib/network";

export type BridgeChainId =
  | "stellar"
  | "base"
  | "ethereum"
  | "arbitrum"
  | "solana";

export interface BridgeChainConfig {
  id: BridgeChainId;
  name: string;
  testnetName: string;
  cctpDomain: number;
  addressKind: "stellar" | "evm" | "solana";
  addressPlaceholder: string;
  explorerTxPrefix: Record<StellarNetworkId, string>;
  etaLabel: string;
}

/**
 * Official Circle CCTP Stellar Soroban Testnet contracts (Domain 27).
 */
export const STELLAR_CCTP_TESTNET = {
  domain: 27,
  tokenMessengerMinter:
    "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  messageTransmitter:
    "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  cctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  irisApiUrl: "https://iris-api-sandbox.circle.com",
} as const;

export const BRIDGE_CHAINS: BridgeChainConfig[] = [
  {
    id: "stellar",
    name: "Stellar",
    testnetName: "Stellar Testnet",
    cctpDomain: 27,
    addressKind: "stellar",
    addressPlaceholder: "G...",
    explorerTxPrefix: {
      testnet: "https://stellar.expert/explorer/testnet/tx/",
      mainnet: "https://stellar.expert/explorer/public/tx/",
    },
    etaLabel: "~20 sec",
  },
  {
    id: "base",
    name: "Base",
    testnetName: "Base Sepolia",
    cctpDomain: 6,
    addressKind: "evm",
    addressPlaceholder: "0x...",
    explorerTxPrefix: {
      testnet: "https://sepolia.basescan.org/tx/",
      mainnet: "https://basescan.org/tx/",
    },
    etaLabel: "~20 sec",
  },
  {
    id: "solana",
    name: "Solana",
    testnetName: "Solana Devnet",
    cctpDomain: 5,
    addressKind: "solana",
    addressPlaceholder: "Solana address...",
    explorerTxPrefix: {
      testnet: "https://solscan.io/tx/",
      mainnet: "https://solscan.io/tx/",
    },
    etaLabel: "~25 sec",
  },
  {
    id: "ethereum",
    name: "Ethereum",
    testnetName: "Ethereum Sepolia",
    cctpDomain: 0,
    addressKind: "evm",
    addressPlaceholder: "0x...",
    explorerTxPrefix: {
      testnet: "https://sepolia.etherscan.io/tx/",
      mainnet: "https://etherscan.io/tx/",
    },
    etaLabel: "~2 min",
  },
  {
    id: "arbitrum",
    name: "Arbitrum",
    testnetName: "Arbitrum Sepolia",
    cctpDomain: 3,
    addressKind: "evm",
    addressPlaceholder: "0x...",
    explorerTxPrefix: {
      testnet: "https://sepolia.arbiscan.io/tx/",
      mainnet: "https://arbiscan.io/tx/",
    },
    etaLabel: "~20 sec",
  },
];

export function getBridgeChain(id: BridgeChainId): BridgeChainConfig {
  return BRIDGE_CHAINS.find((c) => c.id === id) ?? BRIDGE_CHAINS[0];
}

export function validateChainAddress(
  chain: BridgeChainConfig,
  rawAddress: string
): boolean {
  const value = rawAddress.trim();
  if (!value) return false;
  if (chain.addressKind === "stellar") {
    return StrKey.isValidEd25519PublicKey(value);
  }
  if (chain.addressKind === "evm") {
    return /^0x[a-fA-F0-9]{40}$/.test(value);
  }
  // Solana Base58 public key (32–44 chars, no 0/O/I/l)
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

export interface SavedBridgeContact {
  id: string;
  label: string;
  chainId: BridgeChainId;
  address: string;
}

const CONTACTS_STORAGE_KEY = "lumio_bridge_contacts";

export function loadSavedContacts(): SavedBridgeContact[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBridgeContact(
  contact: Omit<SavedBridgeContact, "id">
): SavedBridgeContact[] {
  const existing = loadSavedContacts();
  const deduped = existing.filter(
    (c) =>
      !(
        c.chainId === contact.chainId &&
        c.address.toLowerCase() === contact.address.toLowerCase()
      )
  );
  const next: SavedBridgeContact[] = [
    { ...contact, id: `${contact.chainId}-${Date.now()}` },
    ...deduped,
  ].slice(0, 12);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function removeBridgeContact(id: string): SavedBridgeContact[] {
  const next = loadSavedContacts().filter((c) => c.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export interface CctpAttestationResult {
  status: "pending" | "complete" | "not_found";
  attestation?: string;
  message?: string;
  eventNonce?: string;
  cctpVersion?: number;
}

export interface RecentBridgeTransfer {
  id: string;
  network: StellarNetworkId;
  fromChainId: BridgeChainId;
  toChainId: BridgeChainId;
  amount: string;
  recipient: string;
  txHash: string;
  status: "pending" | "complete";
  createdAt: string;
}

const TRANSFERS_STORAGE_KEY = "lumio_bridge_transfers_v1";

export function loadRecentBridgeTransfers(
  network: StellarNetworkId
): RecentBridgeTransfer[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TRANSFERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as RecentBridgeTransfer[]).filter(
      (t) => t.network === network
    );
  } catch {
    return [];
  }
}

export function saveRecentBridgeTransfer(
  transfer: Omit<RecentBridgeTransfer, "id" | "createdAt">
): RecentBridgeTransfer[] {
  let all: RecentBridgeTransfer[] = [];
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(TRANSFERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) all = parsed as RecentBridgeTransfer[];
      }
    } catch {
      all = [];
    }
  }
  const deduped = all.filter(
    (t) =>
      !(
        t.network === transfer.network &&
        t.txHash.toLowerCase() === transfer.txHash.toLowerCase()
      )
  );
  const next: RecentBridgeTransfer[] = [
    {
      ...transfer,
      id: `${transfer.network}-${Date.now()}`,
      createdAt: new Date().toISOString(),
    },
    ...deduped,
  ].slice(0, 20);

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(TRANSFERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next.filter((t) => t.network === transfer.network);
}
