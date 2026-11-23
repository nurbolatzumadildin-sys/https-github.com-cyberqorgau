/**
 * urlValidationService — разбор, нормализация и валидация URL.
 *
 * Важно: сервис НИКОГДА не выполняет сетевых запросов к проверяемому адресу.
 * Он работает только со строкой. Поэтому SSRF через проверяемый URL невозможен
 * по построению; дополнительно внутренние адреса помечаются и не передаются
 * внешним сервисам (см. scanOrchestrator).
 *
 * Изоморфный модуль: используется и на сервере, и в браузере (мгновенная
 * валидация ввода и офлайн-анализ).
 */
import { parse as parseDomain } from "tldts";
import { hostnameToUnicode } from "@/lib/idn";
import { INTERNAL_TLDS, REDIRECT_PARAMS, SENSITIVE_PARAMS } from "@/data/urlLists";
import type { UrlErrorCode } from "@/lib/types";

export const MAX_URL_LENGTH = 2048;

export type PrivateReason = "localhost" | "loopback" | "private_ip" | "link_local" | "reserved" | "internal_tld";

export interface ParsedUrl {
  ok: true;
  /** Нормализованный href (WHATWG URL, хост в punycode). */
  href: string;
  /** Тот же адрес, но с хостом в Unicode. */
  displayHref: string;
  scheme: "http" | "https";
  schemeAdded: boolean;
  hostname: string;
  unicodeHostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  hasCredentials: boolean;
  isIp: boolean;
  ipVersion?: 4 | 6;
  /** IP записан в нестандартной форме (десятичной, шестнадцатеричной, восьмеричной). */
  ipObfuscated: boolean;
  rawHost: string;
  isPrivate: boolean;
  privateReason?: PrivateReason;
  /** Регистрируемый домен (eTLD+1), например kaspi.kz. */
  domain: string | null;
  domainWithoutSuffix: string | null;
  subdomain: string | null;
  publicSuffix: string | null;
  /** Суффикс из «частной» части Public Suffix List (github.io, vercel.app и т.п.). */
  isSharedPlatform: boolean;
  sensitiveParams: string[];
  redirectTargets: Array<{ param: string; target: string }>;
}

export interface UrlValidationError {
  ok: false;
  code: UrlErrorCode;
}

export type UrlValidationResult = ParsedUrl | UrlValidationError;

const NON_WEB_SCHEMES =
  /^(javascript|data|vbscript|file|blob|about|mailto|tel|sms|smsto|mms|ftp|ftps|sftp|ws|wss|intent|chrome|chrome-extension|edge|content|market|geo|magnet|irc|ssh|telnet|git|news|nntp|ldap|wifi|bitcoin|ethereum|matmsg|mecard|begin|otpauth|whatsapp|tg|viber|skype|zoommtg):/i;
const HAS_SCHEME = /^([a-z][a-z0-9+.-]*):\/\//i;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Извлекает «сырую» запись хоста из исходной строки, как её ввёл пользователь. */
function extractRawHost(input: string): string {
  let rest = input.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^\/\//, "");
  const end = rest.search(/[/?#\\]/);
  if (end >= 0) rest = rest.slice(0, end);
  const at = rest.lastIndexOf("@");
  if (at >= 0) rest = rest.slice(at + 1);
  if (rest.startsWith("[")) return rest.slice(0, rest.indexOf("]") + 1);
  const colon = rest.lastIndexOf(":");
  if (colon >= 0) rest = rest.slice(0, colon);
  return rest.toLowerCase();
}

export function classifyIpv4(ip: string): PrivateReason | null {
  const m = IPV4.exec(ip);
  if (!m) return null;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a === 127) return "loopback";
  if (a === 10) return "private_ip";
  if (a === 172 && b >= 16 && b <= 31) return "private_ip";
  if (a === 192 && b === 168) return "private_ip";
  if (a === 169 && b === 254) return "link_local";
  if (a === 100 && b >= 64 && b <= 127) return "private_ip"; // CGNAT
  if (a === 0) return "reserved";
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return "reserved";
  if (a === 198 && (b === 18 || b === 19)) return "reserved";
  if (a === 198 && b === 51 && c === 100) return "reserved";
  if (a === 203 && b === 0 && c === 113) return "reserved";
  if (a >= 224) return "reserved"; // multicast, 240/4, broadcast
  return null;
}

export function classifyIpv6(host: string): PrivateReason | null {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "::1") return "loopback";
  if (h === "::") return "reserved";
  if (/^f[cd][0-9a-f]{0,2}:/.test(h)) return "private_ip"; // fc00::/7
  if (/^fe[89ab][0-9a-f]?:/.test(h)) return "link_local"; // fe80::/10
  if (/^ff[0-9a-f]{0,2}:/.test(h)) return "reserved"; // multicast
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mapped) return classifyIpv4(mapped[1]);
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return classifyIpv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return null;
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v.replace(/\+/g, " "));
  } catch {
    return v;
  }
}

function looksLikeUrl(v: string): boolean {
  return /^(https?:)?\/\/[^\s/]+/i.test(v) || /^www\.[^\s/]+\.[a-z]{2,}/i.test(v);
}

const JWT_LIKE = /^eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}/;
const EMAIL_LIKE = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

/**
 * Проверяет и нормализует пользовательский ввод.
 * Принимает адреса без схемы (example.kz → https://example.kz/).
 */
export function validateUrl(rawInput: string): UrlValidationResult {
  const input = (rawInput ?? "").trim();
  if (!input) return { ok: false, code: "EMPTY" };
  if (input.length > MAX_URL_LENGTH) return { ok: false, code: "TOO_LONG" };
  if (CONTROL_CHARS.test(input)) return { ok: false, code: "CONTROL_CHARS" };

  let candidate = input;
  let schemeAdded = false;
  const schemeMatch = HAS_SCHEME.exec(input);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") return { ok: false, code: "UNSUPPORTED_SCHEME" };
  } else if (NON_WEB_SCHEMES.test(input)) {
    return { ok: false, code: "UNSUPPORTED_SCHEME" };
  } else if (input.startsWith("//")) {
    candidate = `https:${input}`;
    schemeAdded = true;
  } else {
    candidate = `https://${input}`;
    schemeAdded = true;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, code: "INVALID_URL" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, code: "UNSUPPORTED_SCHEME" };
  const hostname = url.hostname.toLowerCase();
  if (!hostname) return { ok: false, code: "INVALID_HOST" };
  if (url.href.length > MAX_URL_LENGTH) return { ok: false, code: "TOO_LONG" };

  const isIpv6 = hostname.startsWith("[");
  const isIpv4 = IPV4.test(hostname);
  const isIp = isIpv4 || isIpv6;

  if (!isIp) {
    if (hostname.length > 253) return { ok: false, code: "INVALID_HOST" };
    const labels = hostname.replace(/\.$/, "").split(".");
    if (labels.some((l) => l.length === 0 || l.length > 63)) return { ok: false, code: "INVALID_HOST" };
    if (labels.some((l) => !/^[a-z0-9_-]+$/.test(l))) return { ok: false, code: "INVALID_HOST" };
    // Одиночное слово без зоны (например «hello») — это не адрес сайта.
    if (labels.length < 2 && hostname !== "localhost") return { ok: false, code: "INVALID_HOST" };
  }

  const rawHost = extractRawHost(input);
  const ipObfuscated = isIpv4 && rawHost !== hostname;

  let privateReason: PrivateReason | null = null;
  if (isIpv4) privateReason = classifyIpv4(hostname);
  else if (isIpv6) privateReason = classifyIpv6(hostname);
  else {
    const tld = hostname.replace(/\.$/, "").split(".").pop() ?? "";
    if (hostname === "localhost" || hostname.endsWith(".localhost")) privateReason = "localhost";
    else if (INTERNAL_TLDS.has(tld) || hostname.endsWith(".home.arpa")) privateReason = "internal_tld";
  }

  const info = parseDomain(hostname, { allowPrivateDomains: true, detectIp: true });
  const icann = parseDomain(hostname, { allowPrivateDomains: false, detectIp: true });
  const isSharedPlatform = Boolean(info.publicSuffix && icann.publicSuffix && info.publicSuffix !== icann.publicSuffix);

  // Анализ параметров запроса
  const sensitive = new Set<string>();
  const redirectTargets: Array<{ param: string; target: string }> = [];
  for (const [rawKey, rawValue] of url.searchParams) {
    const key = rawKey.toLowerCase();
    const value = rawValue.trim();
    if (SENSITIVE_PARAMS.has(key) && value) sensitive.add(rawKey);
    else if (JWT_LIKE.test(value) || EMAIL_LIKE.test(safeDecode(value))) sensitive.add(rawKey);
    if (REDIRECT_PARAMS.has(key)) {
      const decoded = safeDecode(value);
      if (looksLikeUrl(decoded)) redirectTargets.push({ param: rawKey, target: decoded.slice(0, 300) });
    }
  }
  // URL, вложенный прямо в путь: /redirect/https://other.example/
  const pathDecoded = safeDecode(url.pathname);
  const embedded = /(https?:\/\/[^\s]+)/i.exec(pathDecoded.slice(1));
  if (embedded) redirectTargets.push({ param: "path", target: embedded[1].slice(0, 300) });

  const unicodeHostname = isIp ? hostname : hostnameToUnicode(hostname);
  const displayHref = unicodeHostname !== hostname ? url.href.replace(url.host, url.host.replace(hostname, unicodeHostname)) : url.href;

  return {
    ok: true,
    href: url.href,
    displayHref,
    scheme: url.protocol === "https:" ? "https" : "http",
    schemeAdded,
    hostname,
    unicodeHostname,
    port: url.port,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    hasCredentials: Boolean(url.username || url.password),
    isIp,
    ipVersion: isIpv4 ? 4 : isIpv6 ? 6 : undefined,
    ipObfuscated,
    rawHost,
    isPrivate: privateReason !== null,
    privateReason: privateReason ?? undefined,
    domain: isIp ? null : info.domain,
    domainWithoutSuffix: isIp ? null : info.domainWithoutSuffix,
    subdomain: isIp ? null : info.subdomain || null,
    publicSuffix: isIp ? null : info.publicSuffix,
    isSharedPlatform,
    sensitiveParams: [...sensitive],
    redirectTargets,
  };
}

/**
 * Готовит адрес для передачи внешним сервисам:
 * - всегда удаляет фрагмент (#...) — он не нужен базам угроз и может содержать токены;
 * - всегда удаляет логин/пароль из URL;
 * - по выбору пользователя удаляет параметры запроса.
 */
export function prepareForThirdParty(parsed: ParsedUrl, stripQuery: boolean) {
  const url = new URL(parsed.href);
  const fragmentStripped = url.hash !== "";
  const credentialsStripped = Boolean(url.username || url.password);
  const queryStripped = stripQuery && url.search !== "";
  url.hash = "";
  url.username = "";
  url.password = "";
  if (stripQuery) url.search = "";
  return { url: url.href, fragmentStripped, credentialsStripped, queryStripped };
}
