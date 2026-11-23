"use client";

import { CircleCheck, Clock, GraduationCap, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LESSON_ICONS } from "@/components/academy/LessonIcon";
import { PageHeader } from "@/components/ui/primitives";
import { LESSONS } from "@/data/academy";
import { getProgress } from "@/lib/progress";
import { useApp } from "@/store/AppProvider";

export default function AcademyPage() {
  const { d, t, locale } = useApp();
  const [done, setDone] = useState<Record<string, { best: number; total: number }>>({});
  useEffect(() => setDone(getProgress().lessons), []);

  return (
    <div>
      <PageHeader title={d.academy.title} subtitle={d.academy.subtitle} icon={<GraduationCap className="size-6" />} />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {LESSONS.map((l, i) => {
          const c = l.content[locale];
          const Icon = LESSON_ICONS[l.icon];
          const p = done[l.slug];
          return (
            <li key={l.slug} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
              <Link href={`/academy/${l.slug}`} className="glass group flex h-full flex-col rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-line-strong">
                <div className="flex items-start justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${l.color} 18%, transparent)`, color: l.color }}>
                    <Icon className="size-6" />
                  </span>
                  <span className="text-xs font-extrabold text-muted">0{i + 1}</span>
                </div>
                <h2 className="mt-4 text-lg font-bold text-fg">{c.title}</h2>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{c.summary}</p>
                <div className="mt-4 flex items-center justify-between text-xs font-semibold text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" />
                    {t(d.academy.minutes, { n: l.minutes })}
                  </span>
                  {p && (
                    <span className="inline-flex items-center gap-1 text-safe-ink">
                      <CircleCheck className="size-3.5" />
                      {d.academy.completed} · {p.best}/{p.total}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/quiz" className="mt-6 flex items-center gap-4 rounded-3xl bg-accent-gradient p-5 text-on-accent glow-accent transition hover:brightness-110">
        <Trophy className="size-8 shrink-0" />
        <span>
          <span className="block text-lg font-extrabold">{d.nav.quiz}</span>
          <span className="block text-sm font-semibold opacity-80">{d.academy.quizCta}</span>
        </span>
      </Link>
    </div>
  );
}
