import { AccountBanner } from "@/components/AccountBanner";
import { BalancesPanel } from "@/components/BalancesPanel";
import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { Navbar } from "@/components/Navbar";
import { TrustlineForm } from "@/components/TrustlineForm";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <FirstTimeGuide />

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
          <div className="space-y-5 lg:col-span-7">
            <AccountBanner />
            <BalancesPanel />
          </div>
          <div className="lg:col-span-5">
            <TrustlineForm />
          </div>
        </div>
      </main>
    </div>
  );
}
