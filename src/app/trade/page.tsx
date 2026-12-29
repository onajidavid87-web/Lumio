import { Navbar } from "@/components/Navbar";
import { TradeWorkspace } from "@/components/TradeWorkspace";
import { DEFAULT_MARKET_PAIR } from "@/lib/markets";

export default function TradePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pb-28 sm:pt-8">
        <TradeWorkspace pair={DEFAULT_MARKET_PAIR} />
      </main>
    </div>
  );
}
