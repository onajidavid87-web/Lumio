import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lumio — Stellar Exchange & Wallet",
    short_name: "Lumio",
    description:
      "Non-custodial Stellar wallet, instant DEX swap, live order book, AMM pools, multichain Circle CCTP USDC bridge, and one-time stealth receive.",
    start_url: "/",
    display: "standalone",
    background_color: "#06070B",
    theme_color: "#10B981",
    orientation: "portrait",
    icons: [
      {
        src: "/lumio-logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
