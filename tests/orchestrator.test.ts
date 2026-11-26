import { beforeEach, describe, expect, it } from "vitest";
import { getConfig } from "@/server/env";
import { resetMemoryLimiter } from "@/server/rateLimiter";
import { clearWebRiskCache } from "@/services/googleWebRiskService";
import { __setPhishingDbForTests } from "@/services/phishingDatabaseService";
import { runCheck } from "@/services/scanOrchestrator";
import { clearUrlhausCache } from "@/services/urlhausService";
import { clearVirusTotalCache } from "@/services/virusTotalService";
import { jsonResponse, mockFetch, resetEnv } from "./helpers";

beforeEach(() => {
  clearWebRiskCache();
  clearUrlhausCache();
  clearVirusTotalCache();
  resetMemoryLimiter();
  resetEnv({ GOOGLE_WEB_RISK_API_KEY: "g", URLHAUS_AUTH_KEY: "u", SOURCE_TIMEOUT_MS: "1000" });
});

const run = (url: string, fetchImpl: ReturnType<typeof mockFetch>["impl"], extra: Partial<Parameters<typeof runCheck>[0]> = {}) =>
  runCheck({ url, consent: true, privacyMode: "strip_query", ...extra }, { fetchImpl, config: getConfig() });

describe("scanOrchestrator", () => {
  it("ссылка, отсутствующая в базах → «Низкий риск» по реальным ответам источников", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () => jsonResponse({}),
      "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "no_results" }),
    });
    const out = await run("https://clean-site.example/", m.impl);
    if (!out.ok) throw new Error(out.code);
    expect(out.result.verdict).toBe("low");
    expect(out.result.sources.map((s) => s.status)).toEqual(["disabled", "ok", "ok", "not_configured"]);
  });

  it("подтверждённая вредоносная ссылка (URLhaus) → «Опасно»", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () => jsonResponse({}),
      "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "ok", url_status: "online", threat: "malware_download", payloads: [] }),
    });
    const out = await run("http://malware-test.example/bin.exe", m.impl);
    if (!out.ok) throw new Error(out.code);
    expect(out.result.verdict).toBe("dangerous");
    expect(out.result.score).toBeGreaterThanOrEqual(90);
    expect(out.result.categories).toContain("malware");
  });

  it("один источник недоступен — проверка продолжается через остальные", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () => new Response("down", { status: 503 }),
      "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "ok", url_status: "offline", threat: "malware_download" }),
    });
    const out = await run("https://malware-test.example/", m.impl);
    if (!out.ok) throw new Error(out.code);
    const wr = out.result.sources.find((s) => s.source === "google_web_risk");
    expect(wr?.status).toBe("error");
    expect(out.result.verdict).toBe("dangerous");
  });

  it("недоступность основного источника не превращается в «безопасно»", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () => new Response("down", { status: 503 }),
      "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "no_results" }),
    });
    const out = await run("https://clean-site.example/", m.impl);
    if (!out.ok) throw new Error(out.code);
    expect(out.result.verdict).toBe("unverified");
  });

  it("все источники недоступны → «Не удалось проверить»", async () => {
    const m = mockFetch({});
    const out = await run("https://clean-site.example/", m.impl);
    if (!out.ok) throw new Error(out.code);
    expect(out.result.verdict).toBe("unverified");
    expect(out.result.unverifiedReason).toBe("all_failed");
  });

  it("ключи не заданы → источники «не подключены», вердикт не выдумывается", async () => {
    resetEnv();
    const m = mockFetch({});
    const out = await runCheck({ url: "https://clean-site.example/", consent: true, privacyMode: "full" }, { fetchImpl: m.impl, config: getConfig() });
    if (!out.ok) throw new Error(out.code);
    expect(out.result.sources.map((s) => s.status)).toEqual(["disabled", "not_configured", "not_configured", "not_configured"]);
    expect(out.result.verdict).toBe("unverified");
    expect(out.result.unverifiedReason).toBe("not_configured");
    expect(out.result.privacy.sentToThirdParties).toBe(false);
    expect(m.calls).toHaveLength(0);
  });

  it("без согласия пользователя ссылка никуда не отправляется", async () => {
    const m = mockFetch({});
    const out = await run("https://clean-site.example/", m.impl, { consent: false });
    if (!out.ok) throw new Error(out.code);
    expect(m.calls).toHaveLength(0);
    expect(out.result.unverifiedReason).toBe("no_consent");
    expect(out.result.sources.filter((s) => s.source !== "phishing_database").every((s) => s.status === "skipped_no_consent")).toBe(true);
  });

  it("внутренние адреса внешним сервисам не передаются", async () => {
    const m = mockFetch({});
    const out = await run("http://192.168.1.1/admin", m.impl);
    if (!out.ok) throw new Error(out.code);
    expect(m.calls).toHaveLength(0);
    expect(out.result.unverifiedReason).toBe("private_address");
  });

  it("приватные параметры удаляются перед отправкой (режим по умолчанию)", async () => {
    const m = mockFetch({
      "webrisk.googleapis.com": () => jsonResponse({}),
      "urlhaus-api.abuse.ch": () => jsonResponse({ query_status: "no_results" }),
    });
    const out = await run("https://user:pw@site.example/reset?token=SECRET123#frag", m.impl);
    if (!out.ok) throw new Error(out.code);
    for (const c of m.calls) {
      const sent = decodeURIComponent(`${c.url} ${String(c.init.body ?? "")}`);
      expect(sent).not.toContain("SECRET123");
      expect(sent).not.toContain("frag");
      expect(sent).not.toContain("pw@");
    }
    expect(out.result.privacy).toMatchObject({ queryStripped: true, credentialsStripped: true, fragmentStripped: true });
    expect(out.result.url).toContain("***");
  });

  it("некорректный URL → код ошибки без обращения к источникам", async () => {
    const m = mockFetch({});
    const out = await run("javascript:alert(1)", m.impl);
    expect(out).toEqual({ ok: false, code: "UNSUPPORTED_SCHEME" });
    expect(m.calls).toHaveLength(0);
  });

  describe("локальная база Phishing.Database (без ключей)", () => {
    const LIST = ["evil-phish.example", "kaspi-bonus.example"];
    const enableDb = () => {
      resetEnv({ PHISHING_DB_ENABLED: "true" });
      __setPhishingDbForTests(LIST);
    };

    it("без ключей: чистый сайт → «Низкий риск», ссылка никуда не отправлена", async () => {
      enableDb();
      const m = mockFetch({});
      const out = await runCheck({ url: "https://egov.kz/cms/ru", consent: true, privacyMode: "strip_query" }, { fetchImpl: m.impl, config: getConfig() });
      if (!out.ok) throw new Error(out.code);
      expect(out.result.sources[0]).toMatchObject({ source: "phishing_database", status: "ok", matched: false });
      expect(out.result.verdict).toBe("low");
      expect(out.result.privacy.sentToThirdParties).toBe(false);
      expect(out.result.localOnly).toBe(false);
      expect(m.calls).toHaveLength(0);
    });

    it("без ключей: домен из базы (и его поддомены) → «Опасно», категория phishing", async () => {
      enableDb();
      const m = mockFetch({});
      const out = await runCheck({ url: "https://login.evil-phish.example/verify", consent: true, privacyMode: "strip_query" }, { fetchImpl: m.impl, config: getConfig() });
      if (!out.ok) throw new Error(out.code);
      expect(out.result.verdict).toBe("dangerous");
      expect(out.result.score).toBeGreaterThanOrEqual(90);
      expect(out.result.categories).toContain("phishing");
      expect(out.result.findings.map((f) => f.id)).toContain("phishdb_listed");
      expect(m.calls).toHaveLength(0);
    });

    it("без согласия на внешние сервисы локальная база всё равно работает", async () => {
      enableDb();
      const m = mockFetch({});
      const out = await runCheck({ url: "http://kaspi-bonus.example/", consent: false, privacyMode: "strip_query" }, { fetchImpl: m.impl, config: getConfig() });
      if (!out.ok) throw new Error(out.code);
      expect(out.result.verdict).toBe("dangerous");
      expect(out.result.privacy.sentToThirdParties).toBe(false);
      expect(m.calls).toHaveLength(0);
    });

    // Совпадение по IP проверяется в phishingDatabase.test.ts (lookupHost): в тестах используются
    // только документационные диапазоны IP, а они считаются зарезервированными и наружу не проверяются.

    it("внутренние адреса в локальной базе не проверяются", async () => {
      enableDb();
      const out = await runCheck({ url: "http://192.168.0.1/", consent: true, privacyMode: "strip_query" }, { fetchImpl: mockFetch({}).impl, config: getConfig() });
      if (!out.ok) throw new Error(out.code);
      expect(out.result.sources[0].status).toBe("skipped_private");
      expect(out.result.unverifiedReason).toBe("private_address");
    });
  });
});
