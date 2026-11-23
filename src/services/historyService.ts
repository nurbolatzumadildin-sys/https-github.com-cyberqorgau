/**
 * historyService — история проверок. Хранится ТОЛЬКО на устройстве пользователя
 * (localStorage) и ТОЛЬКО если пользователь включил историю в настройках.
 * На сервер история не отправляется.
 */
import type { CheckResult, RiskLevel, SourceId, Verdict } from "@/lib/types";
import { readJson, removeKey, writeJson } from "@/lib/storage";

const KEY = "cq_history_v1";
export const HISTORY_MAX = 200;
export const HISTORY_EVENT = "cq:history";

export interface HistoryEntry {
  id: string;
  url: string;
  displayUrl: string;
  hostname: string;
  checkedAt: string;
  verdict: Verdict;
  riskLevel: RiskLevel;
  score: number;
  sourcesOk: SourceId[];
  result: CheckResult;
}

function emit() {
  try {
    window.dispatchEvent(new Event(HISTORY_EVENT));
  } catch {
    /* ignore */
  }
}

export function listHistory(): HistoryEntry[] {
  const items = readJson<HistoryEntry[]>(KEY, []);
  return Array.isArray(items) ? items.filter((e) => e && typeof e.id === "string" && e.result?.version === 1) : [];
}

export function toEntry(r: CheckResult): HistoryEntry {
  return {
    id: r.id,
    url: r.url,
    displayUrl: r.displayUrl,
    hostname: r.hostname,
    checkedAt: r.checkedAt,
    verdict: r.verdict,
    riskLevel: r.riskLevel,
    score: r.score,
    sourcesOk: r.sources.filter((s) => s.status === "ok").map((s) => s.source),
    result: r,
  };
}

export function addToHistory(r: CheckResult): void {
  const items = listHistory().filter((e) => e.id !== r.id);
  items.unshift(toEntry(r));
  writeJson(KEY, items.slice(0, HISTORY_MAX));
  emit();
}

export function getHistoryEntry(id: string): HistoryEntry | undefined {
  return listHistory().find((e) => e.id === id);
}

export function removeFromHistory(id: string): void {
  writeJson(
    KEY,
    listHistory().filter((e) => e.id !== id),
  );
  emit();
}

export function clearHistory(): void {
  removeKey(KEY);
  emit();
}

export type HistorySort = "new" | "old" | "riskHigh" | "riskLow";

export function queryHistory(
  items: HistoryEntry[],
  opts: { search?: string; verdict?: Verdict | "all"; sort?: HistorySort },
): HistoryEntry[] {
  const q = (opts.search ?? "").trim().toLowerCase();
  let out = items;
  if (q) out = out.filter((e) => e.url.toLowerCase().includes(q) || e.displayUrl.toLowerCase().includes(q));
  if (opts.verdict && opts.verdict !== "all") out = out.filter((e) => e.verdict === opts.verdict);
  const sorted = [...out];
  switch (opts.sort ?? "new") {
    case "old":
      sorted.sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));
      break;
    case "riskHigh":
      sorted.sort((a, b) => b.score - a.score || b.checkedAt.localeCompare(a.checkedAt));
      break;
    case "riskLow":
      sorted.sort((a, b) => a.score - b.score || b.checkedAt.localeCompare(a.checkedAt));
      break;
    default:
      sorted.sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
  }
  return sorted;
}
