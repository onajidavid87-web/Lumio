"use client";

import { useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { BridgeChainId } from "@/lib/cctp";
import { getActiveNetwork } from "@/lib/network";

type LogoSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-5 w-5",
  sm: "h-6 w-6",
  md: "h-9 w-9",
  lg: "h-10 w-10",
};

interface LocalLogoConfig {
  src: string;
  alt: string;
  bgClass?: string;
}

/**
 * Official token logos sourced directly from issuer stellar.toml files
 * (Circle, Aquarius, UltraCapital) and the TrustWallet Assets registry.
 */
const OFFICIAL_COIN_LOGOS: Record<string, LocalLogoConfig> = {
  XLM: {
    src: "/logos/xlm.png",
    alt: "Stellar Lumens (XLM)",
    bgClass: "bg-white ring-1 ring-black/10",
  },
  USDC: {
    src: "/logos/usdc.svg",
    alt: "USD Coin (USDC)",
  },
  USDT: {
    src: "/logos/usdt.png",
    alt: "Tether USD (USDT)",
  },
  AQUA: {
    src: "/logos/aqua.png",
    alt: "Aquarius (AQUA)",
  },
  YXLM: {
    src: "/logos/yxlm.png",
    alt: "Ultra Stellar yXLM",
    bgClass: "ring-1 ring-white/20",
  },
  EURC: {
    src: "/logos/eurc.png",
    alt: "Euro Coin (EURC)",
  },
  LUM: {
    src: "/lumio-logo.svg",
    alt: "Lumio (LUM)",
    bgClass: "bg-[#0B0E16] ring-1 ring-[#10B981]/35",
  },
};

/**
 * Official chain logos sourced from the TrustWallet Assets registry.
 */
const OFFICIAL_CHAIN_LOGOS: Record<BridgeChainId, LocalLogoConfig> = {
  stellar: {
    src: "/logos/xlm.png",
    alt: "Stellar",
    bgClass: "bg-white ring-1 ring-black/10",
  },
  base: {
    src: "/logos/base.png",
    alt: "Base",
    bgClass: "bg-white ring-1 ring-black/10",
  },
  solana: {
    src: "/logos/solana.png",
    alt: "Solana",
    bgClass: "bg-black",
  },
  ethereum: {
    src: "/logos/ethereum.png",
    alt: "Ethereum",
    bgClass: "bg-white ring-1 ring-black/10",
  },
  arbitrum: {
    src: "/logos/arbitrum.png",
    alt: "Arbitrum",
  },
};

const tomlImageCache = new Map<string, string | null>();
const tomlInFlight = new Map<string, Promise<string | null>>();

function resolveTomlLogo(code: string, issuer: string): Promise<string | null> {
  const network = getActiveNetwork();
  const key = `${network}:${code}:${issuer}`;
  if (tomlImageCache.has(key)) {
    return Promise.resolve(tomlImageCache.get(key) ?? null);
  }
  const existing = tomlInFlight.get(key);
  if (existing) return existing;

  const req = fetch(
    `/api/asset-info?code=${encodeURIComponent(code)}&issuer=${encodeURIComponent(issuer)}&network=${network}`
  )
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as { image?: string };
      const img =
        typeof data.image === "string" && /^https?:\/\//i.test(data.image)
          ? data.image
          : null;
      tomlImageCache.set(key, img);
      return img;
    })
    .catch(() => {
      tomlImageCache.set(key, null);
      return null;
    })
    .finally(() => {
      tomlInFlight.delete(key);
    });

  tomlInFlight.set(key, req);
  return req;
}

export function CoinLogo({
  code,
  issuer,
  isNative = false,
  size = "md",
}: {
  code: string;
  issuer?: string;
  isNative?: boolean;
  size?: LogoSize;
}) {
  const cls = SIZE_CLASSES[size];
  const upper = isNative ? "XLM" : code.toUpperCase();
  const localLogo = OFFICIAL_COIN_LOGOS[upper];

  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (localLogo || !issuer) return;
    let active = true;
    resolveTomlLogo(code, issuer).then((url) => {
      if (active) {
        setRemoteUrl(url);
        setImgFailed(false);
      }
    });
    return () => {
      active = false;
    };
  }, [code, issuer, localLogo]);

  if (localLogo) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${localLogo.bgClass ?? ""} ${cls}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={localLogo.src}
          alt={localLogo.alt}
          className="h-full w-full object-cover"
          loading="eager"
          decoding="async"
        />
      </span>
    );
  }

  if (remoteUrl && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-black/10 ${cls}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={remoteUrl}
          alt={`${code} logo`}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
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
  const logo = OFFICIAL_CHAIN_LOGOS[chainId] ?? OFFICIAL_CHAIN_LOGOS.stellar;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${logo.bgClass ?? ""} ${cls}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logo.src}
        alt={logo.alt}
        className="h-full w-full object-cover"
        loading="eager"
        decoding="async"
      />
    </span>
  );
}
