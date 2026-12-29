import { Networks } from "@stellar/stellar-sdk";

export type StellarNetworkId = "testnet" | "mainnet";

const STORAGE_KEY = "lumio_network";

export const MAINNET_USDC_ISSUER =
  "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
export const TESTNET_USDC_ISSUER =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

let currentNetwork: StellarNetworkId = "testnet";

export function readStoredNetwork(): StellarNetworkId {
  if (typeof window === "undefined") return "testnet";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "mainnet" || saved === "testnet") {
      currentNetwork = saved;
      return saved;
    }
  } catch {
    // ignore storage access errors
  }
  return currentNetwork;
}

export function getActiveNetwork(): StellarNetworkId {
  return currentNetwork;
}

export function setActiveNetwork(next: StellarNetworkId): void {
  currentNetwork = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }
}

export function getHorizonUrl(network: StellarNetworkId = currentNetwork): string {
  if (network === "mainnet") {
    return (
      process.env.NEXT_PUBLIC_HORIZON_MAINNET_URL ||
      "https://horizon.stellar.org"
    );
  }
  return (
    process.env.NEXT_PUBLIC_HORIZON_TESTNET_URL ||
    "https://horizon-testnet.stellar.org"
  );
}

export function getNetworkPassphrase(
  network: StellarNetworkId = currentNetwork
): string {
  return network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET;
}

export function getExplorerUrl(
  network: StellarNetworkId = currentNetwork
): string {
  return network === "mainnet"
    ? "https://stellar.expert/explorer/public"
    : "https://stellar.expert/explorer/testnet";
}

export function getUsdcIssuer(
  network: StellarNetworkId = currentNetwork
): string {
  return network === "mainnet" ? MAINNET_USDC_ISSUER : TESTNET_USDC_ISSUER;
}
