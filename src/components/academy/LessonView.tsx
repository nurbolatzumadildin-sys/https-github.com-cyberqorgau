"use client";

import { ArrowLeft, ArrowRight, BookOpen, CircleCheck, Lightbulb, ListChecks } from "lucide-react";
import Link from "next/link";
import { Card, SectionTitle } from "@/components/ui/primitives";
import { getLesson, LESSONS } from "@/data/academy";
import { useApp } from "@/store/AppProvider";
import { Illustration } from "./Illustration";
import { LESSON_ICONS } from "./LessonIcon";
import { MiniTest } from "./MiniTest";

export function LessonView({ slug }: { slug: string }) {
  const { d, locale } = useApp();
  const lesson = getLesson(slug)!;
  const c = lesson.content[locale];
  const Icon = LESSON_ICONS[lesson.icon];
  const idx = LESSONS.findIndex((l) => l.slug === slug);
  const next = LESSONS[idx + 1];

  return (
    <article className="mx-auto max-w-4xl space-y-6">
      <Link href="/academy" className="inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-muted hover:text-fg">
        <ArrowLeft className="size-4" />
        {d.academy.allLessons}
      </Link>
      <header className="glass relative overflow-hidden rounded-[32px] p-6 sm:p-8 animate-fade-up">
        <div className="pointer-events-none absolute -right-10 -top-16 size-64 rounded-full blur-3xl" style={{ background: `color-mix(in oklab, ${lesson.color} 25%, transparent)` }} aria-hidden />
        <div className="relative flex items-start gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${lesson.color} 20%, transparent)`, color: lesson.color }}>
            <Icon className="size-7" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
              {d.academy.title} · {idx + 1}/{LESSONS.length}
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-fg">{c.title}</h1>
            <p className="mt-2 leading-relaxed text-muted">{c.summary}</p>
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <SectionTitle>
            <span className="inline-flex items-center gap-2">
              <BookOpen className="size-5 text-accent-ink" />
              {d.academy.explanation}
            </span>
          </SectionTitle>
          <div className="space-y-3 leading-relaxed text-fg-2">
            {c.explanation.map((p) => (
              <p key={p.slice(0, 24)}>{p}</p>
            ))}
          </div>
        </Card>
        <Card>
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">{d.academy.illustration}</p>
          <Illustration slug={lesson.slug} locale={locale} />
        </Card>
      </div>

      <Card>
        <SectionTitle>{d.academy.examples}</SectionTitle>
        <ul className="grid gap-3 md:grid-cols-3">
          {c.examples.map((e) => (
            <li key={e.title} className="rounded-2xl border border-line bg-input/50 p-4">
              <p className="font-bold text-fg">{e.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted break-url">{e.text}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <Lightbulb className="size-5 text-accent-ink" />
            {d.academy.tips}
          </span>
        </SectionTitle>
        <ul className="space-y-2.5">
          {c.tips.map((tip) => (
            <li key={tip} className="flex gap-3 text-fg-2">
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-safe-ink" />
              <span className="leading-relaxed">{tip}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <ListChecks className="size-5 text-accent-ink" />
            {d.academy.miniTest}
          </span>
        </SectionTitle>
        <MiniTest key={`${slug}-${locale}`} slug={slug} questions={c.test} />
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Link href="/academy" className="glass inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-5 font-semibold text-fg">
          <ArrowLeft className="size-4" />
          {d.academy.allLessons}
        </Link>
        {next ? (
          <Link href={`/academy/${next.slug}`} className="bg-accent-gradient inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-5 font-bold text-on-accent">
            {d.academy.nextLesson}: {next.content[locale].title}
            <ArrowRight className="size-4" />
          </Link>
        ) : (
          <Link href="/quiz" className="bg-accent-gradient inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-5 font-bold text-on-accent">
            {d.academy.quizCta}
            <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </article>
  );
}
