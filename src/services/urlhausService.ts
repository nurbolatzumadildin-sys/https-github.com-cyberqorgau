import "server-only";
import { TtlCache } from "@/server/cache";
import { errorCodeFromException, errorCodeFromStatus, safeFetch, sha256Hex, type FetchLike } from "@/server/http";
import { log } from "@/server/logger";
import type { SourceResult, UrlhausDetails, UrlhausPayload } from "@/lib/types";

/**
 * urlhausService — адаптер URLhaus Community API (abuse.ch).
 * POST https://urlhaus-api.abuse.ch/v1/url/  (form: url=...), заголовок Auth-Key.
 * Документация: https://urlhaus-api.abuse.ch/
 *
 * URLhaus специализируется на адресах, распространяющих вредоносное ПО.
 * Он НЕ покрывает фишинг — поэтому coverage = ["malware"], и отсутствие
 * адреса в URLhaus само по себе не даёт вердикта «низкий риск».
 */
export const URLHAUS_ENDPOINT = "https://urlhaus-api.abuse.ch/v1/url/";

const TTL_MS = 10 * 60_000;
const cache = new TtlCache<SourceResult>(2000);

export function clearUrlhausCache() {
  cache.clear();
}

interface UrlhausResponse {
  query_status?: string;
  url_status?: string;
  threat?: string;
  date_added?: string;
  last_online?: string | null;
  tags?: string[] | null;
  urlhaus_reference?: string;
  payloads?: Array<{ file_type?: string; signature?: string | null; firstseen?: string }> | null;
}

const base = (): Pick<SourceResult, "source" | "coverage"> => ({ source: "urlhaus", coverage: ["malware"] });

function normalizeStatus(s?: string): UrlhausDetails["urlStatus"] {
  return s === "online" || s === "offline" ? s : "unknown";
}

export async function checkUrlhaus(
  url: string,
  opts: { authKey: string; timeoutMs: number; fetchImpl?: FetchLike },
): Promise<SourceResult> {
  if (!opts.authKey) return { ...base(), status: "not_configured", matched: false, threats: [] };

  const cacheKey = await sha256Hex(url);
  const cached = cache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  const started = Date.now();
  let res: Response;
  try {
    res = await safeFetch(
      URLHAUS_ENDPOINT,
      {
        method: "POST",
        headers: {
          "Auth-Key": opts.authKey,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({ url }).toString(),
        timeoutMs: opts.timeoutMs,
      },
      opts.fetchImpl,
    );
  } catch (err) {
    const code = errorCodeFromException(err);
    log.warn("source.error", { source: "urlhaus", code });
    return { ...base(), status: "error", matched: false, threats: [], error: { code }, durationMs: Date.now() - started };
  }
  const durationMs = Date.now() - started;

  if (!res.ok) {
    const code = errorCodeFromStatus(res.status);
    log.warn("source.error", { source: "urlhaus", httpStatus: res.status, code });
    return { ...base(), status: "error", matched: false, threats: [], error: { code, httpStatus: res.status }, durationMs };
  }

  let data: UrlhausResponse;
  try {
    data = (await res.json()) as UrlhausResponse;
  } catch {
    return { ...base(), status: "error", matched: false, threats: [], error: { code: "BAD_RESPONSE" }, durationMs };
  }

  const qs = String(data?.query_status ?? "");
  if (qs === "no_results") {
    const result: SourceResult = {
      ...base(),
      status: "ok",
      matched: false,
      threats: [],
      details: { kind: "urlhaus", found: false, tags: [], payloadCount: 0, payloads: [] },
      durationMs,
    };
    cache.set(cacheKey, result, TTL_MS);
    return result;
  }
  if (qs !== "ok") {
    // invalid_url, unknown_auth_key и прочие статусы — это НЕ «чисто», а невозможность проверить.
    const code = /auth|key/i.test(qs) ? "AUTH" : qs === "invalid_url" ? "INVALID_REQUEST" : "BAD_RESPONSE";
    log.warn("source.error", { source: "urlhaus", code, reason: qs.slice(0, 40) });
    return { ...base(), status: "error", matched: false, threats: [], error: { code }, durationMs };
  }

  const payloads: UrlhausPayload[] = (data.payloads ?? []).slice(0, 20).map((p) => ({
    fileType: p.file_type || undefined,
    signature: p.signature || undefined,
    firstSeen: p.firstseen || undefined,
  }));
  const details: UrlhausDetails = {
    kind: "urlhaus",
    found: true,
    urlStatus: normalizeStatus(data.url_status),
    threat: data.threat || undefined,
    dateAdded: data.date_added || undefined,
    lastOnline: data.last_online || undefined,
    tags: (data.tags ?? []).filter((t): t is string => typeof t === "string").slice(0, 10),
    payloadCount: (data.payloads ?? []).length,
    payloads,
    reference: data.urlhaus_reference?.startsWith("https://urlhaus.abuse.ch/") ? data.urlhaus_reference : undefined,
  };
  const result: SourceResult = { ...base(), status: "ok", matched: true, threats: ["malware"], details, durationMs };
  cache.set(cacheKey, result, TTL_MS);
  log.info("source.ok", { source: "urlhaus", durationMs, status: "match" });
  return result;
}
