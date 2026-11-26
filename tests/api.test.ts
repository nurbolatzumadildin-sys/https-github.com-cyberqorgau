import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetMemoryLimiter } from "@/server/rateLimiter";
import { resetEnv } from "./helpers";

// next/server.after недоступен вне запроса Next — в тестах выполняем колбэк сразу.
vi.mock("next/server", () => ({ after: (cb: () => unknown) => void cb() }));

const { POST: checkPOST } = await import("@/app/api/check/route");
const { GET: sourcesGET } = await import("@/app/api/sources/route");
const { GET: statsGET } = await import("@/app/api/stats/route");
const { POST: vtSubmitPOST } = await import("@/app/api/virustotal/submit/route");

const ORIGIN = "https://cyberqorgau.test";

function req(body: unknown, init: { origin?: string | null; contentType?: string; ip?: string; raw?: string } = {}) {
  const headers = new Headers({ host: "cyberqorgau.test", "x-forwarded-for": init.ip ?? "198.51.100.7" });
  if (init.origin !== null) headers.set("origin", init.origin ?? ORIGIN);
  headers.set("content-type", init.contentType ?? "application/json");
  return new Request(`${ORIGIN}/api/check`, { method: "POST", headers, body: init.raw ?? JSON.stringify(body) });
}

beforeEach(() => {
  resetMemoryLimiter();
  resetEnv({ RATE_LIMIT_PER_MINUTE: "5", RATE_LIMIT_PER_DAY: "100" });
});

describe("POST /api/check", () => {
  it("корректный запрос → результат (источники не подключены → «Не удалось проверить»)", async () => {
    const res = await checkPOST(req({ url: "https://site.example/", consent: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    expect(body.verdict).toBe("unverified");
    expect(body.unverifiedReason).toBe("not_configured");
  });

  it("некорректный URL → 400 INVALID_URL с причиной", async () => {
    const res = await checkPOST(req({ url: "javascript:alert(1)", consent: true }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: "INVALID_URL", reason: "UNSUPPORTED_SCHEME" } });
  });

  it("неверный JSON → 400 INVALID_JSON", async () => {
    const res = await checkPOST(req(null, { raw: "{not json" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_JSON");
  });

  it("лишние поля / неверные типы → 400 VALIDATION", async () => {
    expect((await checkPOST(req({ url: "https://a.example", consent: "yes" }))).status).toBe(400);
    expect((await checkPOST(req({ url: "https://a.example", consent: true, admin: true }))).status).toBe(400);
  });

  it("слишком большое тело → 413", async () => {
    const res = await checkPOST(req(null, { raw: JSON.stringify({ url: "https://a.example/" + "x".repeat(20_000), consent: true }) }));
    expect(res.status).toBe(413);
  });

  it("чужой Origin → 403", async () => {
    expect((await checkPOST(req({ url: "https://a.example", consent: true }, { origin: "https://evil.example" }))).status).toBe(403);
  });

  it("без Origin (скрипт/бот) → 403 при API_REQUIRE_ORIGIN=true", async () => {
    expect((await checkPOST(req({ url: "https://a.example", consent: true }, { origin: null }))).status).toBe(403);
  });

  it("не JSON Content-Type → 415", async () => {
    expect((await checkPOST(req(null, { raw: "url=x", contentType: "application/x-www-form-urlencoded" }))).status).toBe(415);
  });

  it("превышение лимита запросов → 429 с Retry-After", async () => {
    let last: Response | null = null;
    for (let i = 0; i < 6; i++) last = await checkPOST(req({ url: "https://a.example", consent: true }, { ip: "203.0.113.50" }));
    expect(last?.status).toBe(429);
    expect(Number(last?.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await last!.json()).error.code).toBe("RATE_LIMITED");
    // другой клиент не затронут
    expect((await checkPOST(req({ url: "https://a.example", consent: true }, { ip: "203.0.113.51" }))).status).toBe(200);
  });
});

describe("GET /api/sources", () => {
  it("отдаёт только флаги — ключи не утекают", async () => {
    resetEnv({ GOOGLE_WEB_RISK_API_KEY: "SECRET-GOOGLE-KEY", URLHAUS_AUTH_KEY: "SECRET-UH", VIRUSTOTAL_API_KEY: "SECRET-VT" });
    const res = await sourcesGET();
    const text = await res.text();
    expect(text).not.toContain("SECRET");
    const body = JSON.parse(text);
    expect(body.google_web_risk.configured).toBe(true);
    expect(body.urlhaus.configured).toBe(true);
    expect(body.virustotal).toMatchObject({ configured: true, enabled: false, licenseConfirmed: false });
    expect(body.phishing_database).toMatchObject({ enabled: false, ready: false });
  });
});

describe("GET /api/stats", () => {
  it("без Supabase → configured: false (без выдуманных цифр)", async () => {
    const res = await statsGET(new Request(`${ORIGIN}/api/stats`, { headers: { "x-forwarded-for": "198.51.100.9" } }));
    expect(await res.json()).toEqual({ configured: false });
  });
});

describe("POST /api/virustotal/submit", () => {
  it("по умолчанию недоступен (лицензия/настройки)", async () => {
    const res = await vtSubmitPOST(req({ url: "https://a.example", consent: true }));
    expect(res.status).toBe(403);
  });
});
