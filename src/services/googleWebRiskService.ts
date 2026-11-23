import "server-only";
import { TtlCache } from "@/server/cache";
import { errorCodeFromException, errorCodeFromStatus, safeFetch, sha256Hex, type FetchLike } from "@/server/http";
import { log } from "@/server/logger";
import type { GoogleWebRiskDetails, SourceResult, ThreatCategory } from "@/lib/types";

/**
 * googleWebRiskService — адаптер Google Web Risk Lookup API (v1 uris:search).
 * Документация: https://cloud.google.com/web-risk/docs/lookup-api
 *
 * Ключ передаётся в заголовке X-Goog-Api-Key, а не в query-строке, чтобы он
 * не попадал в журналы прокси и трассировки.
 */
export const WEB_RISK_ENDPOINT = "https://webrisk.googleapis.com/v1/uris:search";
export const WEB_RISK_THREAT_TYPES = ["SOCIAL_ENGINEERING", "MALWARE", "UNWANTED_SOFTWARE"] as const;

const CATEGORY: Record<string, ThreatCategory> = {
  SOCIAL_ENGINEERING: "phishing",
  MALWARE: "malware",
  UNWANTED_SOFTWARE: "unwanted_software",
};

const NEGATIVE_TTL_MS = 5 * 60_000;
const MAX_POSITIVE_TTL_MS = 30 * 60_000;
const cache = new TtlCache<SourceResult>(2000);

export function clearWebRiskCache() {
  cache.clear();
}

interface WebRiskResponse {
  threat?: { threatTypes?: string[]; expireTime?: string };
}

interface GoogleErrorBody {
  error?: { status?: string; details?: Array<{ reason?: string }> };
}

const base = (): Pick<SourceResult, "source" | "coverage"> => ({
  source: "google_web_risk",
  coverage: ["phishing", "malware", "unwanted"],
});

export async function checkGoogleWebRisk(
  url: string,
  opts: { apiKey: string; timeoutMs: number; fetchImpl?: FetchLike },
): Promise<SourceResult> {
  if (!opts.apiKey) return { ...base(), status: "not_configured", matched: false, threats: [] };

  const cacheKey = await sha256Hex(url);
  const cached = cache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  const params = new URLSearchParams();
  for (const t of WEB_RISK_THREAT_TYPES) params.append("threatTypes", t);
  params.set("uri", url);

  const started = Date.now();
  let res: Response;
  try {
    res = await safeFetch(
      `${WEB_RISK_ENDPOINT}?${params.toString()}`,
      { method: "GET", headers: { "X-Goog-Api-Key": opts.apiKey, Accept: "application/json" }, timeoutMs: opts.timeoutMs },
      opts.fetchImpl,
    );
  } catch (err) {
    const code = errorCodeFromException(err);
    log.warn("source.error", { source: "google_web_risk", code });
    return { ...base(), status: "error", matched: false, threats: [], error: { code }, durationMs: Date.now() - started };
  }
  const durationMs = Date.now() - started;

  if (!res.ok) {
    let code = errorCodeFromStatus(res.status);
    try {
      const body = (await res.json()) as GoogleErrorBody;
      const reasons = (body.error?.details ?? []).map((d) => d.reason ?? "");
      if (reasons.some((r) => r.includes("API_KEY")) || body.error?.status === "PERMISSION_DENIED") code = "AUTH";
      if (body.error?.status === "RESOURCE_EXHAUSTED") code = "QUOTA";
    } catch {
      /* тело ошибки может быть не JSON */
    }
    log.warn("source.error", { source: "google_web_risk", httpStatus: res.status, code });
    return { ...base(), status: "error", matched: false, threats: [], error: { code, httpStatus: res.status }, durationMs };
  }

  let data: WebRiskResponse;
  try {
    data = (await res.json()) as WebRiskResponse;
  } catch {
    return { ...base(), status: "error", matched: false, threats: [], error: { code: "BAD_RESPONSE" }, durationMs };
  }
  if (typeof data !== "object" || data === null) {
    return { ...base(), status: "error", matched: false, threats: [], error: { code: "BAD_RESPONSE" }, durationMs };
  }

  const threatTypes = (data.threat?.threatTypes ?? []).filter((t) => t in CATEGORY);
  const details: GoogleWebRiskDetails = {
    kind: "google_web_risk",
    threatTypes,
    ...(data.threat?.expireTime ? { expireTime: data.threat.expireTime } : {}),
  };
  const result: SourceResult = {
    ...base(),
    status: "ok",
    matched: threatTypes.length > 0,
    threats: [...new Set(threatTypes.map((t) => CATEGORY[t]))],
    details,
    durationMs,
  };

  let ttl = NEGATIVE_TTL_MS;
  if (result.matched && data.threat?.expireTime) {
    const until = Date.parse(data.threat.expireTime) - Date.now();
    ttl = Number.isFinite(until) ? Math.min(MAX_POSITIVE_TTL_MS, Math.max(0, until)) : NEGATIVE_TTL_MS;
  }
  cache.set(cacheKey, result, ttl);
  log.info("source.ok", { source: "google_web_risk", durationMs, status: result.matched ? "match" : "clean" });
  return result;
}
