"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  AccountSnapshot,
  extractStellarErrorMessage,
  fetchAccountSnapshot,
  fundWithFriendbot,
} from "@/lib/stellar";
import {
  disconnectWalletKit,
  getConnectedAddress,
  openProfileModal,
  openWalletModal,
  parseKitError,
  subscribeWalletEvents,
} from "@/lib/wallet-kit";

interface WalletContextValue {
  address: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  walletError: string | null;
  snapshot: AccountSnapshot | null;
  isLoadingBalances: boolean;
  balancesError: string | null;
  isFunding: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  openProfile: () => Promise<void>;
  refreshBalances: () => Promise<void>;
  fundTestnetAccount: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | undefined>(undefined);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
  const [isLoadingBalances, setIsLoadingBalances] = useState(false);
  const [balancesError, setBalancesError] = useState<string | null>(null);
  const [isFunding, setIsFunding] = useState(false);

  const loadBalances = useCallback(async (targetAddress: string) => {
    setIsLoadingBalances(true);
    setBalancesError(null);
    try {
      const data = await fetchAccountSnapshot(targetAddress);
      setSnapshot(data);
    } catch (err) {
      setBalancesError(extractStellarErrorMessage(err));
    } finally {
      setIsLoadingBalances(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    (async () => {
      try {
        unsubscribe = await subscribeWalletEvents({
          onStateUpdated: (nextAddress) => {
            if (!mounted) return;
            setAddress(nextAddress ?? null);
            if (!nextAddress) {
              setSnapshot(null);
              setBalancesError(null);
            }
          },
          onDisconnected: () => {
            if (!mounted) return;
            setAddress(null);
            setSnapshot(null);
            setBalancesError(null);
          },
        });

        const existingAddress = await getConnectedAddress();
        if (mounted && existingAddress) {
          setAddress(existingAddress);
        }
      } catch {
        // Ignore initialization errors when no wallet extension is present yet
      }
    })();

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!address) return;
    let active = true;

    fetchAccountSnapshot(address)
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        setBalancesError(null);
      })
      .catch((err) => {
        if (!active) return;
        setBalancesError(extractStellarErrorMessage(err));
      });

    return () => {
      active = false;
    };
  }, [address]);

  const connect = useCallback(async () => {
    setIsConnecting(true);
    setWalletError(null);
    try {
      const connectedAddress = await openWalletModal();
      setAddress(connectedAddress);
    } catch (err) {
      setWalletError(await parseKitError(err));
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    setWalletError(null);
    try {
      await disconnectWalletKit();
    } catch {
      // Clear local state even if adapter cleanup throws
    } finally {
      setAddress(null);
      setSnapshot(null);
      setBalancesError(null);
    }
  }, []);

  const openProfile = useCallback(async () => {
    try {
      await openProfileModal();
    } catch (err) {
      setWalletError(await parseKitError(err));
    }
  }, []);

  const refreshBalances = useCallback(async () => {
    if (!address) return;
    await loadBalances(address);
  }, [address, loadBalances]);

  const fundTestnetAccount = useCallback(async () => {
    if (!address) return;
    setIsFunding(true);
    setBalancesError(null);
    try {
      await fundWithFriendbot(address);
      await loadBalances(address);
    } catch (err) {
      setBalancesError(
        err instanceof Error ? err.message : "Failed to fund account via Friendbot."
      );
    } finally {
      setIsFunding(false);
    }
  }, [address, loadBalances]);

  return (
    <WalletContext.Provider
      value={{
        address,
        isConnected: Boolean(address),
        isConnecting,
        walletError,
        snapshot: address ? snapshot : null,
        isLoadingBalances,
        balancesError,
        isFunding,
        connect,
        disconnect,
        openProfile,
        refreshBalances,
        fundTestnetAccount,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
