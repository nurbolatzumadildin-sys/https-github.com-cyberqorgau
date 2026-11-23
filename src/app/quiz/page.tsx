"use client";

import { ArrowRight, CircleCheck, CircleX, RotateCw, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/components/ui/cn";
import { QUIZ } from "@/data/quiz";
import { getProgress, saveQuizScore } from "@/lib/progress";
import { useApp } from "@/store/AppProvider";

type Phase = "intro" | "play" | "done";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function QuizPage() {
  const { d, t, locale } = useApp();
  const [phase, setPhase] = useState<Phase>("intro");
  const [order, setOrder] = useState(QUIZ);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [best, setBest] = useState<{ score: number; total: number } | undefined>();

  useEffect(() => setBest(getProgress().quizBest), [phase]);

  const score = useMemo(() => answers.filter((a, i) => a === order[i]?.correct).length, [answers, order]);
  const q = order[idx];
  const total = order.length;

  const start = () => {
    setOrder(shuffle(QUIZ));
    setIdx(0);
    setPicked(null);
    setAnswers([]);
    setPhase("play");
  };

  const choose = (oi: number) => {
    if (picked !== null) return;
    setPicked(oi);
    setAnswers((a) => [...a, oi]);
  };

  const next = () => {
    if (idx + 1 >= total) {
      saveQuizScore(score, total);
      setPhase("done");
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
  };

  const ratio = score / total;
  const grade = ratio >= 0.9 ? "excellent" : ratio >= 0.7 ? "good" : ratio >= 0.5 ? "fair" : "poor";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={d.quiz.title} subtitle={t(d.quiz.subtitle, { n: QUIZ.length })} icon={<Trophy className="size-6" />} />

      {phase === "intro" && (
        <Card className="text-center">
          <Trophy className="mx-auto size-14 text-accent-ink" />
          {best && <p className="mt-4 font-semibold text-fg-2">{t(d.quiz.best, { n: best.score, total: best.total })}</p>}
          <Button size="lg" className="mt-6" onClick={start} icon={<ArrowRight className="size-5" />}>
            {d.quiz.start}
          </Button>
        </Card>
      )}

      {phase === "play" && q && (
        <Card key={q.id} className="animate-fade-up">
          <div className="mb-4 flex items-center justify-between text-sm font-bold text-muted">
            <span>{t(d.quiz.question, { n: idx + 1, total })}</span>
            <span className="tabular-nums text-accent-ink">
              {score} ✓
            </span>
          </div>
          <div className="mb-5 h-1.5 rounded-full bg-line-strong">
            <div className="h-1.5 rounded-full bg-accent-gradient transition-all" style={{ width: `${((idx + (picked !== null ? 1 : 0)) / total) * 100}%` }} />
          </div>
          <h2 className="text-lg font-bold leading-snug text-fg break-url">{q.content[locale].q}</h2>
          <div className="mt-4 space-y-2.5">
            {q.content[locale].options.map((opt, oi) => {
              const isCorrect = oi === q.correct;
              const isPicked = oi === picked;
              return (
                <button
                  key={oi}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => choose(oi)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] transition",
                    picked === null && "border-line bg-input/50 hover:border-accent/50",
                    picked !== null && isCorrect && "border-safe/50 bg-safe/12",
                    picked !== null && isPicked && !isCorrect && "border-danger/50 bg-danger/12",
                    picked !== null && !isPicked && !isCorrect && "border-line opacity-60",
                  )}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-card text-sm font-extrabold text-fg-2">{String.fromCharCode(65 + oi)}</span>
                  <span className="flex-1 text-fg break-url">{opt}</span>
                  {picked !== null && isCorrect && <CircleCheck className="size-5 text-safe-ink" />}
                  {picked !== null && isPicked && !isCorrect && <CircleX className="size-5 text-danger-ink" />}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className="mt-5 animate-fade-up">
              <p className={cn("font-bold", picked === q.correct ? "text-safe-ink" : "text-danger-ink")}>{picked === q.correct ? d.quiz.correct : d.quiz.wrong}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{q.content[locale].explain}</p>
              <Button className="mt-4" onClick={next} icon={<ArrowRight className="size-4" />}>
                {idx + 1 >= total ? d.quiz.finish : d.quiz.next}
              </Button>
            </div>
          )}
        </Card>
      )}

      {phase === "done" && (
        <div className="space-y-5">
          <Card className="text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-muted">{d.quiz.score}</p>
            <p className="mt-2 text-6xl font-extrabold tracking-tight text-gradient tabular-nums">
              {score}/{total}
            </p>
            <p className="mt-3 font-semibold text-fg-2">{d.quiz.grades[grade]}</p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <Button onClick={start} icon={<RotateCw className="size-4" />}>
                {d.quiz.restart}
              </Button>
              <Link href="/academy" className="glass inline-flex h-11 items-center justify-center rounded-2xl px-5 font-semibold text-fg">
                {d.academy.allLessons}
              </Link>
            </div>
          </Card>
          <Card>
            <h2 className="mb-3 font-bold text-fg">{d.quiz.review}</h2>
            <ol className="space-y-3">
              {order.map((qq, i) => {
                const ok = answers[i] === qq.correct;
                return (
                  <li key={qq.id} className="flex gap-3 text-sm">
                    {ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-safe-ink" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-danger-ink" />}
                    <span>
                      <span className="font-semibold text-fg break-url">{qq.content[locale].q}</span>
                      <span className="mt-0.5 block text-muted">→ {qq.content[locale].options[qq.correct]}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      )}
    </div>
  );
}
