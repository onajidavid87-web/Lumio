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
  { href: "/", label: "Wallet", icon: Wallet },
  { href: "/markets", label: "Markets", icon: BarChart3 },
  { href: "/swap", label: "Swap", icon: ArrowLeftRight },
  { href: "/trade", label: "Trade", icon: TrendingUp },
  { href: "/bridge", label: "Bridge", icon: Globe },
  { href: "/pools", label: "Pools", icon: Droplets },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#090A0F]/92 px-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md sm:inset-x-auto sm:bottom-5 sm:left-1/2 sm:-translate-x-1/2 sm:rounded-full sm:border sm:border-white/[0.1] sm:bg-[#12141C]/95 sm:p-1.5 sm:shadow-[0_16px_48px_-12px_rgba(0,0,0,0.85)]"
    >
      <div className="mx-auto grid max-w-xl grid-cols-6 gap-0.5 sm:flex sm:items-center sm:gap-1">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 text-[10px] font-semibold transition sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-4 sm:py-2.5 sm:text-xs ${
                active
                  ? "bg-[#10B981] text-[#041B11]"
                  : "text-[#8E95A9] hover:bg-white/[0.04] hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
