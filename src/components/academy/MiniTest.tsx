"use client";

import { CircleCheck, CircleX, RotateCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/components/ui/cn";
import type { TestQuestion } from "@/data/academy";
import { saveLessonScore } from "@/lib/progress";
import { useApp } from "@/store/AppProvider";

export function MiniTest({ slug, questions }: { slug: string; questions: TestQuestion[] }) {
  const { d, t } = useApp();
  const [answers, setAnswers] = useState<Array<number | null>>(() => questions.map(() => null));
  const [checked, setChecked] = useState(false);
  const score = answers.filter((a, i) => a === questions[i].correct).length;

  const submit = () => {
    setChecked(true);
    saveLessonScore(slug, score, questions.length);
  };

  return (
    <div className="space-y-5">
      {questions.map((q, qi) => (
        <fieldset key={qi} className="rounded-2xl border border-line bg-input/50 p-4">
          <legend className="sr-only">{q.q}</legend>
          <p className="mb-3 font-semibold text-fg">
            {qi + 1}. {q.q}
          </p>
          <div className="space-y-2">
            {q.options.map((opt, oi) => {
              const selected = answers[qi] === oi;
              const isCorrect = q.correct === oi;
              return (
                <label
                  key={oi}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition",
                    !checked && selected && "border-accent/60 bg-accent/10",
                    !checked && !selected && "border-line hover:border-line-strong",
                    checked && isCorrect && "border-safe/50 bg-safe/12",
                    checked && selected && !isCorrect && "border-danger/50 bg-danger/12",
                    checked && !selected && !isCorrect && "border-line opacity-70",
                  )}
                >
                  <input
                    type="radio"
                    name={`${slug}-q${qi}`}
                    className="size-4 accent-[var(--cq-accent)]"
                    checked={selected}
                    disabled={checked}
                    onChange={() => setAnswers((a) => a.map((x, i) => (i === qi ? oi : x)))}
                  />
                  <span className="flex-1 text-fg-2 break-url">{opt}</span>
                  {checked && isCorrect && <CircleCheck className="size-4 text-safe-ink" />}
                  {checked && selected && !isCorrect && <CircleX className="size-4 text-danger-ink" />}
                </label>
              );
            })}
          </div>
          {checked && <p className="mt-3 text-sm leading-relaxed text-muted">{q.explain}</p>}
        </fieldset>
      ))}
      {checked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-4">
          <p className="font-bold text-fg">{t(d.academy.result, { n: score, total: questions.length })}</p>
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCw className="size-4" />}
            onClick={() => {
              setAnswers(questions.map(() => null));
              setChecked(false);
            }}
          >
            {d.academy.retake}
          </Button>
        </div>
      ) : (
        <Button onClick={submit} disabled={answers.some((a) => a === null)}>
          {d.academy.checkAnswers}
        </Button>
      )}
    </div>
  );
}
