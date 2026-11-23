"use client";

import { CircleCheck, LoaderCircle, Radar } from "lucide-react";
import { useApp } from "@/store/AppProvider";
import { cn } from "@/components/ui/cn";
import { ShieldOrb } from "./ShieldOrb";

/** Анимация проверки. Этап «запрос к базам» завершается только по реальному ответу сервера. */
export function ScanProgress({ url, stage }: { url: string; stage: 0 | 1 | 2 | 3 }) {
  const { d } = useApp();
  const steps = [d.check.stepLocal, d.check.stepSources, d.check.stepScore];
  return (
    <div className="flex flex-col items-center py-6 text-center animate-fade-up" role="status" aria-live="polite">
      <ShieldOrb Icon={Radar} scanning size="lg" className="my-10" />
      <h2 className="text-2xl font-extrabold tracking-tight text-fg">{d.check.scanning}</h2>
      <p className="mt-1.5 text-sm text-muted">{d.check.scanningSub}</p>
      <p className="glass mt-5 max-w-full rounded-2xl px-4 py-2.5 font-mono text-sm text-fg-2 break-url">{url}</p>
      <ol className="mt-7 w-full max-w-sm space-y-2.5 text-left">
        {steps.map((s, i) => {
          const done = stage > i;
          const active = stage === i;
          return (
            <li key={s} className={cn("glass flex items-center gap-3 rounded-2xl px-4 py-3 transition", !done && !active && "opacity-50")}>
              {done ? (
                <CircleCheck className="size-5 text-safe-ink" />
              ) : active ? (
                <LoaderCircle className="size-5 animate-spin text-accent-ink" />
              ) : (
                <span className="size-5 rounded-full border-2 border-line-strong" />
              )}
              <span className="text-sm font-semibold text-fg">{s}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 max-w-sm text-xs text-muted">{d.result.neverOpen}</p>
    </div>
  );
}
