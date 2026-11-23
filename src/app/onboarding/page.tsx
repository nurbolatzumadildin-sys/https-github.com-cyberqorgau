"use client";

import { ArrowRight, Database, History } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogoMark } from "@/components/layout/Logo";
import { LanguageSwitch, ThemeToggle } from "@/components/layout/Switchers";
import { Button, Toggle } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";

export default function OnboardingPage() {
  const { d, settings, updateSettings } = useApp();
  const router = useRouter();
  const [step, setStep] = useState<0 | 1>(0);
  const [consent, setConsent] = useState(settings.consent ?? true);
  const [history, setHistory] = useState(settings.historyEnabled);

  const finish = () => {
    updateSettings({ onboarded: true, consent, historyEnabled: history });
    router.replace("/");
  };

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-safe pt-6">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-muted">{step + 1} / 2</span>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </div>

      {/* светящиеся линии как в референсе */}
      <svg viewBox="0 0 400 300" className="pointer-events-none absolute inset-x-0 bottom-0 -z-0 w-full opacity-90" aria-hidden>
        <defs>
          <linearGradient id="ob1" x1="0" x2="1">
            <stop offset="0" stopColor="var(--cq-accent-2)" stopOpacity="0" />
            <stop offset="0.6" stopColor="var(--cq-accent-2)" />
            <stop offset="1" stopColor="var(--cq-accent)" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M-20 ${300 - i * 14} C 120 ${210 - i * 18}, 220 ${300 - i * 10}, 420 ${150 + i * 22}`} fill="none" stroke="url(#ob1)" strokeWidth={2.2 - i * 0.35} strokeOpacity={1 - i * 0.16} />
        ))}
      </svg>

      {step === 0 ? (
        <div key="s0" className="relative z-10 flex flex-1 flex-col items-center justify-center text-center animate-fade-up">
          <div className="relative mb-8 grid size-36 place-items-center">
            <span className="absolute inset-0 rounded-full bg-accent/20 blur-2xl" aria-hidden />
            <span className="absolute inset-0 rounded-full border border-accent/30 cq-pulse-ring" aria-hidden />
            <LogoMark className="relative size-28 animate-float" />
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-fg">
            Cyber<span className="text-gradient">Qorgau</span>
          </h1>
          <p className="mt-2 text-sm font-bold uppercase tracking-[0.18em] text-accent-ink">{d.common.tagline}</p>
          <p className="mt-4 max-w-xs leading-relaxed text-muted">{d.onboarding.slide1Text}</p>
          <button
            type="button"
            onClick={() => setStep(1)}
            aria-label={d.common.next}
            className="mt-12 grid size-16 place-items-center rounded-full bg-fg text-bg shadow-2xl transition hover:scale-105 active:scale-95"
          >
            <ArrowRight className="size-7" />
          </button>
        </div>
      ) : (
        <div key="s1" className="relative z-10 flex flex-1 flex-col justify-center py-8 animate-fade-up">
          <h1 className="text-3xl font-extrabold tracking-tight text-fg">{d.onboarding.slide2Title}</h1>
          <p className="mt-2 leading-relaxed text-muted">{d.onboarding.slide2Text}</p>
          <div className="glass mt-6 divide-y divide-line rounded-3xl px-5 py-2">
            <div className="flex gap-3">
              <Database className="mt-4 size-5 shrink-0 text-accent-ink" />
              <div className="flex-1">
                <Toggle checked={consent} onChange={setConsent} label={d.onboarding.consentLabel} hint={d.onboarding.consentHint} />
              </div>
            </div>
            <div className="flex gap-3">
              <History className="mt-4 size-5 shrink-0 text-accent-ink" />
              <div className="flex-1">
                <Toggle checked={history} onChange={setHistory} label={d.onboarding.historyLabel} hint={d.onboarding.historyHint} />
              </div>
            </div>
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={finish} icon={<ArrowRight className="size-5" />}>
            {d.onboarding.begin}
          </Button>
          <button type="button" onClick={() => setStep(0)} className="mt-3 text-sm font-semibold text-muted hover:text-fg">
            {d.common.back}
          </button>
        </div>
      )}
    </div>
  );
}
