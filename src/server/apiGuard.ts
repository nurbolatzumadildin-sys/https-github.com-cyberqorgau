import "server-only";
import type { ApiErrorCode } from "@/lib/types";
import { getConfig } from "@/server/env";
import { BodyTooLargeError, clientIp, json, originAllowed, readBodyLimited, sha256Hex } from "@/server/http";
import { rateLimitMulti } from "@/server/rateLimiter";

/** Ответ API с кодом ошибки (текст ошибки переводится на клиенте). */
export function apiError(code: ApiErrorCode, status: number, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return json({ error: { code, ...extra } }, status, headers);
}

/** Анонимный ключ клиента для лимитов: соль + IP → SHA-256. Сам IP нигде не хранится. */
export async function clientKey(req: Request): Promise<string> {
  const { salt } = getConfig().rateLimit;
  return (await sha256Hex(`${salt}|${clientIp(req)}`)).slice(0, 32);
}

export async function limitOrError(
  key: string,
  rules: Array<{ name: string; limit: number; windowMs: number }>,
): Promise<Response | null> {
  const rl = await rateLimitMulti(key, rules);
  if (rl.allowed) return null;
  return apiError("RATE_LIMITED", 429, { retryAfter: rl.retryAfterSec }, { "Retry-After": String(rl.retryAfterSec) });
}

/**
 * Общие проверки для POST: Origin, Content-Type, размер тела, JSON.
 * Возвращает распарсенное тело или готовый ответ с ошибкой.
 */
export async function readJsonPost(req: Request, maxBytes = 8192): Promise<{ body: unknown } | { response: Response }> {
  const cfg = getConfig();
  if (!originAllowed(req, cfg.requireOrigin, cfg.allowedOrigins)) return { response: apiError("FORBIDDEN_ORIGIN", 403) };
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!ct.startsWith("application/json")) return { response: apiError("UNSUPPORTED_MEDIA_TYPE", 415) };
  let raw: string;
  try {
    raw = await readBodyLimited(req, maxBytes);
  } catch (e) {
    if (e instanceof BodyTooLargeError) return { response: apiError("PAYLOAD_TOO_LARGE", 413) };
    return { response: apiError("INVALID_JSON", 400) };
  }
  try {
    return { body: JSON.parse(raw) };
  } catch {
    return { response: apiError("INVALID_JSON", 400) };
  }
}
