import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { Navbar } from "@/components/Navbar";
import { WalletDashboard } from "@/components/WalletDashboard";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pb-24 pt-6 sm:px-6 sm:pb-28 sm:pt-8">
        <FirstTimeGuide />
        <WalletDashboard />
      </main>
    </div>
  );
}
