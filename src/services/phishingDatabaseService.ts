import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parse as parseDomain } from "tldts";
import { BRANDS } from "@/data/brands";
import { OFFICIAL_SHORTENERS, SHARED_HOSTING_SUFFIXES, SHORTENERS } from "@/data/urlLists";
import { errorCodeFromException, safeFetch, type FetchLike } from "@/server/http";
import { log } from "@/server/logger";
import type { PhishingDatabaseDetails, SourceErrorCode, SourceResult } from "@/lib/types";

/**
 * phishingDatabaseService — локальная проверка по открытой базе фишинговых доменов
 * Phishing.Database (https://github.com/Phishing-Database/Phishing.Database, лицензия MIT).
 *
 * Не требует API-ключа. Сервер скачивает список активных фишинговых доменов
 * (~400 тыс.) и сверяет адреса ЛОКАЛЬНО — проверяемая ссылка никуда не отправляется,
 * поэтому источник работает и без согласия на передачу адресов внешним сервисам.
 */
export const PHISHING_DB_URL =
  "https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt";
export const PHISHING_DB_HOME = "https://github.com/Phishing-Database/Phishing.Database";

const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_AFTER_ERROR_MS = 5 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const MAX_BYTES = 40 * 1024 * 1024;
const LIST_FILE = "phishing-domains.txt";
const META_FILE = "phishing-domains.meta.json";

/**
 * Площадки, где одна вредоносная страница не делает опасными всех пользователей
 * (Google Sites, Telegraph, GitHub Pages…). Такие записи базы игнорируются целиком —
 * иначе любая ссылка на Google Docs стала бы «опасной».
 */
const PLATFORM_DOMAINS = new Set<string>([
  "sites.google.com", "docs.google.com", "drive.google.com", "script.google.com", "storage.googleapis.com",
  "firebasestorage.googleapis.com", "telegra.ph", "t.me", "github.com", "github.io", "gitlab.io",
  "raw.githubusercontent.com", "notion.site", "canva.com", "canva.site", "linktr.ee", "dropbox.com",
  "dl.dropboxusercontent.com", "onedrive.live.com", "1drv.ms", "sharepoint.com", "box.com", "wetransfer.com",
  "mega.nz", "web.archive.org", "forms.office.com", "ipfs.io", "dweb.link", "weebly.com", "weeblysite.com",
  "wixsite.com", "blogspot.com", "wordpress.com", "amazonaws.com", "cloudfront.net", "appspot.com",
  "godaddysites.com", "hubspot.com", "hs-sites.com", "typeform.com", "jotform.com", "googleusercontent.com",
  "pinata.cloud", "medium.com", "tumblr.com", "pastebin.com", "discord.com", "discord.gg",
  ...SHARED_HOSTING_SUFFIXES,
  ...SHORTENERS,
  ...Object.keys(OFFICIAL_SHORTENERS),
]);

const OFFICIAL_DOMAINS = BRANDS.flatMap((b) => b.domains);
const DOMAIN_RE = /^[a-z0-9_]([a-z0-9_-]{0,62})(\.[a-z0-9_]([a-z0-9_-]{0,62}))*$/;
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

const stripWww = (h: string) => (h.startsWith("www.") ? h.slice(4) : h);

/** Нужно ли игнорировать запись базы (платформа, публичный суффикс, официальный домен бренда). */
export function isExcludedEntry(entry: string): boolean {
  if (PLATFORM_DOMAINS.has(entry)) return true;
  if (OFFICIAL_DOMAINS.some((d) => entry === d || entry.endsWith(`.${d}`))) return true;
  if (IPV4_RE.test(entry)) return false;
  const info = parseDomain(entry, { allowPrivateDomains: true });
  // Сама зона или платформа из Public Suffix List (например, github.io) — не домен сайта.
  if (!info.domain || entry === info.publicSuffix) return true;
  return false;
}

/** Разбор файла базы: одна запись на строку, комментарии «#». */
export function parsePhishingList(text: string): Set<string> {
  const set = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().toLowerCase().replace(/\.$/, "");
    if (!line || line.startsWith("#") || line.length > 253) continue;
    if (!DOMAIN_RE.test(line)) continue;
    const entry = stripWww(line);
    if (isExcludedEntry(entry)) continue;
    set.add(entry);
  }
  return set;
}

/**
 * Ищет хост в базе: сам хост и его родительские домены до регистрируемого
 * (a.b.evil.com → b.evil.com → evil.com). Возвращает совпавшую запись.
 */
export function lookupHost(set: Set<string>, hostname: string): string | null {
  const host = stripWww(hostname.toLowerCase().replace(/\.$/, ""));
  if (!host) return null;
  if (IPV4_RE.test(host)) return set.has(host) ? host : null;
  const registrable = parseDomain(host, { allowPrivateDomains: true }).domain;
  let h = host;
  for (;;) {
    if (set.has(h)) return h;
    if (!registrable || h === registrable || !h.includes(".")) return null;
    h = h.slice(h.indexOf(".") + 1);
  }
}

// ── Состояние (одно на процесс сервера) ─────────────────────────────────────
interface DbState {
  set: Set<string> | null;
  updatedAt: string | null;
  etag: string | null;
  loading: Promise<void> | null;
  diskLoaded: boolean;
  lastAttempt: number;
  lastError: SourceErrorCode | null;
}

const g = globalThis as unknown as { __cqPhishDb?: DbState };
const state: DbState = (g.__cqPhishDb ??= {
  set: null,
  updatedAt: null,
  etag: null,
  loading: null,
  diskLoaded: false,
  lastAttempt: 0,
  lastError: null,
});

export function phishingDbEnabled(): boolean {
  return (process.env.PHISHING_DB_ENABLED ?? "true").trim().toLowerCase() !== "false";
}

function dataDir(): string {
  return process.env.CQ_DATA_DIR?.trim() || path.join(os.tmpdir(), "cyberqorgau");
}

async function loadFromDisk(): Promise<void> {
  state.diskLoaded = true;
  try {
    const [text, metaRaw] = await Promise.all([
      readFile(path.join(dataDir(), LIST_FILE), "utf8"),
      readFile(path.join(dataDir(), META_FILE), "utf8").catch(() => "{}"),
    ]);
    const meta = JSON.parse(metaRaw) as { etag?: string; updatedAt?: string };
    const set = parsePhishingList(text);
    if (set.size > 0) {
      state.set = set;
      state.updatedAt = meta.updatedAt ?? null;
      state.etag = meta.etag ?? null;
      log.info("phishdb.loaded_cache", { count: set.size });
    }
  } catch {
    /* кэша ещё нет — будет загрузка из сети */
  }
}

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return res.text();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error("too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function download(fetchImpl?: FetchLike): Promise<void> {
  state.lastAttempt = Date.now();
  const started = Date.now();
  let res: Response;
  try {
    res = await safeFetch(
      PHISHING_DB_URL,
      {
        method: "GET",
        headers: { Accept: "text/plain", ...(state.etag && state.set ? { "If-None-Match": state.etag } : {}) },
        timeoutMs: DOWNLOAD_TIMEOUT_MS,
      },
      fetchImpl,
    );
  } catch (err) {
    state.lastError = errorCodeFromException(err);
    log.warn("phishdb.download_failed", { code: state.lastError });
    return;
  }
  const now = new Date().toISOString();
  if (res.status === 304 && state.set) {
    state.updatedAt = now;
    state.lastError = null;
    await writeMeta(now).catch(() => undefined);
    return;
  }
  if (!res.ok) {
    state.lastError = res.status === 429 ? "RATE_LIMIT" : "UPSTREAM";
    log.warn("phishdb.download_failed", { httpStatus: res.status, code: state.lastError });
    return;
  }
  let text: string;
  try {
    text = await readLimited(res);
  } catch {
    state.lastError = "BAD_RESPONSE";
    return;
  }
  const set = parsePhishingList(text);
  if (set.size < 1000) {
    // Подозрительно маленький список (обрыв, подмена) — оставляем прежнюю версию.
    state.lastError = "BAD_RESPONSE";
    log.warn("phishdb.list_too_small", { count: set.size });
    return;
  }
  state.set = set;
  state.updatedAt = now;
  state.etag = res.headers.get("etag");
  state.lastError = null;
  log.info("phishdb.updated", { count: set.size, durationMs: Date.now() - started });
  try {
    await mkdir(dataDir(), { recursive: true });
    const tmp = path.join(dataDir(), `${LIST_FILE}.tmp`);
    await writeFile(tmp, text, "utf8");
    await rename(tmp, path.join(dataDir(), LIST_FILE));
    await writeMeta(now);
  } catch {
    log.warn("phishdb.cache_write_failed", {});
  }
}

async function writeMeta(updatedAt: string) {
  await mkdir(dataDir(), { recursive: true });
  await writeFile(path.join(dataDir(), META_FILE), JSON.stringify({ etag: state.etag, updatedAt }), "utf8");
}

/** Загружает базу (кэш → сеть) и запускает обновление, если она устарела. */
export function ensurePhishingDb(fetchImpl?: FetchLike): Promise<void> {
  if (state.loading) return state.loading;
  const stale = !state.updatedAt || Date.now() - Date.parse(state.updatedAt) > REFRESH_MS;
  const mayRetry = Date.now() - state.lastAttempt > (state.lastError ? RETRY_AFTER_ERROR_MS : 0);
  if (state.diskLoaded && !(stale && mayRetry)) return Promise.resolve();
  state.loading = (async () => {
    if (!state.diskLoaded) await loadFromDisk();
    const isStale = !state.updatedAt || Date.now() - Date.parse(state.updatedAt) > REFRESH_MS;
    if (isStale && Date.now() - state.lastAttempt > (state.lastError ? RETRY_AFTER_ERROR_MS : 0)) await download(fetchImpl);
  })().finally(() => {
    state.loading = null;
  });
  return state.loading;
}

/** Запуск при старте сервера (instrumentation) и периодическое обновление. */
export function warmUpPhishingDb(): void {
  if (!phishingDbEnabled()) return;
  void ensurePhishingDb();
  const timer = setInterval(() => void ensurePhishingDb(), 60 * 60 * 1000);
  timer.unref?.();
}

export function phishingDbStatus() {
  return {
    enabled: phishingDbEnabled(),
    ready: Boolean(state.set),
    entries: state.set?.size ?? 0,
    updatedAt: state.updatedAt,
  };
}

const base = (): Pick<SourceResult, "source" | "coverage"> => ({ source: "phishing_database", coverage: ["phishing"] });

export async function checkPhishingDatabase(
  hostname: string,
  opts: { fetchImpl?: FetchLike; waitMs?: number } = {},
): Promise<SourceResult> {
  if (!phishingDbEnabled()) return { ...base(), status: "disabled", matched: false, threats: [] };
  const started = Date.now();
  const pending = ensurePhishingDb(opts.fetchImpl);
  if (!state.set) {
    // Первый запуск: ждём загрузку базы, но не дольше waitMs.
    await Promise.race([pending, new Promise((r) => setTimeout(r, opts.waitMs ?? 20_000))]);
  }
  if (!state.set) {
    return { ...base(), status: "error", matched: false, threats: [], error: { code: state.lastError ?? "NOT_READY" }, durationMs: Date.now() - started };
  }
  const match = lookupHost(state.set, hostname);
  const details: PhishingDatabaseDetails = {
    kind: "phishing_database",
    found: Boolean(match),
    ...(match ? { matchedDomain: match } : {}),
    entries: state.set.size,
    ...(state.updatedAt ? { updatedAt: state.updatedAt } : {}),
  };
  return {
    ...base(),
    status: "ok",
    matched: Boolean(match),
    threats: match ? ["phishing"] : [],
    details,
    durationMs: Date.now() - started,
  };
}

/** Только для тестов. */
export function __setPhishingDbForTests(domains: string[] | null, updatedAt = new Date().toISOString()) {
  state.set = domains ? parsePhishingList(domains.join("\n")) : null;
  state.updatedAt = domains ? updatedAt : null;
  state.etag = null;
  state.loading = null;
  state.diskLoaded = Boolean(domains);
  state.lastAttempt = domains ? Date.now() : 0;
  state.lastError = null;
}
