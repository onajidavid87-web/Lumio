"use client";

import { useEffect, useState } from "react";
import { AccountBanner } from "@/components/AccountBanner";
import { BalancesPanel } from "@/components/BalancesPanel";
import { ClaimableBalancesPanel } from "@/components/ClaimableBalancesPanel";
import { PaymentStreamsPanel } from "@/components/PaymentStreamsPanel";
import { RecentActivityPanel } from "@/components/RecentActivityPanel";
import { TrustlineForm } from "@/components/TrustlineForm";

export function WalletDashboard() {
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(false);

  useEffect(() => {
    if (!isAddAssetOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAddAssetOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAddAssetOpen]);

  return (
    <>
      <div className="space-y-5">
        <AccountBanner />
        <ClaimableBalancesPanel />
        <BalancesPanel onOpenAddAsset={() => setIsAddAssetOpen(true)} />
        <PaymentStreamsPanel />
        <RecentActivityPanel />
      </div>

      {isAddAssetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add asset"
          onClick={() => setIsAddAssetOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md"
          >
            <TrustlineForm onClose={() => setIsAddAssetOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
