"use client";

import type { KitEventStateUpdated } from "@creit.tech/stellar-wallets-kit/types";
import { StellarNetworkId, getActiveNetwork } from "@/lib/network";

let initialized = false;
let initPromise: Promise<void> | null = null;
let wcModuleRef: {
  wcParams?: { allowedChains?: string[] };
} | null = null;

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
    const modules = [...defaultModules()];

    // Resolve WalletConnect / Reown Project ID from build env or runtime /api/config
    let wcProjectId =
      process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() || "";
    if (!wcProjectId) {
      try {
        const res = await fetch("/api/config", { cache: "no-store" });
        if (res.ok) {
          const cfg = (await res.json()) as {
            walletConnectProjectId?: string;
          };
          wcProjectId = cfg.walletConnectProjectId?.trim() || "";
        }
      } catch {
        // ignore config fetch error
      }
    }

    // Enable WalletConnect v2 (Reown) for direct mobile wallet deep-linking
    // (LOBSTR Mobile, Freighter/Varial Mobile, xBull Mobile, Scopuly, etc.)
    if (wcProjectId) {
      try {
        const { WalletConnectModule, WalletConnectTargetChain } = await import(
          "@creit.tech/stellar-wallets-kit/modules/wallet-connect"
        );
        const wcModule = new WalletConnectModule({
          projectId: wcProjectId,
          allowedChains: [
            active === "mainnet"
              ? WalletConnectTargetChain.PUBLIC
              : WalletConnectTargetChain.TESTNET,
          ],
          metadata: {
            name: "Lumio",
            description: "Non-custodial Stellar Exchange, Swap, Bridge & Shield",
            url:
              typeof window !== "undefined"
                ? window.location.origin
                : "https://lumio-linka12.vercel.app",
            icons: [
              `${
                typeof window !== "undefined"
                  ? window.location.origin
                  : "https://lumio-linka12.vercel.app"
              }/icon-192.png`,
            ],
          },
        });
        wcModuleRef = wcModule;
        modules.unshift(wcModule);

        // SignClient.init() runs asynchronously inside WalletConnectModule's
        // constructor; wait so isAvailable() is true before authModal opens.
        for (let i = 0; i < 45; i++) {
          if (await wcModule.isAvailable()) break;
          await new Promise((r) => setTimeout(r, 100));
        }
      } catch (err) {
        console.warn("WalletConnect init failed:", err);
      }
    }

    StellarWalletsKit.init({
      modules,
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
  const [{ StellarWalletsKit }, { Networks }, { WalletConnectTargetChain }] =
    await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/types"),
      import("@creit.tech/stellar-wallets-kit/modules/wallet-connect"),
    ]);
  if (wcModuleRef?.wcParams) {
    wcModuleRef.wcParams.allowedChains = [
      network === "mainnet"
        ? WalletConnectTargetChain.PUBLIC
        : WalletConnectTargetChain.TESTNET,
    ];
  }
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

function formatWalletConnectChainError(msg: string): string {
  if (/chainId:stellar:testnet/i.test(msg)) {
    return "Your WalletConnect session only approved Stellar Mainnet, not Testnet. Switch to Testnet and reconnect.";
  }
  if (/chainId:stellar:pubnet/i.test(msg)) {
    return "Your WalletConnect session only approved Stellar Testnet, not Mainnet. Switch to Mainnet and reconnect.";
  }
  return msg;
}

export async function parseKitError(err: unknown): Promise<string> {
  try {
    const { parseError } = await import("@creit.tech/stellar-wallets-kit/sdk");
    const parsed = parseError(err);
    const raw =
      parsed?.message ||
      (err instanceof Error ? err.message : "") ||
      "Wallet interaction was cancelled or failed.";
    return formatWalletConnectChainError(raw);
  } catch {
    if (err instanceof Error) return formatWalletConnectChainError(err.message);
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
