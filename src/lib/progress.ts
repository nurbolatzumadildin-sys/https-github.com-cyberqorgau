/** Прогресс обучения: лучшие результаты мини-тестов и викторины (только на устройстве). */
import { readJson, writeJson } from "@/lib/storage";

const KEY = "cq_academy_v1";

interface Progress {
  lessons: Record<string, { best: number; total: number }>;
  quizBest?: { score: number; total: number };
}

export function getProgress(): Progress {
  const p = readJson<Progress>(KEY, { lessons: {} });
  return p && typeof p === "object" && p.lessons ? p : { lessons: {} };
}

export function saveLessonScore(slug: string, score: number, total: number) {
  const p = getProgress();
  const prev = p.lessons[slug];
  if (!prev || score > prev.best) p.lessons[slug] = { best: score, total };
  writeJson(KEY, p);
}

export function saveQuizScore(score: number, total: number) {
  const p = getProgress();
  if (!p.quizBest || score > p.quizBest.score) p.quizBest = { score, total };
  writeJson(KEY, p);
}
