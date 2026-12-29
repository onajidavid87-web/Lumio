"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

interface PrivacyContextValue {
  hideBalances: boolean;
  toggleHideBalances: () => void;
  mask: (value: string, placeholder?: string) => string;
}

const STORAGE_KEY = "lumio_hide_balances";

const PrivacyContext = createContext<PrivacyContextValue>({
  hideBalances: false,
  toggleHideBalances: () => {},
  mask: (v) => v,
});

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [hideBalances, setHideBalances] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1") {
        queueMicrotask(() => setHideBalances(true));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleHideBalances = useCallback(() => {
    setHideBalances((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Global keyboard shortcut: press "H" outside of form inputs to toggle privacy mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "h" || e.key === "H") {
        toggleHideBalances();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleHideBalances]);

  const mask = useCallback(
    (value: string, placeholder = "••••••") =>
      hideBalances ? placeholder : value,
    [hideBalances]
  );

  return (
    <PrivacyContext.Provider
      value={{ hideBalances, toggleHideBalances, mask }}
    >
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy() {
  return useContext(PrivacyContext);
}
