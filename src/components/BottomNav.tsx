"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  Droplets,
  Globe,
  TrendingUp,
  Wallet,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/swap", label: "Swap", icon: ArrowLeftRight },
  { href: "/bridge", label: "Bridge", icon: Globe },
  { href: "/trade", label: "Trade", icon: TrendingUp },
  { href: "/markets", label: "Market", icon: BarChart3 },
  { href: "/pools", label: "Pool", icon: Droplets },
];

export function BottomNav() {
  const pathname = usePathname();

  if (pathname === "/" || pathname.startsWith("/claim")) {
    return null;
  }

  return (
    <nav
      aria-label="Primary navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-5"
    >
      <div className="lumio-nav-pill pointer-events-auto mx-auto grid max-w-xl grid-cols-6 gap-0.5 rounded-full border border-white/[0.1] bg-[#10131D]/85 p-1 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_16px_44px_-14px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:flex sm:w-fit sm:items-center sm:gap-1 sm:p-1.5">
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[10px] font-semibold transition sm:flex-row sm:gap-1.5 sm:px-4 sm:py-2 sm:text-xs ${
                active
                  ? "lumio-silver-glass"
                  : "text-[#8E95A9] hover:bg-white/[0.04] hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
