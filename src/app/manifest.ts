import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lumio — Stellar Exchange & Wallet",
    short_name: "Lumio",
    description:
      "Non-custodial Stellar wallet, instant DEX swap, live order book, AMM pools, multichain Circle CCTP USDC bridge, and one-time stealth receive.",
    start_url: "/",
    display: "standalone",
    background_color: "#eef4fa",
    theme_color: "#10B981",
    orientation: "portrait",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/lumio-logo.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
