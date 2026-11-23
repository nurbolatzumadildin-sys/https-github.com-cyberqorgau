import { describe, expect, it } from "vitest";
import { LESSONS } from "@/data/academy";
import { QUIZ } from "@/data/quiz";
import { kk } from "@/lib/i18n/kk";
import { ru } from "@/lib/i18n/ru";

type Tree = { [k: string]: unknown };

function leaves(obj: unknown, prefix = ""): Array<[string, unknown]> {
  if (Array.isArray(obj)) return obj.flatMap((v, i) => leaves(v, `${prefix}[${i}]`));
  if (obj && typeof obj === "object") return Object.entries(obj as Tree).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
  return [[prefix, obj]];
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("Локализация kk / ru", () => {
  const ruLeaves = new Map(leaves(ru));
  const kkLeaves = new Map(leaves(kk));

  it("одинаковый набор ключей", () => {
    expect([...kkLeaves.keys()].sort()).toEqual([...ruLeaves.keys()].sort());
  });

  it("нет пустых строк", () => {
    for (const [k, v] of [...ruLeaves, ...kkLeaves]) {
      expect(typeof v, k).toBe("string");
      expect(String(v).trim().length, k).toBeGreaterThan(0);
    }
  });

  it("одинаковые параметры подстановки {…} в переводах", () => {
    for (const [k, v] of ruLeaves) expect(placeholders(String(kkLeaves.get(k))), k).toEqual(placeholders(String(v)));
  });

  it("казахский словарь действительно на казахском (не копия русского)", () => {
    let same = 0;
    let total = 0;
    for (const [k, v] of ruLeaves) {
      if (String(v).length < 12) continue;
      total++;
      if (kkLeaves.get(k) === v) same++;
    }
    expect(same / total).toBeLessThan(0.08);
    expect(leaves(kk).some(([, v]) => /[әғқңөұүһі]/i.test(String(v)))).toBe(true);
  });
});

describe("Cyber Academy: полнота материалов", () => {
  it("8 обязательных разделов", () => {
    expect(LESSONS.map((l) => l.slug)).toEqual([
      "phishing",
      "fraud",
      "passwords",
      "fake-sites",
      "qr-codes",
      "social-engineering",
      "social-media",
      "personal-data",
    ]);
  });

  it.each(LESSONS.map((l) => [l.slug, l] as const))("%s: объяснение, примеры, советы и мини-тест на двух языках", (_slug, lesson) => {
    for (const loc of ["kk", "ru"] as const) {
      const c = lesson.content[loc];
      expect(c.title.length).toBeGreaterThan(2);
      expect(c.explanation.length).toBeGreaterThanOrEqual(2);
      expect(c.examples.length).toBeGreaterThanOrEqual(3);
      expect(c.tips.length).toBeGreaterThanOrEqual(5);
      expect(c.test.length).toBeGreaterThanOrEqual(3);
      for (const q of c.test) {
        expect(q.correct).toBeGreaterThanOrEqual(0);
        expect(q.correct).toBeLessThan(q.options.length);
        expect(q.explain.length).toBeGreaterThan(10);
      }
    }
    // правильные ответы совпадают в обоих языках
    expect(lesson.content.kk.test.map((q) => q.correct)).toEqual(lesson.content.ru.test.map((q) => q.correct));
    expect(lesson.content.kk.test.map((q) => q.options.length)).toEqual(lesson.content.ru.test.map((q) => q.options.length));
  });

  it("викторина: корректные индексы ответов и оба языка", () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(10);
    for (const q of QUIZ) {
      expect(q.content.kk.options.length).toBe(q.content.ru.options.length);
      expect(q.correct).toBeLessThan(q.content.ru.options.length);
    }
  });
});
