/**
 * Передача адреса между страницами и хранение результатов текущей сессии.
 * Адрес НЕ передаётся через строку URL (?url=...), чтобы он не оседал в истории
 * браузера и журналах хостинга. Используется sessionStorage.
 */
import type { CheckResult } from "@/lib/types";
import { readJson, removeKey, writeJson } from "@/lib/storage";
import { getHistoryEntry } from "@/services/historyService";

const PENDING = "cq_pending";
const RESULTS = "cq_results";
const MAX_SESSION_RESULTS = 20;

export interface PendingCheck {
  url: string;
  origin: "home" | "qr" | "history" | "result" | "check";
  at: number;
}

export function setPendingCheck(url: string, origin: PendingCheck["origin"]) {
  writeJson(PENDING, { url, origin, at: Date.now() } satisfies PendingCheck, "session");
}

/** Забирает адрес (одноразово). Устаревшие (>2 мин) игнорируются. */
export function takePendingCheck(): PendingCheck | null {
  const p = readJson<PendingCheck | null>(PENDING, null, "session");
  removeKey(PENDING, "session");
  if (!p || typeof p.url !== "string" || Date.now() - p.at > 120_000) return null;
  return p;
}

export function saveSessionResult(r: CheckResult) {
  const items = readJson<CheckResult[]>(RESULTS, [], "session").filter((x) => x.id !== r.id);
  items.unshift(r);
  writeJson(RESULTS, items.slice(0, MAX_SESSION_RESULTS), "session");
}

export function findResult(id: string): CheckResult | null {
  const fromSession = readJson<CheckResult[]>(RESULTS, [], "session").find((x) => x.id === id);
  if (fromSession) return fromSession;
  return getHistoryEntry(id)?.result ?? null;
}
