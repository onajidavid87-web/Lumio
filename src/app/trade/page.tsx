import { Navbar } from "@/components/Navbar";
import { TradeWorkspace } from "@/components/TradeWorkspace";

export default function TradePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <TradeWorkspace />
      </main>
    </div>
  );
}
