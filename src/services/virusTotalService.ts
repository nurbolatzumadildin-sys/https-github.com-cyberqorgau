import "server-only";
import { TtlCache } from "@/server/cache";
import { getConfig, virusTotalUsable, type ServerConfig } from "@/server/env";
import { errorCodeFromException, errorCodeFromStatus, safeFetch, sha256Hex, type FetchLike } from "@/server/http";
import { log } from "@/server/logger";
import { rateLimitMulti } from "@/server/rateLimiter";
import type { SourceErrorCode, SourceResult, VirusTotalDetails, VirusTotalStats } from "@/lib/types";

/**
 * virusTotalService — адаптер VirusTotal API v3 (URL report / URL scan / analysis).
 * Документация: https://docs.virustotal.com/reference/overview
 *
 * ЛИЦЕНЗИЯ: Public API нельзя использовать в коммерческих продуктах. Поэтому
 * интеграция выключена по умолчанию и работает только при
 * VIRUSTOTAL_ENABLED=true И VIRUSTOTAL_LICENSE_CONFIRMED=true.
 *
 * Порядок работы:
 * 1. При обычной проверке запрашивается только СУЩЕСТВУЮЩИЙ отчёт (GET /urls/{id}).
 * 2. Новая отправка URL (POST /urls) — только отдельным действием пользователя,
 *    с его согласием и при VIRUSTOTAL_ALLOW_SUBMIT=true.
 * 3. Соблюдаются лимиты (по умолчанию 4/мин и 500/сутки — лимиты Public API).
 */
export const VT_BASE = "https://www.virustotal.com/api/v3";

const TTL_MS = 30 * 60_000;
const cache = new TtlCache<SourceResult>(1000);

export function clearVirusTotalCache() {
  cache.clear();
}

/** Идентификатор URL в VirusTotal: base64url без выравнивания. */
export function vtUrlId(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const VT_ANALYSIS_ID = /^[A-Za-z0-9_=-]{10,200}$/;

const base = (): Pick<SourceResult, "source" | "coverage"> => ({ source: "virustotal", coverage: ["phishing", "malware"] });

async function consumeQuota(c: ServerConfig): Promise<boolean> {
  const res = await rateLimitMulti("vt:global", [
    { name: "min", limit: c.virusTotal.perMinute, windowMs: 60_000 },
    { name: "day", limit: c.virusTotal.perDay, windowMs: 86_400_000 },
  ]);
  return res.allowed;
}

function statsFrom(raw: unknown): VirusTotalStats | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const n = (k: string) => (typeof r[k] === "number" ? (r[k] as number) : 0);
  return { malicious: n("malicious"), suspicious: n("suspicious"), harmless: n("harmless"), undetected: n("undetected"), timeout: n("timeout") };
}

function vtErrorCode(status: number, body: unknown): SourceErrorCode {
  const code = (body as { error?: { code?: string } })?.error?.code ?? "";
  if (status === 429 || code === "QuotaExceededError" || code === "TooManyRequestsError") return "QUOTA";
  if (code === "WrongCredentialsError" || code === "AuthenticationRequiredError" || code === "ForbiddenError") return "AUTH";
  return errorCodeFromStatus(status);
}

export async function checkVirusTotal(
  url: string,
  opts: { timeoutMs: number; fetchImpl?: FetchLike; config?: ServerConfig },
): Promise<SourceResult> {
  const c = opts.config ?? getConfig();
  if (!c.virusTotal.key) return { ...base(), status: "not_configured", matched: false, threats: [] };
  if (!virusTotalUsable(c)) return { ...base(), status: "disabled", matched: false, threats: [] };

  const cacheKey = await sha256Hex(url);
  const cached = cache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  if (!(await consumeQuota(c))) {
    return { ...base(), status: "skipped_rate_limit", matched: false, threats: [] };
  }

  const started = Date.now();
  let res: Response;
  try {
    res = await safeFetch(
      `${VT_BASE}/urls/${vtUrlId(url)}`,
      { method: "GET", headers: { "x-apikey": c.virusTotal.key, Accept: "application/json" }, timeoutMs: opts.timeoutMs },
      opts.fetchImpl,
    );
  } catch (err) {
    const code = errorCodeFromException(err);
    log.warn("source.error", { source: "virustotal", code });
    return { ...base(), status: "error", matched: false, threats: [], error: { code }, durationMs: Date.now() - started };
  }
  const durationMs = Date.now() - started;
  const submitAllowed = c.virusTotal.allowSubmit;

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (res.status === 404) {
    const result: SourceResult = {
      ...base(),
      status: "ok",
      matched: false,
      threats: [],
      details: { kind: "virustotal", found: false, submitAllowed },
      durationMs,
    };
    cache.set(cacheKey, result, 5 * 60_000);
    return result;
  }
  if (!res.ok) {
    const code = vtErrorCode(res.status, body);
    log.warn("source.error", { source: "virustotal", httpStatus: res.status, code });
    return { ...base(), status: "error", matched: false, threats: [], error: { code, httpStatus: res.status }, durationMs };
  }

  const data = (body as { data?: { id?: string; attributes?: Record<string, unknown> } })?.data;
  if (!data?.attributes) {
    return { ...base(), status: "error", matched: false, threats: [], error: { code: "BAD_RESPONSE" }, durationMs };
  }
  const stats = statsFrom(data.attributes.last_analysis_stats);
  const lastDate = typeof data.attributes.last_analysis_date === "number" ? new Date(data.attributes.last_analysis_date * 1000).toISOString() : undefined;
  const details: VirusTotalDetails = {
    kind: "virustotal",
    found: true,
    stats,
    lastAnalysisDate: lastDate,
    reputation: typeof data.attributes.reputation === "number" ? data.attributes.reputation : undefined,
    permalink: data.id && /^[a-f0-9]{64}$/.test(data.id) ? `https://www.virustotal.com/gui/url/${data.id}` : undefined,
    submitAllowed,
  };
  const matched = (stats?.malicious ?? 0) >= c.virusTotal.maliciousThreshold;
  const result: SourceResult = {
    ...base(),
    status: "ok",
    matched,
    threats: matched ? ["malicious"] : [],
    details,
    durationMs,
  };
  cache.set(cacheKey, result, TTL_MS);
  log.info("source.ok", { source: "virustotal", durationMs, status: matched ? "match" : "clean" });
  return result;
}

export type VtSubmitResult = { ok: true; analysisId: string } | { ok: false; code: SourceErrorCode | "NOT_ALLOWED" | "SKIPPED_RATE_LIMIT" };

/** Отправка URL на новое сканирование. Вызывается ТОЛЬКО по явному согласию пользователя. */
export async function submitUrlToVirusTotal(
  url: string,
  opts: { timeoutMs: number; fetchImpl?: FetchLike; config?: ServerConfig },
): Promise<VtSubmitResult> {
  const c = opts.config ?? getConfig();
  if (!virusTotalUsable(c) || !c.virusTotal.allowSubmit) return { ok: false, code: "NOT_ALLOWED" };
  if (!(await consumeQuota(c))) return { ok: false, code: "SKIPPED_RATE_LIMIT" };
  try {
    const res = await safeFetch(
      `${VT_BASE}/urls`,
      {
        method: "POST",
        headers: { "x-apikey": c.virusTotal.key, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({ url }).toString(),
        timeoutMs: opts.timeoutMs,
      },
      opts.fetchImpl,
    );
    const body = (await res.json().catch(() => null)) as { data?: { id?: string } } | null;
    if (!res.ok) return { ok: false, code: vtErrorCode(res.status, body) };
    const id = body?.data?.id;
    if (!id || !VT_ANALYSIS_ID.test(id)) return { ok: false, code: "BAD_RESPONSE" };
    cache.clear();
    return { ok: true, analysisId: id };
  } catch (err) {
    return { ok: false, code: errorCodeFromException(err) };
  }
}

export type VtAnalysisResult =
  | { ok: true; status: "queued" | "in-progress" | "completed"; stats?: VirusTotalStats }
  | { ok: false; code: SourceErrorCode | "NOT_ALLOWED" | "SKIPPED_RATE_LIMIT" };

export async function getVirusTotalAnalysis(
  analysisId: string,
  opts: { timeoutMs: number; fetchImpl?: FetchLike; config?: ServerConfig },
): Promise<VtAnalysisResult> {
  const c = opts.config ?? getConfig();
  if (!virusTotalUsable(c)) return { ok: false, code: "NOT_ALLOWED" };
  if (!VT_ANALYSIS_ID.test(analysisId)) return { ok: false, code: "INVALID_REQUEST" };
  if (!(await consumeQuota(c))) return { ok: false, code: "SKIPPED_RATE_LIMIT" };
  try {
    const res = await safeFetch(
      `${VT_BASE}/analyses/${encodeURIComponent(analysisId)}`,
      { method: "GET", headers: { "x-apikey": c.virusTotal.key, Accept: "application/json" }, timeoutMs: opts.timeoutMs },
      opts.fetchImpl,
    );
    const body = (await res.json().catch(() => null)) as { data?: { attributes?: { status?: string; stats?: unknown } } } | null;
    if (!res.ok) return { ok: false, code: vtErrorCode(res.status, body) };
    const st = body?.data?.attributes?.status;
    const status = st === "completed" || st === "in-progress" || st === "queued" ? st : "queued";
    return { ok: true, status, stats: status === "completed" ? statsFrom(body?.data?.attributes?.stats) : undefined };
  } catch (err) {
    return { ok: false, code: errorCodeFromException(err) };
  }
}
