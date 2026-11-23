"use client";

import type { Verdict } from "@/lib/types";
import { VERDICT_UI } from "@/components/ui/verdict";

const ORDER: Verdict[] = ["dangerous", "suspicious", "low", "unverified"];

/**
 * Кольцевой индикатор: общее число проверок, сегменты — доля вердиктов.
 * Использует только реальные счётчики устройства.
 */
export function StatsGauge({ counts, total, label, sublabel }: { counts: Record<Verdict, number>; total: number; label: string; sublabel: string }) {
  const r = 84;
  const c = 2 * Math.PI * r;
  const gap = total > 0 ? 6 : 0;
  let offset = 0;
  const segments = ORDER.filter((v) => counts[v] > 0).map((v) => {
    const len = (counts[v] / Math.max(total, 1)) * c;
    const seg = { v, len: Math.max(0, len - gap), offset };
    offset += len;
    return seg;
  });
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[260px]">
      <div
        className="absolute inset-[6%] rounded-full"
        style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--cq-accent) 22%, transparent), transparent 70%)" }}
        aria-hidden
      />
      <svg viewBox="0 0 200 200" className="relative size-full -rotate-90" role="img" aria-label={`${label}: ${total}`}>
        <defs>
          <linearGradient id="gauge-empty" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--cq-accent-3)" />
            <stop offset="0.5" stopColor="var(--cq-accent)" />
            <stop offset="1" stopColor="var(--cq-accent-2)" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--cq-line-strong)" strokeWidth="16" />
        {total === 0 ? (
          <circle cx="100" cy="100" r={r} fill="none" stroke="url(#gauge-empty)" strokeOpacity="0.35" strokeWidth="16" strokeDasharray="4 10" />
        ) : (
          segments.map((s) => (
            <circle
              key={s.v}
              cx="100"
              cy="100"
              r={r}
              fill="none"
              stroke={VERDICT_UI[s.v].color}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${s.len} ${c}`}
              strokeDashoffset={-s.offset}
              style={{ filter: `drop-shadow(0 0 6px ${VERDICT_UI[s.v].color})`, transition: "stroke-dasharray .8s ease" }}
            />
          ))
        )}
        <circle cx="100" cy="100" r="64" fill="var(--cq-bg)" fillOpacity="0.55" stroke="var(--cq-line)" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-5xl font-extrabold tracking-tight text-fg tabular-nums">{total}</span>
        <span className="mt-1 text-sm font-semibold text-fg-2">{label}</span>
        <span className="text-xs text-muted">{sublabel}</span>
      </div>
    </div>
  );
}
