import { beforeEach, describe, expect, it } from "vitest";
import { getConfig } from "@/server/env";
import { BlockedHostError, safeFetch } from "@/server/http";
import { resetMemoryLimiter } from "@/server/rateLimiter";
import { checkGoogleWebRisk, clearWebRiskCache } from "@/services/googleWebRiskService";
import { checkUrlhaus, clearUrlhausCache } from "@/services/urlhausService";
import {
  checkVirusTotal,
  clearVirusTotalCache,
  getVirusTotalAnalysis,
  submitUrlToVirusTotal,
  vtUrlId,
} from "@/services/virusTotalService";
import { hang, jsonResponse, mockFetch, resetEnv } from "./helpers";

// Только фиктивные адреса из зарезервированных зон (RFC 2606) — никаких реальных вредоносных сайтов.
const TEST_URL = "https://malware-test.example/payload.exe";

beforeEach(() => {
  clearWebRiskCache();
  clearUrlhausCache();
  clearVirusTotalCache();
  resetMemoryLimiter();
  resetEnv();
});

describe("Google Web Risk", () => {
  const opts = (fetchImpl: ReturnType<typeof mockFetch>["impl"]) => ({ apiKey: "test-key", timeoutMs: 500, fetchImpl });

  it("без ключа → not_configured, запросов нет", async () => {
    const m = mockFetch({});
    const r = await checkGoogleWebRisk(TEST_URL, { apiKey: "", timeoutMs: 500, fetchImpl: m.impl });
    expect(r.status).toBe("not_configured");
    expect(m.calls).toHaveLength(0);
  });

  it("совпадение → matched, категории, ключ в заголовке, а не в URL", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () =>
        jsonResponse({ threat: { threatTypes: ["SOCIAL_ENGINEERING", "MALWARE"], expireTime: new Date(Date.now() + 60_000).toISOString() } }),
    });
    const r = await checkGoogleWebRisk(TEST_URL, opts(m.impl));
    expect(r.status).toBe("ok");
    expect(r.matched).toBe(true);
    expect(r.threats).toEqual(["phishing", "malware"]);
    const call = m.calls[0];
    const u = new URL(call.url);
    expect(u.searchParams.getAll("threatTypes")).toEqual(["SOCIAL_ENGINEERING", "MALWARE", "UNWANTED_SOFTWARE"]);
    expect(u.searchParams.get("uri")).toBe(TEST_URL);
    expect(u.searchParams.has("key")).toBe(false);
    expect((call.init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-key");
    expect(call.init.redirect).toBe("error");
  });

  it("пустой ответ {} → ok, не найдено", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => jsonResponse({}) });
    const r = await checkGoogleWebRisk(TEST_URL, opts(m.impl));
    expect(r).toMatchObject({ status: "ok", matched: false, threats: [] });
  });

  it("неверный ключ (400 API_KEY_INVALID) → ошибка AUTH", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () =>
        jsonResponse({ error: { code: 400, status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }, 400),
    });
    const r = await checkGoogleWebRisk(TEST_URL, opts(m.impl));
    expect(r.status).toBe("error");
    expect(r.error).toEqual({ code: "AUTH", httpStatus: 400 });
  });

  it("API не включён (403 PERMISSION_DENIED) → AUTH", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => jsonResponse({ error: { status: "PERMISSION_DENIED" } }, 403) });
    expect((await checkGoogleWebRisk(TEST_URL, opts(m.impl))).error?.code).toBe("AUTH");
  });

  it("превышение лимитов (429) → RATE_LIMIT", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => new Response("Too Many Requests", { status: 429 }) });
    expect((await checkGoogleWebRisk(TEST_URL, opts(m.impl))).error?.code).toBe("RATE_LIMIT");
  });

  it("квота исчерпана (RESOURCE_EXHAUSTED) → QUOTA", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => jsonResponse({ error: { status: "RESOURCE_EXHAUSTED" } }, 429) });
    expect((await checkGoogleWebRisk(TEST_URL, opts(m.impl))).error?.code).toBe("QUOTA");
  });

  it("сбой сервиса (503) → UPSTREAM, без вердикта «безопасно»", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => new Response("unavailable", { status: 503 }) });
    const r = await checkGoogleWebRisk(TEST_URL, opts(m.impl));
    expect(r).toMatchObject({ status: "error", matched: false, error: { code: "UPSTREAM" } });
  });

  it("тайм-аут → TIMEOUT", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": hang });
    expect((await checkGoogleWebRisk(TEST_URL, { apiKey: "k", timeoutMs: 50, fetchImpl: m.impl })).error?.code).toBe("TIMEOUT");
  });

  it("сеть недоступна → NETWORK", async () => {
    const m = mockFetch({});
    expect((await checkGoogleWebRisk(TEST_URL, opts(m.impl))).error?.code).toBe("NETWORK");
  });

  it("некорректный JSON → BAD_RESPONSE", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => new Response("<html>", { status: 200 }) });
    expect((await checkGoogleWebRisk(TEST_URL, opts(m.impl))).error?.code).toBe("BAD_RESPONSE");
  });

  it("повторный запрос берётся из кэша", async () => {
    const m = mockFetch({ "webrisk.googleapis.com": () => jsonResponse({}) });
    await checkGoogleWebRisk(TEST_URL, opts(m.impl));
    const second = await checkGoogleWebRisk(TEST_URL, opts(m.impl));
    expect(second.cached).toBe(true);
    expect(m.calls).toHaveLength(1);
  });
});

describe("URLhaus", () => {
  const opts = (fetchImpl: ReturnType<typeof mockFetch>["impl"]) => ({ authKey: "uh-key", timeoutMs: 500, fetchImpl });

  it("подтверждённая вредоносная ссылка: статус, дата, файлы", async () => {
    const m = mockFetch({
      "urlhaus-api.abuse.ch": () =>
        jsonResponse({
          query_status: "ok",
          url_status: "online",
          threat: "malware_download",
          date_added: "2026-11-20 08:15:00 UTC",
          tags: ["exe", "TestFamily"],
          urlhaus_reference: "https://urlhaus.abuse.ch/url/000000/",
          payloads: [{ file_type: "exe", signature: "TestFamily", firstseen: "2026-11-20" }],
        }),
    });
    const r = await checkUrlhaus(TEST_URL, opts(m.impl));
    expect(r.status).toBe("ok");
    expect(r.matched).toBe(true);
    expect(r.threats).toEqual(["malware"]);
    expect(r.details).toMatchObject({
      kind: "urlhaus",
      found: true,
      urlStatus: "online",
      dateAdded: "2026-11-20 08:15:00 UTC",
      payloadCount: 1,
    });
    const call = m.calls[0];
    expect(call.init.method).toBe("POST");
    expect((call.init.headers as Record<string, string>)["Auth-Key"]).toBe("uh-key");
    expect(String(call.init.body)).toBe(new URLSearchParams({ url: TEST_URL }).toString());
  });

  it("no_results → ok, не найдено (но URLhaus не покрывает фишинг)", async () => {
    const m = mockFetch({ "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "no_results" }) });
    const r = await checkUrlhaus(TEST_URL, opts(m.impl));
    expect(r).toMatchObject({ status: "ok", matched: false, coverage: ["malware"] });
  });

  it("неверный Auth-Key (401) → AUTH", async () => {
    const m = mockFetch({ "urlhaus-api.abuse.ch": () => new Response("Unauthorized", { status: 401 }) });
    expect((await checkUrlhaus(TEST_URL, opts(m.impl))).error?.code).toBe("AUTH");
  });

  it("invalid_url → ошибка, а не «чисто»", async () => {
    const m = mockFetch({ "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "invalid_url" }) });
    const r = await checkUrlhaus(TEST_URL, opts(m.impl));
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("INVALID_REQUEST");
  });

  it("без ключа → not_configured", async () => {
    expect((await checkUrlhaus(TEST_URL, { authKey: "", timeoutMs: 100 })).status).toBe("not_configured");
  });
});

describe("VirusTotal", () => {
  const enable = (extra: Record<string, string> = {}) =>
    resetEnv({
      VIRUSTOTAL_API_KEY: "vt-key",
      VIRUSTOTAL_ENABLED: "true",
      VIRUSTOTAL_LICENSE_CONFIRMED: "true",
      ...extra,
    });

  it("идентификатор URL — base64url без '='", () => {
    expect(vtUrlId("http://www.example.com/")).toBe("aHR0cDovL3d3dy5leGFtcGxlLmNvbS8");
  });

  it("выключен по умолчанию даже при наличии ключа", async () => {
    resetEnv({ VIRUSTOTAL_API_KEY: "vt-key" });
    const m = mockFetch({});
    const r = await checkVirusTotal(TEST_URL, { timeoutMs: 100, fetchImpl: m.impl, config: getConfig() });
    expect(r.status).toBe("disabled");
    expect(m.calls).toHaveLength(0);
  });

  it("включён, но лицензия не подтверждена → disabled", async () => {
    resetEnv({ VIRUSTOTAL_API_KEY: "vt-key", VIRUSTOTAL_ENABLED: "true" });
    expect((await checkVirusTotal(TEST_URL, { timeoutMs: 100, config: getConfig() })).status).toBe("disabled");
  });

  it("запрашивает только существующий отчёт (GET), без отправки нового URL", async () => {
    enable();
    const m = mockFetch({
      "www.virustotal.com": () =>
        jsonResponse({
          data: {
            id: "a".repeat(64),
            attributes: {
              last_analysis_stats: { malicious: 7, suspicious: 1, harmless: 50, undetected: 20, timeout: 0 },
              last_analysis_date: 1_790_000_000,
            },
          },
        }),
    });
    const r = await checkVirusTotal(TEST_URL, { timeoutMs: 500, fetchImpl: m.impl, config: getConfig() });
    expect(r.matched).toBe(true);
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0].init.method).toBe("GET");
    expect(m.calls[0].url).toContain(`/urls/${vtUrlId(TEST_URL)}`);
    expect((m.calls[0].init.headers as Record<string, string>)["x-apikey"]).toBe("vt-key");
  });

  it("404 → ok, отчёта нет (не значит «безопасно»)", async () => {
    enable();
    const m = mockFetch({ "www.virustotal.com": () => jsonResponse({ error: { code: "NotFoundError" } }, 404) });
    const r = await checkVirusTotal(TEST_URL, { timeoutMs: 500, fetchImpl: m.impl, config: getConfig() });
    expect(r).toMatchObject({ status: "ok", matched: false, details: { found: false } });
  });

  it("QuotaExceededError (429) → QUOTA", async () => {
    enable();
    const m = mockFetch({ "www.virustotal.com": () => jsonResponse({ error: { code: "QuotaExceededError" } }, 429) });
    expect((await checkVirusTotal(TEST_URL, { timeoutMs: 500, fetchImpl: m.impl, config: getConfig() })).error?.code).toBe("QUOTA");
  });

  it("неверный ключ → AUTH", async () => {
    enable();
    const m = mockFetch({ "www.virustotal.com": () => jsonResponse({ error: { code: "WrongCredentialsError" } }, 401) });
    expect((await checkVirusTotal(TEST_URL, { timeoutMs: 500, fetchImpl: m.impl, config: getConfig() })).error?.code).toBe("AUTH");
  });

  it("соблюдает локальный лимит запросов в минуту", async () => {
    enable({ VIRUSTOTAL_REQUESTS_PER_MINUTE: "2" });
    const m = mockFetch({ "www.virustotal.com": () => jsonResponse({ error: { code: "NotFoundError" } }, 404) });
    const cfg = getConfig();
    await checkVirusTotal("https://a.example/", { timeoutMs: 500, fetchImpl: m.impl, config: cfg });
    await checkVirusTotal("https://b.example/", { timeoutMs: 500, fetchImpl: m.impl, config: cfg });
    const third = await checkVirusTotal("https://c.example/", { timeoutMs: 500, fetchImpl: m.impl, config: cfg });
    expect(third.status).toBe("skipped_rate_limit");
    expect(m.calls).toHaveLength(2);
    delete process.env.VIRUSTOTAL_REQUESTS_PER_MINUTE;
  });

  it("отправка нового URL запрещена без VIRUSTOTAL_ALLOW_SUBMIT", async () => {
    enable();
    const r = await submitUrlToVirusTotal(TEST_URL, { timeoutMs: 100, config: getConfig() });
    expect(r).toEqual({ ok: false, code: "NOT_ALLOWED" });
  });

  it("отправка и получение анализа при разрешении", async () => {
    enable({ VIRUSTOTAL_ALLOW_SUBMIT: "true" });
    const m = mockFetch({
      "www.virustotal.com": (u) =>
        u.pathname.endsWith("/urls")
          ? jsonResponse({ data: { type: "analysis", id: "u-abcdef0123456789-1790000000" } })
          : jsonResponse({ data: { attributes: { status: "completed", stats: { malicious: 0, suspicious: 0, harmless: 70, undetected: 5, timeout: 0 } } } }),
    });
    const cfg = getConfig();
    const sub = await submitUrlToVirusTotal(TEST_URL, { timeoutMs: 500, fetchImpl: m.impl, config: cfg });
    expect(sub).toEqual({ ok: true, analysisId: "u-abcdef0123456789-1790000000" });
    const an = await getVirusTotalAnalysis("u-abcdef0123456789-1790000000", { timeoutMs: 500, fetchImpl: m.impl, config: cfg });
    expect(an).toMatchObject({ ok: true, status: "completed", stats: { harmless: 70 } });
  });
});

describe("safeFetch — защита от SSRF", () => {
  it("блокирует запросы к хостам вне белого списка", async () => {
    await expect(safeFetch("https://evil.example/", { timeoutMs: 100 })).rejects.toBeInstanceOf(BlockedHostError);
    await expect(safeFetch("https://169.254.169.254/latest/meta-data", { timeoutMs: 100 })).rejects.toBeInstanceOf(BlockedHostError);
  });

  it("блокирует HTTP даже к разрешённому хосту", async () => {
    await expect(safeFetch("http://webrisk.googleapis.com/v1/uris:search", { timeoutMs: 100 })).rejects.toBeInstanceOf(BlockedHostError);
  });
});
