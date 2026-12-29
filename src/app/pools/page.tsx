import { Navbar } from "@/components/Navbar";
import { PoolsWorkspace } from "@/components/PoolsWorkspace";

export default function PoolsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pb-28 sm:pt-8">
        <PoolsWorkspace />
      </main>
    </div>
  );
}
