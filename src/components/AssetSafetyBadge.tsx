"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Globe,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import { AssetVerificationInfo } from "@/lib/markets";
import { formatShortAddress } from "@/lib/stellar";

export function AssetSafetyBadge({
  info,
  isLoading,
}: {
  info: AssetVerificationInfo | null;
  isLoading: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isLoading && !info) {
    return (
      <div className="h-7 w-28 animate-pulse rounded-full bg-white/[0.06]" />
    );
  }

  if (!info || info.isNative) return null;

  const hasRiskFlags =
    info.flags.authClawbackEnabled ||
    info.flags.authRevocable ||
    info.flags.authRequired;

  const badgeStyle =
    info.status === "verified" && !hasRiskFlags
      ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399]"
      : info.status === "testnet" && !hasRiskFlags
        ? "border-white/[0.12] bg-white/[0.06] text-[#CBD5E1]"
        : "border-amber-500/30 bg-amber-500/10 text-amber-300";

  const label =
    info.status === "verified"
      ? "Verified"
      : info.status === "testnet"
        ? "Testnet asset"
        : "Unverified";

  const handleCopyIssuer = async () => {
    if (!info.issuer) return;
    await navigator.clipboard.writeText(info.issuer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:opacity-90 ${badgeStyle}`}
      >
        {info.status === "verified" && !hasRiskFlags ? (
          <ShieldCheck className="h-3.5 w-3.5" />
        ) : hasRiskFlags ? (
          <AlertTriangle className="h-3.5 w-3.5" />
        ) : (
          <ShieldQuestion className="h-3.5 w-3.5" />
        )}
        <span>{label}</span>
        {info.homeDomain && (
          <span className="hidden opacity-80 sm:inline">
            ({info.homeDomain})
          </span>
        )}
        <ChevronDown
          className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#12141C] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-[#F8FAFC]">
                {info.name ?? info.code}
                {info.orgName ? ` — ${info.orgName}` : ""}
              </p>
              {info.homeDomain && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-[#8E95A9]">
                  <Globe className="h-3 w-3" />
                  <span>{info.homeDomain}</span>
                </p>
              )}
            </div>

            {info.issuer && (
              <button
                type="button"
                onClick={handleCopyIssuer}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0D0F16] px-2.5 py-1 font-mono text-[11px] text-[#CBD5E1] hover:border-white/20"
                title={info.issuer}
              >
                <span>{formatShortAddress(info.issuer, 6, 6)}</span>
                {copied ? (
                  <Check className="h-3 w-3 text-[#10B981]" />
                ) : (
                  <Copy className="h-3 w-3 text-[#8E95A9]" />
                )}
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] text-[#8E95A9]">
              Clawback: {info.flags.authClawbackEnabled ? "Enabled" : "Off"}
            </span>
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] text-[#8E95A9]">
              Freeze: {info.flags.authRevocable ? "Revocable" : "Off"}
            </span>
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] text-[#8E95A9]">
              Auth required: {info.flags.authRequired ? "Yes" : "No"}
            </span>
          </div>

          {info.warnings.length > 0 && (
            <ul className="mt-3 space-y-1 text-amber-300">
              {info.warnings.map((w) => (
                <li key={w} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
