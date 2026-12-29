import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { PrivacyProvider } from "@/context/PrivacyContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { WalletProvider } from "@/context/WalletContext";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#06070B" },
    { media: "(prefers-color-scheme: light)", color: "#eef4fa" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Lumio — Stellar Exchange, Swap, Bridge & Shield",
  description:
    "Non-custodial Stellar wallet & exchange: live DEX order books, instant path-finding swaps, AMM pools, SEP-24 anchors, multichain Circle CCTP USDC bridge, and Lumio Shield stealth receive.",
  applicationName: "Lumio",
  icons: {
    icon: [
      { url: "/lumio-logo.svg", type: "image/svg+xml" },
      { url: "/lumio-logo.jpg", type: "image/jpeg" },
    ],
    shortcut: "/lumio-logo.svg",
    apple: "/lumio-logo.jpg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Lumio",
  },
  openGraph: {
    title: "Lumio — Stellar Exchange, Swap, Bridge & Shield",
    description:
      "Trade live Stellar DEX order books, swap via Horizon path-finding, bridge native USDC via Circle CCTP V2, and receive privately with Lumio Shield.",
    type: "website",
    siteName: "Lumio",
  },
  twitter: {
    card: "summary_large_image",
    title: "Lumio — Stellar Exchange, Swap, Bridge & Shield",
    description:
      "Non-custodial Stellar wallet, DEX, AMM pools, multichain USDC bridge, and one-time stealth receive.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#06070B] text-[#F8FAFC] selection:bg-[#10B981]/25 selection:text-[#34D399]">
        <ThemeProvider>
          <PrivacyProvider>
            <ToastProvider>
              <WalletProvider>
                {children}
                <Suspense fallback={null}>
                  <BottomNav />
                </Suspense>
              </WalletProvider>
            </ToastProvider>
          </PrivacyProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
