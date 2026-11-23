"use client";

import type { Finding, FindingSeverity } from "@/lib/types";
import { useApp } from "@/store/AppProvider";
import { cn } from "@/components/ui/cn";

const SEV: Record<FindingSeverity, { dot: string; chip: string }> = {
  critical: { dot: "bg-danger", chip: "bg-danger/14 text-danger-ink border-danger/30" },
  high: { dot: "bg-danger/80", chip: "bg-danger/10 text-danger-ink border-danger/25" },
  medium: { dot: "bg-warning", chip: "bg-warning/12 text-warning-ink border-warning/30" },
  low: { dot: "bg-warning/60", chip: "bg-warning/8 text-warning-ink border-warning/20" },
  info: { dot: "bg-accent-2", chip: "bg-accent-2/10 text-fg-2 border-accent-2/25" },
};

/** Каждая находка — с баллами и объяснением. Сумма баллов = итоговая оценка. */
export function FindingList({ findings }: { findings: Finding[] }) {
  const { d, t } = useApp();
  return (
    <ul className="space-y-2.5">
      {findings.map((f, i) => {
        const tr = d.findings[f.id];
        return (
          <li key={`${f.id}-${i}`} className="flex gap-3 rounded-2xl border border-line bg-input/50 p-3.5">
            <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", SEV[f.severity].dot)} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="font-semibold leading-snug text-fg break-url">{t(tr.title, f.params)}</p>
                <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-xs font-extrabold tabular-nums", SEV[f.severity].chip)}>
                  {f.points > 0 ? `+${f.points}` : "0"}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted break-url">{t(tr.detail, f.params)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
