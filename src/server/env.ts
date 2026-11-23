import "server-only";

/**
 * Конфигурация сервера из переменных окружения. Ключи читаются только здесь и
 * никогда не возвращаются клиенту (см. /api/sources — отдаёт только флаги).
 */
function str(name: string): string {
  return (process.env[name] ?? "").trim();
}

function bool(name: string, def: boolean): boolean {
  const v = str(name).toLowerCase();
  if (!v) return def;
  return v === "1" || v === "true" || v === "yes";
}

function int(name: string, def: number, min: number, max: number): number {
  const v = Number.parseInt(str(name), 10);
  if (!Number.isFinite(v)) return def;
  return Math.min(max, Math.max(min, v));
}

export interface ServerConfig {
  googleWebRiskKey: string;
  urlhausKey: string;
  virusTotal: {
    key: string;
    enabled: boolean;
    licenseConfirmed: boolean;
    allowSubmit: boolean;
    maliciousThreshold: number;
    perMinute: number;
    perDay: number;
  };
  supabase: { url: string; serviceKey: string };
  upstash: { url: string; token: string };
  rateLimit: { salt: string; perMinute: number; perDay: number };
  requireOrigin: boolean;
  allowedOrigins: string[];
  sourceTimeoutMs: number;
}

/** Читается при каждом вызове — удобно для тестов и смены окружения без перезапуска. */
export function getConfig(): ServerConfig {
  return {
    googleWebRiskKey: str("GOOGLE_WEB_RISK_API_KEY"),
    urlhausKey: str("URLHAUS_AUTH_KEY"),
    virusTotal: {
      key: str("VIRUSTOTAL_API_KEY"),
      enabled: bool("VIRUSTOTAL_ENABLED", false),
      licenseConfirmed: bool("VIRUSTOTAL_LICENSE_CONFIRMED", false),
      allowSubmit: bool("VIRUSTOTAL_ALLOW_SUBMIT", false),
      maliciousThreshold: int("VIRUSTOTAL_MALICIOUS_THRESHOLD", 3, 1, 50),
      perMinute: int("VIRUSTOTAL_REQUESTS_PER_MINUTE", 4, 1, 1000),
      perDay: int("VIRUSTOTAL_REQUESTS_PER_DAY", 500, 1, 1_000_000),
    },
    supabase: { url: str("SUPABASE_URL").replace(/\/+$/, ""), serviceKey: str("SUPABASE_SERVICE_ROLE_KEY") },
    upstash: { url: str("UPSTASH_REDIS_REST_URL").replace(/\/+$/, ""), token: str("UPSTASH_REDIS_REST_TOKEN") },
    rateLimit: {
      salt: str("RATE_LIMIT_SALT") || "cyberqorgau-default-salt",
      perMinute: int("RATE_LIMIT_PER_MINUTE", 20, 1, 10_000),
      perDay: int("RATE_LIMIT_PER_DAY", 300, 1, 1_000_000),
    },
    requireOrigin: bool("API_REQUIRE_ORIGIN", true),
    allowedOrigins: str("ALLOWED_ORIGINS")
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean),
    sourceTimeoutMs: int("SOURCE_TIMEOUT_MS", 6000, 1000, 30_000),
  };
}

/** VirusTotal можно использовать только если он включён И подтверждено соблюдение лицензии. */
export function virusTotalUsable(c: ServerConfig = getConfig()): boolean {
  return Boolean(c.virusTotal.key) && c.virusTotal.enabled && c.virusTotal.licenseConfirmed;
}
