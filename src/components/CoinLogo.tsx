"use client";

import Image from "next/image";
import { Coins } from "lucide-react";
import { BridgeChainId } from "@/lib/cctp";

type LogoSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-5 w-5",
  sm: "h-6 w-6",
  md: "h-9 w-9",
  lg: "h-10 w-10",
};

/**
 * Official Stellar Lumens (XLM) vector mark.
 */
function StellarSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#0E1118" />
      <circle
        cx="16"
        cy="16"
        r="15.25"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.5"
      />
      <path
        d="M24.2 10.7L21.9 11.9C20.5 9.8 18.1 8.6 15.4 8.9C11.9 9.2 9.1 12.1 8.9 15.6C8.8 16.5 9 17.4 9.3 18.2L7.3 19.2C6.9 19.4 6.7 19.9 6.9 20.3C7.1 20.7 7.6 20.9 8 20.7L24.9 12.2C25.3 12 25.5 11.5 25.3 11.1C25.1 10.6 24.6 10.5 24.2 10.7ZM10.7 15.7C10.9 13 13 10.9 15.6 10.7C17.5 10.5 19.3 11.3 20.3 12.7L10.9 17.4C10.7 16.9 10.7 16.3 10.7 15.7Z"
        fill="#FFFFFF"
      />
      <path
        d="M24.7 13.7C24.5 13.3 24 13.1 23.6 13.3L6.7 21.8C6.3 22 6.1 22.5 6.3 22.9C6.5 23.3 7 23.5 7.4 23.3L9.7 22.1C11.1 24.1 13.5 25.3 16.2 25.1C19.7 24.8 22.5 21.9 22.7 18.4C22.8 17.5 22.6 16.6 22.3 15.8L24.3 14.8C24.7 14.6 24.9 14.1 24.7 13.7ZM20.9 18.3C20.7 21 18.6 23.1 16 23.3C14.1 23.5 12.3 22.7 11.3 21.3L20.7 16.6C20.9 17.1 20.9 17.7 20.9 18.3Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Official Circle USD Coin (USDC) vector mark.
 */
function UsdcSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#2775CA" />
      <path
        d="M12.9 24.2C8.9 22.9 6.7 18.5 8 14.5C8.8 12.1 10.6 10.2 12.9 9.5V11.3C10.3 12.4 9 15.4 10.1 18C10.6 19.3 11.6 20.3 12.9 20.8V24.2Z"
        fill="#FFFFFF"
      />
      <path
        d="M19.1 9.5C23.1 10.8 25.3 15.2 24 19.2C23.2 21.6 21.4 23.5 19.1 24.2V22.4C21.7 21.3 23 18.3 21.9 15.7C21.4 14.4 20.4 13.4 19.1 12.9V9.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M16.8 10.8V12.2C18.3 12.5 19.3 13.4 19.5 14.8H17.8C17.6 14 17 13.5 16 13.5C14.9 13.5 14.3 14 14.3 14.7C14.3 15.4 14.8 15.8 16.3 16.1C18.6 16.6 19.7 17.4 19.7 19.1C19.7 20.6 18.6 21.7 16.8 22V23.4H15.3V22C13.6 21.7 12.5 20.7 12.3 19.1H14C14.2 20 14.9 20.6 16.1 20.6C17.2 20.6 17.9 20.1 17.9 19.2C17.9 18.4 17.4 18 15.9 17.7C13.6 17.2 12.5 16.4 12.5 14.8C12.5 13.4 13.6 12.4 15.3 12.1V10.8H16.8Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Official Base chain vector mark.
 */
function BaseSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#0052FF" />
      <path
        d="M16 25C20.9706 25 25 20.9706 25 16C25 11.0294 20.9706 7 16 7C11.3519 7 7.5269 10.5236 7.05078 15.0446H18.9225V16.9554H7.05078C7.5269 21.4764 11.3519 25 16 25Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

/**
 * Official Solana chain vector mark.
 */
function SolanaSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#0D0F18" />
      <defs>
        <linearGradient id="solGrad" x1="7" y1="24" x2="25" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9945FF" />
          <stop offset="0.5" stopColor="#43B4CA" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <path d="M9.6 20.4L11.8 18.2H23.1L20.9 20.4H9.6Z" fill="url(#solGrad)" />
      <path d="M9.6 11.6L11.8 9.4H23.1L20.9 11.6H9.6Z" fill="url(#solGrad)" />
      <path d="M23.1 16L20.9 13.8H9.6L11.8 16H23.1Z" fill="url(#solGrad)" />
    </svg>
  );
}

/**
 * Official Ethereum chain vector mark.
 */
function EthereumSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#627EEA" />
      <path d="M16.4 6V13.4L22.6 16.2L16.4 6Z" fill="white" fillOpacity="0.6" />
      <path d="M16.4 6L10.2 16.2L16.4 13.4V6Z" fill="white" />
      <path d="M16.4 21V26L22.6 17.4L16.4 21Z" fill="white" fillOpacity="0.6" />
      <path d="M16.4 26V21L10.2 17.4L16.4 26Z" fill="white" />
      <path d="M16.4 19.8L22.6 16.2L16.4 13.4V19.8Z" fill="white" fillOpacity="0.25" />
      <path d="M10.2 16.2L16.4 19.8V13.4L10.2 16.2Z" fill="white" fillOpacity="0.6" />
    </svg>
  );
}

/**
 * Official Arbitrum chain vector mark.
 */
function ArbitrumSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#213147" />
      <path
        d="M16 6.5L24.2 11.25V20.75L16 25.5L7.8 20.75V11.25L16 6.5Z"
        stroke="#96BEDC"
        strokeWidth="1.5"
        fill="#213147"
      />
      <path d="M14.7 12.2L10.9 19.8H13.1L15.7 14.5L14.7 12.2Z" fill="#FFFFFF" />
      <path d="M16.5 12.2L19.9 19.8H22.1L17.9 11.2L16.5 12.2Z" fill="#12AAFF" />
      <path d="M16.1 16.1L14.4 19.8H16.5L17.5 17.6L16.1 16.1Z" fill="#FFFFFF" />
    </svg>
  );
}

export function CoinLogo({
  code,
  isNative = false,
  size = "md",
}: {
  code: string;
  isNative?: boolean;
  size?: LogoSize;
}) {
  const cls = SIZE_CLASSES[size];
  const upper = code.toUpperCase();

  if (isNative || upper === "XLM") {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${cls}`}>
        <StellarSvg className="h-full w-full" />
      </span>
    );
  }

  if (upper === "USDC") {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${cls}`}>
        <UsdcSvg className="h-full w-full" />
      </span>
    );
  }

  if (upper === "LUM") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0B0E16] ring-1 ring-[#10B981]/35 ${cls}`}
      >
        <Image
          src="/lumio-logo.svg"
          alt="LUM logo"
          width={40}
          height={40}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30 ${cls}`}
    >
      <Coins className="h-4 w-4" />
    </span>
  );
}

export function ChainLogo({
  chainId,
  size = "sm",
}: {
  chainId: BridgeChainId;
  size?: LogoSize;
}) {
  const cls = SIZE_CLASSES[size];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${cls}`}>
      {chainId === "stellar" ? (
        <StellarSvg className="h-full w-full" />
      ) : chainId === "base" ? (
        <BaseSvg className="h-full w-full" />
      ) : chainId === "solana" ? (
        <SolanaSvg className="h-full w-full" />
      ) : chainId === "ethereum" ? (
        <EthereumSvg className="h-full w-full" />
      ) : (
        <ArbitrumSvg className="h-full w-full" />
      )}
    </span>
  );
}
