import { BridgeCard } from "@/components/BridgeCard";
import { Navbar } from "@/components/Navbar";

export default function BridgePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pb-28 sm:pt-8">
        <BridgeCard />
      </main>
    </div>
  );
}
