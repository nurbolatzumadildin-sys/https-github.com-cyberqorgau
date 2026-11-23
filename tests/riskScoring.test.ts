import { describe, expect, it } from "vitest";
import type { Finding, SourceResult } from "@/lib/types";
import { analyzeHeuristics, computeScore, isTyposquat } from "@/services/riskScoringService";
import { buildOfflineResult, skippedSource } from "@/services/scanCore";
import { validateUrl, type ParsedUrl } from "@/services/urlValidationService";

const parse = (u: string): ParsedUrl => {
  const r = validateUrl(u);
  if (!r.ok) throw new Error(r.code);
  return r;
};
const ids = (fs: Finding[]) => fs.map((f) => f.id);
const heur = (u: string) => analyzeHeuristics(parse(u));
const sum = (fs: Finding[]) => fs.reduce((s, f) => s + f.points, 0);

const okClean = (source: SourceResult["source"], coverage: SourceResult["coverage"]): SourceResult => ({
  source,
  status: "ok",
  matched: false,
  threats: [],
  coverage,
});
const webRiskClean = (): SourceResult => ({
  ...okClean("google_web_risk", ["phishing", "malware", "unwanted"]),
  details: { kind: "google_web_risk", threatTypes: [] },
});
const urlhausClean = (): SourceResult => ({
  ...okClean("urlhaus", ["malware"]),
  details: { kind: "urlhaus", found: false, tags: [], payloadCount: 0, payloads: [] },
});
const urlhausMatch = (): SourceResult => ({
  source: "urlhaus",
  status: "ok",
  matched: true,
  threats: ["malware"],
  coverage: ["malware"],
  details: {
    kind: "urlhaus",
    found: true,
    urlStatus: "online",
    threat: "malware_download",
    dateAdded: "2026-11-01 10:00:00 UTC",
    tags: ["elf"],
    payloadCount: 1,
    payloads: [{ fileType: "exe", signature: "TestSignature" }],
  },
});
const webRiskError = (): SourceResult => ({
  source: "google_web_risk",
  status: "error",
  matched: false,
  threats: [],
  coverage: ["phishing", "malware", "unwanted"],
  error: { code: "TIMEOUT" },
});
const ctx = { isPrivate: false, noConsent: false, offline: false };

describe("Эвристики: известные легитимные адреса не помечаются", () => {
  it.each([
    "https://kaspi.kz/shop",
    "https://www.google.com/search?q=cyber",
    "https://accounts.google.com/signin",
    "https://www.google.fr/",
    "https://halykbank.kz/",
    "https://egov.kz/cms/ru",
    "https://apply.com/",
    "https://pineapple.example.org/",
    "https://example.com/",
  ])("%s → без брендовых находок, балл < 30", (u) => {
    const fs = heur(u);
    expect(ids(fs)).not.toContain("typosquat");
    expect(ids(fs)).not.toContain("brand_in_domain");
    expect(ids(fs)).not.toContain("brand_in_subdomain");
    expect(sum(fs)).toBeLessThan(30);
  });
});

describe("Эвристики: подозрительные домены", () => {
  it("бренд в поддомене чужого домена", () => {
    const fs = heur("https://kaspi.kz.verify-account.top/login");
    expect(ids(fs)).toContain("brand_in_subdomain");
    expect(ids(fs)).toContain("suspicious_tld");
    expect(ids(fs)).toContain("suspicious_keywords");
    expect(sum(fs)).toBeGreaterThanOrEqual(30);
  });

  it("бренд в чужом домене", () => {
    expect(ids(heur("https://kaspi-bonus.xyz/"))).toContain("brand_in_domain");
    expect(ids(heur("https://egov-kz.online/posobie"))).toContain("brand_in_domain");
  });

  it("опечатки (typosquatting)", () => {
    expect(ids(heur("https://kaspl.kz/"))).toContain("typosquat");
    expect(ids(heur("https://paypa1.com/"))).toContain("typosquat");
    expect(ids(heur("https://g00gle.com/"))).toContain("typosquat");
    expect(ids(heur("https://rnicrosoft.com/"))).toContain("typosquat");
    expect(ids(heur("https://instagarm.com/"))).toContain("typosquat");
  });

  it("isTyposquat не срабатывает на обычные слова", () => {
    expect(isTyposquat("apply", "apple")).toBe(false);
    expect(isTyposquat("apples", "apple")).toBe(false);
    expect(isTyposquat("susan", "jusan")).toBe(false);
    expect(isTyposquat("appple", "apple")).toBe(true);
  });

  it("Unicode-гомограф бренда", () => {
    const fs = heur("https://раураl.com/");
    expect(ids(fs)).toContain("homograph_brand");
    expect(ids(fs)).toContain("mixed_script");
    expect(sum(fs)).toBeGreaterThanOrEqual(70);
  });

  it("полностью кириллический домен в .рф не штрафуется", () => {
    const fs = heur("https://пример.рф/");
    const idn = fs.find((f) => f.id === "idn_domain");
    expect(idn?.points).toBe(0);
  });

  it("IP вместо домена", () => {
    const fs = heur("http://203.0.114.10/secure/login");
    expect(ids(fs)).toContain("ip_host");
    expect(ids(fs)).toContain("scheme_http");
  });

  it("символ @ (логин в адресе) скрывает настоящий домен", () => {
    expect(ids(heur("https://kaspi.kz@evil.example/"))).toContain("userinfo_at");
  });

  it("сокращатель ссылок", () => {
    const fs = heur("https://bit.ly/3abcDEF");
    expect(ids(fs)).toContain("shortener");
    expect(ids(heur("https://youtu.be/abc"))).toContain("official_shortener");
  });

  it("URL с редиректом", () => {
    expect(ids(heur("https://example.com/r?next=https://evil.example/"))).toContain("redirect_param");
  });

  it("загрузка исполняемого файла и двойное расширение", () => {
    const fs = heur("https://files.example.net/Kaspi_Bonus.pdf.apk");
    expect(ids(fs)).toContain("executable_download");
    expect(ids(fs)).toContain("double_extension");
  });

  it("HTTPS — информационная находка без баллов, HTTP — 5 баллов", () => {
    const https = heur("https://example.com").find((f) => f.id === "https_not_guarantee");
    const http = heur("http://example.com").find((f) => f.id === "scheme_http");
    expect(https?.points).toBe(0);
    expect(http?.points).toBe(5);
  });
});

describe("computeScore — правила вердиктов", () => {
  it("подтверждённая угроза → «Опасно» и балл не ниже 90, даже при чистых эвристиках", () => {
    const h = heur("https://example.com/");
    const out = computeScore(h, [webRiskClean(), urlhausMatch()], ctx);
    expect(out.verdict).toBe("dangerous");
    expect(out.score).toBeGreaterThanOrEqual(90);
    expect(out.confirmed).toBe(true);
    expect(ids(out.findings)).toContain("urlhaus_listed");
    // Каждый балл объяснён: сумма баллов находок = итоговый балл (или больше, если сработал потолок)
    const total = sum(out.findings);
    expect(total === out.score || ids(out.findings).includes("score_capped")).toBe(true);
    expect(out.recommendations).toContain("do_not_open");
  });

  it("Google Web Risk SOCIAL_ENGINEERING → «Опасно», категория phishing", () => {
    const wr: SourceResult = {
      ...webRiskClean(),
      matched: true,
      threats: ["phishing"],
      details: { kind: "google_web_risk", threatTypes: ["SOCIAL_ENGINEERING"] },
    };
    const out = computeScore(heur("https://example.com/"), [wr], ctx);
    expect(out.verdict).toBe("dangerous");
    expect(out.categories).toContain("phishing");
  });

  it("нет ни одного ответившего источника → «Не удалось проверить»", () => {
    const out = computeScore(heur("https://example.com/"), [webRiskError(), skippedSource("urlhaus", "not_configured")], ctx);
    expect(out.verdict).toBe("unverified");
    expect(out.unverifiedReason).toBe("all_failed");
  });

  it("сильные эвристики без источников → всё равно «Не удалось проверить» (но балл сохраняется)", () => {
    const h = heur("https://раураl.com/login");
    const out = computeScore(h, [webRiskError()], ctx);
    expect(out.verdict).toBe("unverified");
    expect(out.score).toBeGreaterThanOrEqual(70);
  });

  it("отсутствие в базах + источник фишинга ответил → «Низкий риск»", () => {
    const out = computeScore(heur("https://example.com/"), [webRiskClean(), urlhausClean()], ctx);
    expect(out.verdict).toBe("low");
    expect(out.recommendations).toContain("low_not_guarantee");
  });

  it("ответил только URLhaus (не покрывает фишинг) → нельзя сказать «низкий риск»", () => {
    const out = computeScore(heur("https://example.com/"), [webRiskError(), urlhausClean()], ctx);
    expect(out.verdict).toBe("unverified");
    expect(out.unverifiedReason).toBe("no_phishing_coverage");
  });

  it("подозрительные признаки без подтверждения → «Подозрительно», не «Опасно»", () => {
    const out = computeScore(heur("https://kaspi.kz.verify-account.top/login"), [webRiskClean(), urlhausClean()], ctx);
    expect(out.verdict).toBe("suspicious");
    expect(out.confirmed).toBe(false);
    expect(out.categories).toContain("suspicious_signs");
  });

  it("высокий балл без подтверждения → «Подозрительно» с уровнем риска «высокий»", () => {
    const out = computeScore(heur("https://раураl.com/login"), [webRiskClean()], ctx);
    expect(out.verdict).toBe("suspicious");
    expect(out.riskLevel).toBe("high");
  });

  it("уровни риска: 0–29 / 30–69 / 70–100", async () => {
    const { riskLevelOf } = await import("@/services/riskScoringService");
    expect(riskLevelOf(0)).toBe("low");
    expect(riskLevelOf(29)).toBe("low");
    expect(riskLevelOf(30)).toBe("medium");
    expect(riskLevelOf(69)).toBe("medium");
    expect(riskLevelOf(70)).toBe("high");
    expect(riskLevelOf(100)).toBe("high");
  });

  it("VirusTotal: порог движков определяет подтверждение", () => {
    const vt = (malicious: number): SourceResult => ({
      source: "virustotal",
      status: "ok",
      matched: malicious >= 3,
      threats: malicious >= 3 ? ["malicious"] : [],
      coverage: ["phishing", "malware"],
      details: { kind: "virustotal", found: true, submitAllowed: false, stats: { malicious, suspicious: 0, harmless: 60, undetected: 10, timeout: 0 } },
    });
    expect(computeScore(heur("https://example.com/"), [vt(5)], ctx).verdict).toBe("dangerous");
    const few = computeScore(heur("https://example.com/"), [vt(1)], ctx);
    expect(few.verdict).not.toBe("dangerous");
    expect(ids(few.findings)).toContain("vt_flagged_few");
  });
});

describe("Офлайн-режим", () => {
  it("локальный анализ честно помечен как неполная проверка", () => {
    const r = buildOfflineResult(parse("https://kaspi-bonus.xyz/login"));
    expect(r.verdict).toBe("unverified");
    expect(r.unverifiedReason).toBe("offline");
    expect(r.localOnly).toBe(true);
    expect(r.sources.every((s) => s.status === "skipped_offline")).toBe(true);
    expect(r.score).toBeGreaterThan(0);
  });
});

describe("Отображение Unicode-доменов (регрессия)", () => {
  it("результат показывает домен в Unicode, а ASCII-форма остаётся в url", async () => {
    const { buildResult } = await import("@/services/scanCore");
    const r = buildResult({
      parsed: parse("http://раураl.com/login"),
      sources: [],
      privacy: { mode: "full", sentToThirdParties: false, queryStripped: false, credentialsStripped: false, fragmentStripped: false },
      ctx: { isPrivate: false, noConsent: false, offline: false },
    });
    expect(r.displayUrl).toBe("http://раураl.com/login");
    expect(r.url.startsWith("http://xn--")).toBe(true);
  });

  it("пароль в адресе маскируется без перекодирования домена", async () => {
    const { maskCredentials } = await import("@/services/scanCore");
    expect(maskCredentials("https://user:secret@пример.рф/a")).toBe("https://user:***@пример.рф/a");
    expect(maskCredentials("https://example.com/a?x=user:pw@b")).toBe("https://example.com/a?x=user:pw@b");
  });
});
