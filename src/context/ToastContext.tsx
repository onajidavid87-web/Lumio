"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

let nextToastId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((message: string, tone: ToastTone = "info") => {
    const id = nextToastId++;
    setItems((prev) => [...prev.slice(-2), { id, tone, message }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}

      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-xs flex-col gap-2 sm:right-6"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={`lumio-fade-in pointer-events-auto flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs font-medium shadow-[0_14px_40px_-10px_rgba(0,0,0,0.85)] backdrop-blur-md ${
              item.tone === "success"
                ? "border-[#10B981]/35 bg-[#0D1A15]/95 text-[#A7F3D0]"
                : item.tone === "error"
                  ? "border-red-500/35 bg-[#1D0F12]/95 text-red-200"
                  : "border-white/[0.12] bg-[#141722]/95 text-[#F8FAFC]"
            }`}
          >
            <div className="flex items-center gap-2">
              {item.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
              ) : item.tone === "error" ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[#8E95A9]" />
              )}
              <span>{item.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="text-white/50 transition hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}
