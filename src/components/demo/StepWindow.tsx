"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./step-window.css";

export const W = 1200;
export const H = 750;

export const lessMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function ease(t: number, a: number, b: number): number {
  const x = clamp01((t - a) / (b - a));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function typed(text: string, t: number, a: number, b: number): string {
  return text.slice(0, Math.round(text.length * clamp01((t - a) / (b - a))));
}

export function cue<T>(t: number, cues: Array<[number, T]>, before: T): T {
  let v = before;
  for (const [at, value] of cues) {
    if (t < at) break;
    v = value;
  }
  return v;
}

export const held = (t: number, at: number, len = 0.16) =>
  t >= at && t < at + len;

export function glide(
  t: number,
  path: Array<[number, number, number, number]>,
  clicks: number[] = []
) {
  let [, , x, y] = path[0];
  for (let j = 1; j < path.length; j++) {
    const [a, b, nx, ny] = path[j];
    if (t <= a) break;
    const k = ease(t, a, b);
    x += (nx - x) * k;
    y += (ny - y) * k;
  }
  return { x, y, move: 0, press: clicks.some((at) => held(t, at)) };
}

const ARROW =
  "M5.17 5.18Q5 5 5 5.25L5 15.9Q5 16.4 5.5 16.46L8.6 16.86Q8.9 16.9 9.01 17.18L9.64 18.76Q9.95 19.55 10.76 19.29L10.84 19.26Q11.65 19 11.38 18.19L10.05 14.23Q9.95 13.95 10.25 13.91L12.8 13.57Q13.3 13.5 12.95 13.14Z";

export function Cursor({
  x,
  y,
  press = false,
  hide = false,
  move = 0.7,
}: {
  x: number;
  y: number;
  press?: boolean;
  hide?: boolean;
  move?: number;
}) {
  return (
    <span
      className={`hd-cursor${press ? " press" : ""}${hide ? " away" : ""}`}
      style={{
        transform: `translate(${x - 5}px, ${y - 5}px)`,
        transitionDuration: `${move}s, 0.3s`,
      }}
      aria-hidden="true"
    >
      <svg width="32" height="32" viewBox="0 0 32 32" overflow="visible">
        <path
          d={ARROW}
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d={ARROW} fill="#000" />
      </svg>
    </span>
  );
}

export interface DemoStep {
  id: string;
  name: string;
  dur: number;
  View: React.ComponentType<{ t: number; dur: number }>;
}

export interface StepClock {
  bindRoot: (el: HTMLDivElement | null) => void;
  steps: DemoStep[];
  i: number;
  t: number;
  total: number;
  still: boolean;
  paused: boolean;
  elapsed: number;
  play: (i: number) => void;
  seek: (s: number) => void;
  pause: () => void;
  resume: () => void;
}

export function useStepClock(
  steps: DemoStep[],
  opts: { still?: boolean; start?: { i: number; t: number }; off?: boolean } = {}
): StepClock {
  const { still, start, off = false } = opts;
  const calm = still ?? lessMotion();
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [at, setAt] = useState<{ i: number; t: number }>(
    () => start || { i: 0, t: calm ? steps[0].dur : 0 }
  );
  const [paused, setPaused] = useState(Boolean(start));

  useEffect(() => {
    if (calm) {
      queueMicrotask(() =>
        setAt((prev) => ({ i: prev.i, t: steps[prev.i].dur }))
      );
    }
  }, [calm, steps]);

  useEffect(() => {
    if (calm || paused || off) return;
    let shown = true;
    let last = performance.now();
    const io = new IntersectionObserver(
      ([e]) => {
        shown = e.isIntersecting;
        last = performance.now();
      },
      { threshold: 0.3 }
    );
    if (rootEl) io.observe(rootEl);
    const id = window.setInterval(() => {
      const t0 = performance.now();
      const dt = Math.min(0.25, (t0 - last) / 1000);
      last = t0;
      if (!shown || document.hidden) return;
      setAt((prev) => {
        let i = prev.i;
        let t = prev.t + dt;
        if (t >= steps[i].dur) {
          i = (i + 1) % steps.length;
          t = 0;
        }
        return { i, t };
      });
    }, 40);
    return () => {
      window.clearInterval(id);
      io.disconnect();
    };
  }, [calm, paused, off, steps, rootEl]);

  const total = steps.reduce((s, x) => s + x.dur, 0);
  const before = (i: number) => steps.slice(0, i).reduce((s, x) => s + x.dur, 0);

  return {
    bindRoot: setRootEl,
    steps,
    i: at.i,
    t: at.t,
    total,
    still: calm,
    paused,
    elapsed: before(at.i) + at.t,
    play: (i: number) => setAt({ i, t: calm ? steps[i].dur : 0 }),
    seek: (s: number) => {
      let i = 0;
      let t = Math.min(Math.max(0, s), total - 1e-3);
      while (i < steps.length - 1 && t >= steps[i].dur) t -= steps[i++].dur;
      setAt({ i, t });
    },
    pause: () => setPaused(true),
    resume: () => setPaused(false),
  };
}

const SWATCH = ["#10b981", "#2775ca", "#8b5cf6"];
const iconSvg = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);
const HOME = "M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z";
const GLOBE =
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-9 9h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z";
const CHEV = "m7 10 5 5 5-5";
const CLOSE = "M7 7l10 10M17 7 7 17";

export default function StepWindow({
  steps,
  tabs = [],
  label = "Lumio Interactive Demo",
  clock: given,
  stageClass = "",
  bar = true,
}: {
  steps: DemoStep[];
  tabs?: string[];
  label?: string;
  clock?: StepClock;
  stageClass?: string;
  bar?: boolean;
}) {
  const own = useStepClock(steps, { off: Boolean(given) });
  const clock = given || own;
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    clock.bindRoot(host.current);
    return () => clock.bindRoot(null);
  }, [clock]);

  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    const fit = () => el.style.setProperty("--k", String(el.clientWidth / W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const step = steps[clock.i];
  const { View } = step;

  return (
    <div className="hd" ref={host}>
      <figure className="hd-win">
        <div className="hd-bar" aria-hidden="true">
          <span className="hd-lights">
            <i />
            <i />
            <i />
          </span>
          {iconSvg(HOME)}
          {tabs.map((t, idx) => (
            <span
              key={t}
              className={`hd-tab${idx === tabs.length - 1 ? " on" : ""}`}
            >
              <b style={{ background: SWATCH[idx % SWATCH.length] }} />
              <span>{t}</span>
              {idx === tabs.length - 1 && iconSvg(CLOSE)}
            </span>
          ))}
          <span className="hd-gap" />
          {iconSvg(GLOBE)}
          {iconSvg(CHEV)}
        </div>

        <div className="hd-view" ref={view}>
          <div
            key={step.id}
            className={`hd-stage${stageClass ? ` ${stageClass}` : ""}`}
            role="img"
            aria-label={`${label}: ${steps.map((s) => s.name).join(", ")}`}
          >
            <View t={clock.t} dur={step.dur} />
          </div>
        </div>

        {bar && (
          <ol className="hd-steps">
            {steps.map((s, idx) => {
              const on = idx === clock.i;
              const pct =
                idx < clock.i ? 1 : on ? Math.min(1, clock.t / s.dur) : 0;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    className={on ? "on" : undefined}
                    aria-current={on ? "step" : undefined}
                    onClick={() => clock.play(idx)}
                  >
                    <span className="hd-n">{idx + 1}</span>
                    <span className="hd-label">{s.name}</span>
                    <span
                      className="hd-fill"
                      style={{ transform: `scaleX(${pct})` }}
                    />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </figure>
    </div>
  );
}
