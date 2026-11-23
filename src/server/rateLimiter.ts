import "server-only";
import { getConfig } from "@/server/env";
import { safeFetch } from "@/server/http";
import { log } from "@/server/logger";

/**
 * Rate limiting с фиксированным окном.
 * - Без настроек: счётчики в памяти процесса (подходит для одного инстанса / dev).
 * - С UPSTASH_REDIS_REST_URL/TOKEN: распределённые счётчики в Upstash Redis
 *   (рекомендуется для Vercel, где инстансов несколько).
 * При сбое Upstash используется локальный счётчик (fail-safe, а не fail-open).
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

const memory = new Map<string, { count: number; resetAt: number }>();
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
}

export function memoryHit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  sweep(now);
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) {
    return { allowed: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, remaining: limit - entry.count, retryAfterSec: 0 };
}

export function resetMemoryLimiter() {
  memory.clear();
}

async function upstashHit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const { url, token } = getConfig().upstash;
  const windowId = Math.floor(Date.now() / windowMs);
  const redisKey = `cq:rl:${key}:${windowId}`;
  const res = await safeFetch(`${url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["INCR", redisKey],
      ["PEXPIRE", redisKey, String(windowMs)],
    ]),
    timeoutMs: 1500,
  });
  if (!res.ok) throw new Error(`upstash ${res.status}`);
  const data = (await res.json()) as Array<{ result?: number }>;
  const count = Number(data?.[0]?.result ?? 0);
  const resetAt = (windowId + 1) * windowMs;
  if (count > limit) return { allowed: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)) };
  return { allowed: true, remaining: limit - count, retryAfterSec: 0 };
}

export function limiterBackend(): "memory" | "upstash" {
  const { url, token } = getConfig().upstash;
  return url && token ? "upstash" : "memory";
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  if (limiterBackend() === "upstash") {
    try {
      return await upstashHit(key, limit, windowMs);
    } catch {
      log.warn("ratelimit.upstash_failed", { reason: "fallback_memory" });
    }
  }
  return memoryHit(key, limit, windowMs);
}

/** Несколько окон сразу (минута + сутки). Останавливается на первом превышении. */
export async function rateLimitMulti(
  key: string,
  rules: Array<{ name: string; limit: number; windowMs: number }>,
): Promise<RateLimitResult> {
  let remaining = Number.POSITIVE_INFINITY;
  for (const r of rules) {
    const res = await rateLimit(`${key}:${r.name}`, r.limit, r.windowMs);
    if (!res.allowed) return res;
    remaining = Math.min(remaining, res.remaining);
  }
  return { allowed: true, remaining: Number.isFinite(remaining) ? remaining : 0, retryAfterSec: 0 };
}
