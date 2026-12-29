"use client";

import type { KitEventStateUpdated } from "@creit.tech/stellar-wallets-kit/types";
import { StellarNetworkId, getActiveNetwork } from "@/lib/network";

let initialized = false;
let initPromise: Promise<void> | null = null;

async function ensureKitInitialized() {
  if (typeof window === "undefined") {
    throw new Error("Stellar Wallets Kit can only run in the browser.");
  }
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const [{ StellarWalletsKit }, { defaultModules }, { Networks }] =
      await Promise.all([
        import("@creit.tech/stellar-wallets-kit/sdk"),
        import("@creit.tech/stellar-wallets-kit/modules/utils"),
        import("@creit.tech/stellar-wallets-kit/types"),
      ]);

    const active = getActiveNetwork();
    StellarWalletsKit.init({
      modules: defaultModules(),
      network: active === "mainnet" ? Networks.PUBLIC : Networks.TESTNET,
      authModal: {
        showInstallLabel: true,
      },
    });
    initialized = true;
  })();

  return initPromise;
}

export async function setWalletKitNetwork(
  network: StellarNetworkId
): Promise<void> {
  if (!initialized) return;
  const [{ StellarWalletsKit }, { Networks }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]);
  StellarWalletsKit.setNetwork(
    network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET
  );
}

export async function openWalletModal(): Promise<string> {
  await ensureKitInitialized();
  const { StellarWalletsKit } = await import(
    "@creit.tech/stellar-wallets-kit/sdk"
  );
  const { address } = await StellarWalletsKit.authModal();
  return address;
}

export async function openProfileModal(): Promise<void> {
  await ensureKitInitialized();
  const { StellarWalletsKit } = await import(
    "@creit.tech/stellar-wallets-kit/sdk"
  );
  await StellarWalletsKit.profileModal();
}

export async function disconnectWalletKit(): Promise<void> {
  await ensureKitInitialized();
  const { StellarWalletsKit } = await import(
    "@creit.tech/stellar-wallets-kit/sdk"
  );
  await StellarWalletsKit.disconnect();
}

export async function getConnectedAddress(): Promise<string | null> {
  await ensureKitInitialized();
  const { StellarWalletsKit } = await import(
    "@creit.tech/stellar-wallets-kit/sdk"
  );
  try {
    const { address } = await StellarWalletsKit.getAddress();
    return address || null;
  } catch {
    return null;
  }
}

export async function signTxWithWalletKit(
  xdr: string,
  address: string,
  networkOverride?: StellarNetworkId
): Promise<string> {
  await ensureKitInitialized();
  const [{ StellarWalletsKit }, { Networks }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]);

  const targetNetwork = networkOverride ?? getActiveNetwork();
  const networkPassphrase =
    targetNetwork === "mainnet" ? Networks.PUBLIC : Networks.TESTNET;

  const { signedTxXdr } = await StellarWalletsKit.signTransaction(xdr, {
    networkPassphrase,
    address,
  });

  return signedTxXdr;
}

export async function parseKitError(err: unknown): Promise<string> {
  try {
    const { parseError } = await import("@creit.tech/stellar-wallets-kit/sdk");
    const parsed = parseError(err);
    return parsed?.message || "Wallet interaction was cancelled or failed.";
  } catch {
    if (err instanceof Error) return err.message;
    return "Wallet interaction was cancelled or failed.";
  }
}

export async function subscribeWalletEvents(handlers: {
  onStateUpdated?: (address: string | undefined) => void;
  onDisconnected?: () => void;
}): Promise<() => void> {
  await ensureKitInitialized();
  const [{ StellarWalletsKit }, { KitEventType }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]);

  const unsubState = StellarWalletsKit.on(
    KitEventType.STATE_UPDATED,
    (event: KitEventStateUpdated) => {
      handlers.onStateUpdated?.(event.payload.address);
    }
  );

  const unsubDisconnect = StellarWalletsKit.on(KitEventType.DISCONNECT, () => {
    handlers.onDisconnected?.();
  });

  return () => {
    unsubState();
    unsubDisconnect();
  };
}
