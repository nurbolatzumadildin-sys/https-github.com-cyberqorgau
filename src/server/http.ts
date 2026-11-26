import "server-only";
import type { SourceErrorCode } from "@/lib/types";

/**
 * Сервер обращается ТОЛЬКО к этим хостам. Проверяемые пользователем адреса
 * никогда не запрашиваются (защита от SSRF и от скачивания вредоносного контента).
 */
const STATIC_ALLOWED_HOSTS = new Set([
  "webrisk.googleapis.com",
  "urlhaus-api.abuse.ch",
  "www.virustotal.com",
  // Открытая база Phishing.Database (скачивается целиком, проверка — локально)
  "raw.githubusercontent.com",
]);

function dynamicAllowedHosts(): string[] {
  const hosts: string[] = [];
  for (const name of ["SUPABASE_URL", "UPSTASH_REDIS_REST_URL"]) {
    const v = process.env[name];
    if (!v) continue;
    try {
      const u = new URL(v);
      if (u.protocol === "https:") hosts.push(u.hostname);
    } catch {
      /* игнорируем некорректную конфигурацию */
    }
  }
  return hosts;
}

export class BlockedHostError extends Error {
  constructor(host: string) {
    super(`Outbound request to non-allowlisted host blocked: ${host}`);
    this.name = "BlockedHostError";
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * fetch только к разрешённым хостам, только HTTPS, без автоматических редиректов,
 * с тайм-аутом. Используется всеми адаптерами источников угроз.
 */
export async function safeFetch(
  url: string,
  init: RequestInit & { timeoutMs: number },
  fetchImpl: FetchLike = fetch,
): Promise<Response> {
  const target = new URL(url);
  if (target.protocol !== "https:") throw new BlockedHostError(target.hostname);
  if (!STATIC_ALLOWED_HOSTS.has(target.hostname) && !dynamicAllowedHosts().includes(target.hostname)) {
    throw new BlockedHostError(target.hostname);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs);
  const { timeoutMs: _ignored, ...rest } = init;
  void _ignored;
  try {
    return await fetchImpl(url, { ...rest, redirect: "error", cache: "no-store", signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Переводит исключение fetch в код ошибки источника. */
export function errorCodeFromException(err: unknown): SourceErrorCode {
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) return "TIMEOUT";
  return "NETWORK";
}

/** Переводит HTTP-статус ответа источника в код ошибки. */
export function errorCodeFromStatus(status: number): SourceErrorCode {
  if (status === 401 || status === 403) return "AUTH";
  if (status === 429) return "RATE_LIMIT";
  if (status === 400 || status === 404 || status === 422) return "INVALID_REQUEST";
  return "UPSTREAM";
}

export class BodyTooLargeError extends Error {}

/** Читает тело запроса с ограничением размера (не доверяя Content-Length). */
export async function readBodyLimited(req: Request, maxBytes: number): Promise<string> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new BodyTooLargeError();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(buf);
}

/** IP клиента (Vercel/прокси выставляют x-forwarded-for). Используется только в виде хеша. */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Проверка Origin: запросы из браузера должны приходить с того же адреса,
 * что и приложение (или из явно разрешённого списка).
 */
export function originAllowed(req: Request, requireOrigin: boolean, extra: string[]): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return !requireOrigin;
  const normalized = origin.replace(/\/+$/, "");
  if (extra.includes(normalized)) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(normalized).host === host;
  } catch {
    return false;
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
