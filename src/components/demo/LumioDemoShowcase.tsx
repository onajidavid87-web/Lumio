"use client";

import Link from "next/link";
import { ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import StepWindow, { useStepClock } from "@/components/demo/StepWindow";
import { LUMIO_DEMO_STEPS } from "@/components/demo/LumioDemoSteps";

export function LumioDemoShowcase() {
  const clock = useStepClock(LUMIO_DEMO_STEPS);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-600 ring-1 ring-emerald-500/30">
            Live HTML Product Tour · No Video
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
            See Lumio in 24 seconds
          </h1>
          <p className="max-w-xl text-sm text-[#8E95A9]">
            Rendered live in crisp HTML &amp; CSS—jump to any workflow below or
            scrub the timeline.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399]"
        >
          Launch Live App
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Live Mac-style HTML Demo Window */}
      <StepWindow
        steps={LUMIO_DEMO_STEPS}
        tabs={["lumio-linka12.vercel.app"]}
        label="Lumio Interactive Product Demo"
        clock={clock}
      />

      {/* Interactive Scrubber & Playback Controls */}
      <div className="fintech-card flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
        <button
          type="button"
          onClick={() => (clock.paused ? clock.resume() : clock.pause())}
          aria-label={clock.paused ? "Play demo" : "Pause demo"}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-[#171A25] text-[#F8FAFC] transition hover:border-white/25"
        >
          {clock.paused ? (
            <Play className="h-3.5 w-3.5" />
          ) : (
            <Pause className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => clock.play(0)}
          aria-label="Restart demo"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-[#171A25] text-[#8E95A9] transition hover:text-[#F8FAFC]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <input
          type="range"
          min={0}
          max={clock.total}
          step={0.05}
          value={clock.elapsed}
          onChange={(e) => {
            clock.pause();
            clock.seek(Number(e.target.value));
          }}
          aria-label="Scrub demo timeline"
          className="h-1.5 flex-1 cursor-pointer accent-[#10B981]"
        />

        <span className="font-mono text-xs text-[#8E95A9] tabular-nums">
          {clock.elapsed.toFixed(1)}s / {clock.total}s
        </span>
      </div>
    </div>
  );
}
