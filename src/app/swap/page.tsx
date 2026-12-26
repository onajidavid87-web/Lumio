import { Navbar } from "@/components/Navbar";
import { SwapCard } from "@/components/SwapCard";

export default function SwapPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-4 py-6 sm:px-6 sm:py-10">
        <SwapCard />
      </main>
    </div>
  );
}
