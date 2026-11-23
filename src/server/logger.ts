import "server-only";

/**
 * Минимальный структурированный логгер. Принимает только безопасные поля:
 * никаких URL, ключей, IP-адресов и тел запросов. Значения-строки обрезаются.
 */
type Primitive = string | number | boolean | null | undefined;
const ALLOWED_FIELDS = new Set([
  "source",
  "status",
  "httpStatus",
  "code",
  "durationMs",
  "verdict",
  "score",
  "cached",
  "route",
  "reason",
  "count",
]);

function sanitize(fields: Record<string, Primitive>): Record<string, Primitive> {
  const out: Record<string, Primitive> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ALLOWED_FIELDS.has(k)) continue;
    out[k] = typeof v === "string" ? v.replace(/https?:\/\/\S+/gi, "[url]").slice(0, 80) : v;
  }
  return out;
}

function emit(level: "info" | "warn" | "error", event: string, fields: Record<string, Primitive> = {}) {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...sanitize(fields) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, fields?: Record<string, Primitive>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, Primitive>) => emit("warn", event, fields),
  error: (event: string, fields?: Record<string, Primitive>) => emit("error", event, fields),
};
