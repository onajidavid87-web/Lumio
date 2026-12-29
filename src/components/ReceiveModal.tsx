"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Check, Copy, QrCode, Shield, X } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";

export function ReceiveModal({ onClose }: { onClose: () => void }) {
  const { address, network } = useWallet();
  const { theme } = useTheme();
  const { toast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!address) return;
    let active = true;
    QRCode.toDataURL(address, {
      width: 240,
      margin: 2,
      color: {
        dark: theme === "light" ? "#0F172A" : "#F8FAFC",
        light: theme === "light" ? "#FFFFFF" : "#0B0D14",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [address, theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    toast("Wallet address copied", "success");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Receive Stellar assets"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="fintech-hero lumio-fade-in w-full max-w-sm rounded-3xl p-5 sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-500/15 text-violet-500 ring-1 ring-violet-500/30">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                Receive
              </h2>
              <p className="text-xs text-[#8E95A9]">
                Stellar {network === "mainnet" ? "Mainnet" : "Testnet"} address
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close receive modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171A25] text-[#8E95A9] transition hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center space-y-4">
          <div className="flex h-52 w-52 items-center justify-center overflow-hidden rounded-3xl border border-white/[0.09] bg-[#0B0D14] p-3">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt="Stellar wallet address QR code"
                className="h-full w-full rounded-xl"
              />
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-white/[0.05]" />
            )}
          </div>

          {address && (
            <div className="w-full rounded-2xl border border-white/[0.08] bg-[#0B0D14] p-3.5 text-center">
              <p className="break-all font-mono text-xs leading-relaxed text-[#CBD5E1]">
                {address}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399]"
          >
            {copied ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? "Copied address" : "Copy address"}
          </button>

          <Link
            href="/shield"
            onClick={onClose}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-violet-500/25 bg-violet-500/10 px-4 py-2.5 text-xs font-semibold text-violet-400 transition hover:bg-violet-500/20"
          >
            <Shield className="h-3.5 w-3.5" />
            Need privacy? Generate a one-time Shield address
          </Link>
        </div>
      </section>
    </div>
  );
}
