"use client";

import { CalendarDays, ChevronRight, Clock, GraduationCap, Lightbulb, ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import Link from "next/link";
import { useDeviceStats } from "@/hooks/useData";
import { useApp } from "@/store/AppProvider";
import { Card, SectionTitle } from "@/components/ui/primitives";
import { StatsGauge } from "./StatsGauge";

export function HomeDashboard() {
  const { d } = useApp();
  const stats = useDeviceStats(30);
  const counts = stats ?? { dangerous: 0, suspicious: 0, low: 0, unverified: 0, total: 0, today: 0, week: 0, month: 0 };

  const tiles = [
    { key: "dangerous" as const, label: d.home.dangerous, Icon: ShieldX, cls: "text-danger-ink bg-danger/14 border-danger/25" },
    { key: "suspicious" as const, label: d.home.suspicious, Icon: ShieldAlert, cls: "text-warning-ink bg-warning/14 border-warning/25" },
    { key: "low" as const, label: d.home.low, Icon: ShieldCheck, cls: "text-safe-ink bg-safe/14 border-safe/25" },
  ];
  const rows = [
    { label: d.home.today, value: counts.today, Icon: Clock },
    { label: d.home.week, value: counts.week, Icon: CalendarDays },
    { label: d.home.month, value: counts.month, Icon: CalendarDays },
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <Card className="relative overflow-hidden">
        <SectionTitle
          action={
            <Link href="/stats" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline">
              {d.common.seeAll}
              <ChevronRight className="size-4" />
            </Link>
          }
        >
          {d.nav.stats}
        </SectionTitle>
        <StatsGauge counts={counts} total={counts.total} label={d.home.totalChecked} sublabel={d.home.onDevice} />
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {tiles.map(({ key, label, Icon, cls }) => (
            <div key={key} className={`rounded-2xl border p-3 ${cls}`}>
              <div className="flex items-center justify-between">
                <Icon className="size-5" />
                <span className="text-xl font-extrabold tabular-nums text-fg">{counts[key]}</span>
              </div>
              <p className="mt-2 text-[11px] font-bold leading-tight sm:text-xs">{label}</p>
            </div>
          ))}
        </div>
        {stats && stats.total === 0 && <p className="mt-4 text-center text-sm text-muted">{d.home.emptyStats}</p>}
      </Card>

      <div className="grid gap-5">
        <Card>
          <SectionTitle>{d.home.summary}</SectionTitle>
          <ul className="space-y-2.5">
            {rows.map(({ label, value, Icon }) => (
              <li key={label} className="flex items-center gap-3 rounded-2xl border border-line bg-input/60 px-3 py-3">
                <span className="grid size-10 place-items-center rounded-xl bg-card text-fg-2">
                  <Icon className="size-[18px]" />
                </span>
                <span className="flex-1 text-[15px] font-semibold text-fg">{label}</span>
                <span className="text-base font-extrabold tabular-nums text-accent-ink">
                  {value} <span className="text-xs font-semibold text-muted">{d.common.links}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Link href="/academy" className="glass group relative block overflow-hidden rounded-3xl p-5 transition hover:border-accent/40 sm:p-6">
          <div className="absolute -right-8 -top-10 size-40 rounded-full bg-accent/20 blur-3xl" aria-hidden />
          <div className="relative flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-gradient text-on-accent">
              <GraduationCap className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-lg font-bold text-fg">{d.home.academyTitle}</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted">{d.home.academyText}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-accent-ink">
                {d.home.academyCta}
                <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
              </span>
            </span>
          </div>
        </Link>
      </div>

      <section className="min-w-0 lg:col-span-2">
        <SectionTitle>{d.home.tipsTitle}</SectionTitle>
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-3">
          {d.tips.map((tip, i) => (
            <li key={tip.title} className="glass w-[78%] shrink-0 snap-start rounded-3xl p-5 sm:w-auto">
              <div className="mb-3 flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-accent/12 text-accent-ink">
                  <Lightbulb className="size-[18px]" />
                </span>
                <span className="text-xs font-bold text-muted">#{i + 1}</span>
              </div>
              <h3 className="font-bold text-fg">{tip.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{tip.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
