import type { RiskLevel } from "@/lib/types";
import { RISK_COLOR } from "@/components/ui/verdict";

/** Полукруглая шкала риска 0–100 с зонами 0–29 / 30–69 / 70–100. */
export function RiskGauge({ score, level, label, levelLabel }: { score: number; level: RiskLevel; label: string; levelLabel: string }) {
  const r = 80;
  const cx = 100;
  const cy = 100;
  const polar = (v: number) => {
    const a = Math.PI * (1 - v / 100);
    return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
  };
  const arc = (from: number, to: number) => {
    const s = polar(from);
    const e = polar(to);
    return `M ${s.x} ${s.y} A ${r} ${r} 0 0 1 ${e.x} ${e.y}`;
  };
  const marker = polar(Math.max(0.5, Math.min(99.5, score)));
  const color = RISK_COLOR[level];
  return (
    <div className="relative mx-auto w-full max-w-[240px]">
      <svg viewBox="0 0 200 116" className="w-full" role="img" aria-label={`${label}: ${score}/100, ${levelLabel}`}>
        <path d={arc(0, 100)} fill="none" stroke="var(--cq-line-strong)" strokeWidth="14" strokeLinecap="round" />
        <path d={arc(0, 28.5)} fill="none" stroke="var(--cq-safe)" strokeOpacity="0.35" strokeWidth="14" />
        <path d={arc(30, 68.5)} fill="none" stroke="var(--cq-warning)" strokeOpacity="0.35" strokeWidth="14" />
        <path d={arc(70, 100)} fill="none" stroke="var(--cq-danger)" strokeOpacity="0.35" strokeWidth="14" />
        {score > 0 && (
          <path d={arc(0, Math.min(100, score))} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        )}
        <circle cx={marker.x} cy={marker.y} r="9" fill="var(--cq-bg)" stroke={color} strokeWidth="4" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="text-4xl font-extrabold leading-none tracking-tight text-fg tabular-nums">
          {score}
          <span className="text-lg font-bold text-muted">/100</span>
        </p>
        <p className="mt-1 text-xs font-bold uppercase tracking-wider" style={{ color }}>
          {levelLabel}
        </p>
      </div>
    </div>
  );
}
