import { Suspense } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { TradeWorkspace } from "@/components/TradeWorkspace";
import { parseMarketSlug } from "@/lib/markets";

async function TradePairContent({
  params,
}: {
  params: Promise<{ pair: string }>;
}) {
  const { pair: rawSlug } = await params;
  const parsed = parseMarketSlug(rawSlug);

  if (!parsed) {
    return (
      <section className="fintech-card mx-auto max-w-md rounded-3xl p-6 text-center">
        <h1 className="text-lg font-semibold text-[#F8FAFC]">
          Market not found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#8E95A9]">
          Could not parse trading pair{" "}
          <code className="font-mono text-[#CBD5E1]">{rawSlug}</code>. Pick a
          market or enter a custom Stellar asset pair.
        </p>
        <Link
          href="/markets"
          className="mt-4 inline-flex items-center justify-center rounded-full bg-[#10B981] px-5 py-2.5 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399]"
        >
          Browse markets
        </Link>
      </section>
    );
  }

  return <TradeWorkspace pair={parsed} />;
}

export default function DynamicTradePairPage({
  params,
}: {
  params: Promise<{ pair: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pb-28 sm:pt-8">
        <Suspense
          fallback={
            <div className="space-y-5">
              <div className="h-12 w-64 animate-pulse rounded-2xl bg-white/[0.05]" />
              <div className="h-72 w-full animate-pulse rounded-3xl bg-white/[0.04]" />
            </div>
          }
        >
          <TradePairContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}
