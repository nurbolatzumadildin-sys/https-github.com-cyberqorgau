/**
 * Клиентская часть проверки: запрос к /api/check, обработка ошибок и
 * сохранение результата согласно настройкам приватности.
 */
import type { Dictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n";
import type { ApiError, ApiErrorCode, CheckResult, PrivacyMode, UrlErrorCode } from "@/lib/types";
import { addToHistory } from "@/services/historyService";
import { recordLocalStat } from "@/services/localStatsService";
import { saveSessionResult } from "@/store/scanSession";

export type RunError =
  | { kind: "url"; code: UrlErrorCode | "PRIVATE_ADDRESS" }
  | { kind: "api"; code: ApiErrorCode; retryAfter?: number }
  | { kind: "network" };

export type RunOutcome = { ok: true; result: CheckResult } | { ok: false; error: RunError };

export async function requestCheck(url: string, consent: boolean, privacyMode: PrivacyMode, signal?: AbortSignal): Promise<RunOutcome> {
  let res: Response;
  try {
    res = await fetch("/api/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, consent, privacyMode }),
      signal,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    return { ok: false, error: { kind: "network" } };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    return { ok: false, error: { kind: "api", code: "INTERNAL" } };
  }
  if (!res.ok) {
    const err = (body as ApiError)?.error;
    if (err?.code === "INVALID_URL" && err.reason) return { ok: false, error: { kind: "url", code: err.reason as UrlErrorCode } };
    return { ok: false, error: { kind: "api", code: err?.code ?? "INTERNAL", retryAfter: err?.retryAfter } };
  }
  const result = body as CheckResult;
  if (!result || result.version !== 1 || typeof result.id !== "string") return { ok: false, error: { kind: "api", code: "INTERNAL" } };
  return { ok: true, result };
}

/** Сохраняет результат: в сессию всегда, в историю — только если она включена. */
export function persistResult(result: CheckResult, historyEnabled: boolean) {
  saveSessionResult(result);
  if (historyEnabled) addToHistory(result);
  recordLocalStat(result);
}

export function runErrorMessage(d: Dictionary, e: RunError): string {
  if (e.kind === "network") return d.apiErrors.NETWORK;
  if (e.kind === "url") return d.urlErrors[e.code] ?? d.urlErrors.INVALID_URL;
  const tpl = d.apiErrors[e.code] ?? d.apiErrors.INTERNAL;
  return fmt(tpl, { sec: e.retryAfter ?? 30 });
}
