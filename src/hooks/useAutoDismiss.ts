"use client";

import { useEffect, useRef } from "react";

/**
 * Automatically clears an error/alert value after `delayMs` (default 5 seconds).
 */
export function useAutoDismiss(
  value: unknown,
  onClear: () => void,
  delayMs = 5000
): void {
  const clearRef = useRef(onClear);
  useEffect(() => {
    clearRef.current = onClear;
  }, [onClear]);

  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => clearRef.current(), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
}
