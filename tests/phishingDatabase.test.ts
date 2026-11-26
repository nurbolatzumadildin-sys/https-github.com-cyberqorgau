import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  __setPhishingDbForTests,
  checkPhishingDatabase,
  isExcludedEntry,
  lookupHost,
  parsePhishingList,
  PHISHING_DB_URL,
} from "@/services/phishingDatabaseService";
import { mockFetch, resetEnv } from "./helpers";

/** Фиктивный список: 1500 доменов в зарезервированной зоне .example (не реальные сайты). */
const bigList = (extra: string[] = []) =>
  ["# Phishing.Database test fixture", ...Array.from({ length: 1500 }, (_, i) => `phish-${i}.example`), ...extra].join("\n");

beforeEach(() => {
  resetEnv({ PHISHING_DB_ENABLED: "true" });
  process.env.CQ_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), "cq-phishdb-"));
  __setPhishingDbForTests(null);
});

describe("Phishing.Database: разбор списка", () => {
  it("игнорирует платформы, публичные суффиксы и официальные домены брендов", () => {
    for (const e of ["sites.google.com", "telegra.ph", "github.io", "weebly.com", "kaspi.kz", "docs.google.com", "accounts.google.com", "bit.ly", "egov.kz"]) {
      expect(isExcludedEntry(e), e).toBe(true);
    }
    for (const e of ["kaspi-bonus.xyz", "evil.github.io", "login-halyk.000webhostapp.com", "203.0.113.5"]) {
      expect(isExcludedEntry(e), e).toBe(false);
    }
  });

  it("пропускает комментарии и мусор, убирает www.", () => {
    const set = parsePhishingList("# comment\n\nWWW.Evil.Example\nnot a domain\nhttps://x.example/\nsites.google.com\nok-site.example.\n");
    expect([...set].sort()).toEqual(["evil.example", "ok-site.example"]);
  });
});

describe("Phishing.Database: поиск", () => {
  const set = parsePhishingList(["evil.example", "tenant-a.github.io", "198.51.100.7", "deep.sub.bad.example"].join("\n"));

  it("находит домен и его поддомены", () => {
    expect(lookupHost(set, "evil.example")).toBe("evil.example");
    expect(lookupHost(set, "login.secure.evil.example")).toBe("evil.example");
    expect(lookupHost(set, "www.evil.example")).toBe("evil.example");
  });

  it("не распространяет совпадение вверх (bad.example не опасен из-за deep.sub.bad.example)", () => {
    expect(lookupHost(set, "bad.example")).toBeNull();
    expect(lookupHost(set, "x.deep.sub.bad.example")).toBe("deep.sub.bad.example");
  });

  it("на платформах совпадает только конкретный арендатор", () => {
    expect(lookupHost(set, "tenant-a.github.io")).toBe("tenant-a.github.io");
    expect(lookupHost(set, "tenant-b.github.io")).toBeNull();
  });

  it("IP — точное совпадение", () => {
    expect(lookupHost(set, "198.51.100.7")).toBe("198.51.100.7");
    expect(lookupHost(set, "198.51.100.8")).toBeNull();
  });
});

describe("Phishing.Database: загрузка и кэш", () => {
  it("скачивает список с разрешённого адреса, проверяет и сохраняет кэш на диск", async () => {
    const m = mockFetch({
      "raw.githubusercontent.com": () => new Response(bigList(["kaspi-bonus.example"]), { status: 200, headers: { etag: '"v1"' } }),
    });
    const r = await checkPhishingDatabase("pay.kaspi-bonus.example", { fetchImpl: m.impl });
    expect(m.calls[0].url).toBe(PHISHING_DB_URL);
    expect(m.calls[0].init.redirect).toBe("error");
    expect(r).toMatchObject({ status: "ok", matched: true, threats: ["phishing"], details: { kind: "phishing_database", matchedDomain: "kaspi-bonus.example", entries: 1501 } });
    const cached = readFileSync(path.join(process.env.CQ_DATA_DIR!, "phishing-domains.txt"), "utf8");
    expect(cached).toContain("kaspi-bonus.example");

    // Новый процесс: база берётся из кэша на диске, без сети
    __setPhishingDbForTests(null);
    const offline = mockFetch({});
    const r2 = await checkPhishingDatabase("kaspi-bonus.example", { fetchImpl: offline.impl });
    expect(r2.matched).toBe(true);
    expect(offline.calls).toHaveLength(0);
  });

  it("сеть недоступна и кэша нет → честная ошибка, а не «чисто»", async () => {
    const r = await checkPhishingDatabase("anything.example", { fetchImpl: mockFetch({}).impl, waitMs: 2000 });
    expect(r.status).toBe("error");
    expect(r.matched).toBe(false);
    expect(r.error?.code).toBe("NETWORK");
  });

  it("подозрительно маленький (обрезанный) список отвергается", async () => {
    const m = mockFetch({ "raw.githubusercontent.com": () => new Response("evil.example\n", { status: 200 }) });
    const r = await checkPhishingDatabase("evil.example", { fetchImpl: m.impl, waitMs: 2000 });
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("BAD_RESPONSE");
  });

  it("выключается переменной PHISHING_DB_ENABLED=false", async () => {
    process.env.PHISHING_DB_ENABLED = "false";
    const m = mockFetch({});
    expect((await checkPhishingDatabase("evil.example", { fetchImpl: m.impl })).status).toBe("disabled");
    expect(m.calls).toHaveLength(0);
  });
});
