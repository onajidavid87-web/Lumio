import { Navbar } from "@/components/Navbar";
import { LumioDemoShowcase } from "@/components/demo/LumioDemoShowcase";

export default function DemoPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 sm:px-6 sm:pb-32 sm:pt-8">
        <LumioDemoShowcase />
      </main>
    </div>
  );
}
