import type { FindingId, Locale, RecommendationId, SourceErrorCode, SourceStatus, ThreatCategory, UnverifiedReason, Verdict } from "@/lib/types";
import { kk } from "./kk";
import { ru, type Dictionary } from "./ru";

export type { Dictionary };
export const dictionaries: Record<Locale, Dictionary> = { kk, ru };
export const DEFAULT_LOCALE: Locale = "kk";
export const LOCALE_COOKIE = "cq_locale";
export const THEME_COOKIE = "cq_theme";

export function isLocale(v: unknown): v is Locale {
  return v === "kk" || v === "ru";
}

/** Подстановка параметров: fmt("Найдено {n}", { n: 3 }). */
export function fmt(template: string, params?: Record<string, string | number | undefined>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] !== undefined && params[k] !== "" ? String(params[k]) : m === "{dateAdded}" ? "—" : m));
}

// ── Проверки полноты словарей на этапе компиляции ───────────────────────────
// Если в типах появится новый код находки/рекомендации/статуса без перевода —
// сборка упадёт.
type Complete<K extends string, V> = Record<K, V>;
const _findings: Complete<FindingId, { title: string; detail: string }> = ru.findings;
const _recs: Complete<RecommendationId, string> = ru.recommendations;
const _verdicts: Complete<Verdict, string> = ru.verdict;
const _cats: Complete<ThreatCategory, string> = ru.categories;
const _reasons: Complete<UnverifiedReason, string> = ru.unverifiedReason;
const _statuses: Complete<SourceStatus, string> = ru.sources.status;
const _errors: Complete<SourceErrorCode, string> = ru.sources.errors;
void [_findings, _recs, _verdicts, _cats, _reasons, _statuses, _errors];
