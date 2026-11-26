/**
 * riskScoringService — собственный движок оценки риска CyberQorgau (0–100).
 *
 * Принципы:
 * 1. Каждый балл объясняется отдельной находкой (Finding) с кодом и параметрами.
 * 2. Совпадение с подтверждённой базой угроз → вердикт «Опасно» независимо от суммы
 *    (минимальный балл 90; разница показывается отдельной строкой confirmed_minimum).
 * 3. Эвристики — это признаки, а не доказательство: без подтверждения из базы
 *    максимальный вердикт — «Подозрительно» (с уровнем риска «высокий»).
 * 4. HTTPS не считается гарантией безопасности.
 * 5. Отсутствие в базах ≠ безопасно. «Низкий риск» возможен только если ответил
 *    хотя бы один источник, покрывающий фишинг.
 * 6. Если ни один источник не ответил — «Не удалось проверить».
 *
 * Изоморфный модуль (без сетевых вызовов).
 */
import { BRANDS, type Brand } from "@/data/brands";
import {
  ARCHIVE_EXTENSIONS,
  DECOY_EXTENSIONS,
  EXECUTABLE_EXTENSIONS,
  OFFICIAL_SHORTENERS,
  SHARED_HOSTING_SUFFIXES,
  SHORTENERS,
  SUSPICIOUS_KEYWORDS,
  SUSPICIOUS_TLDS,
} from "@/data/urlLists";
import { editDistance, hostnameToUnicode, leetSkeleton, scriptsOf, skeleton } from "@/lib/idn";
import type {
  Finding,
  FindingSeverity,
  RecommendationId,
  RiskLevel,
  SourceResult,
  ThreatCategory,
  UnverifiedReason,
  Verdict,
} from "@/lib/types";
import type { ParsedUrl } from "@/services/urlValidationService";

export const CONFIRMED_MIN_SCORE = 90;
export const MEDIUM_THRESHOLD = 30;
export const HIGH_THRESHOLD = 70;

/** Веса находок. Вынесены в одно место, чтобы модель оценки была прозрачной. */
export const WEIGHTS = {
  webrisk_social_engineering: 70,
  webrisk_malware: 70,
  webrisk_unwanted: 55,
  urlhaus_listed: 70,
  urlhaus_online: 10,
  vt_malicious: 60,
  vt_flagged_few: 20,
  vt_suspicious: 10,
  phishdb_listed: 70,
  scheme_http: 5,
  ip_host: 25,
  ip_obfuscated: 15,
  userinfo_at: 25,
  idn_domain: 5,
  mixed_script: 30,
  homograph_brand: 45,
  brand_in_subdomain: 30,
  brand_in_domain: 25,
  typosquat: 35,
  brand_in_path: 10,
  suspicious_tld: 10,
  deep_subdomains: 10,
  many_hyphens: 8,
  long_url: 5,
  suspicious_keyword_each: 5,
  suspicious_keywords_max: 15,
  shortener: 15,
  redirect_param: 15,
  nonstandard_port: 10,
  executable_download: 20,
  archive_download: 8,
  double_extension: 15,
  encoded_chars: 5,
  shared_hosting: 10,
} as const;

const f = (id: Finding["id"], points: number, severity: FindingSeverity, params?: Finding["params"]): Finding => ({
  id,
  points,
  severity,
  ...(params ? { params } : {}),
});

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Совпадает ли токен с ключевым словом бренда (правила длины см. в brands.ts). */
function tokenMatchesKeyword(token: string, kw: string): boolean {
  if (kw.length >= 6) return token.includes(kw);
  if (kw.length === 5) return token.startsWith(kw) || token.endsWith(kw);
  return token === kw;
}

function isOfficial(brand: Brand, domain: string | null, hostname: string, publicSuffix?: string | null): boolean {
  if (!domain) return false;
  if (brand.domains.some((d) => domain === d || hostname === d || hostname.endsWith(`.${d}`))) return true;
  // Глобальные бренды с сайтами в национальных зонах: google.fr, amazon.co.jp
  if (brand.anyCcTld && publicSuffix && /(^|\.)[a-z]{2}$/.test(publicSuffix)) {
    const label = domain.slice(0, domain.length - publicSuffix.length - 1);
    return brand.labels.includes(label);
  }
  return false;
}

/** Пары символов, которые легко спутать визуально (kaspl ↔ kaspi, rnicrosoft ↔ microsoft). */
const VISUAL_PAIRS = new Set(["il", "li", "l1", "1l", "i1", "1i", "o0", "0o", "e3", "3e", "a4", "4a", "s5", "5s", "uv", "vu", "nm", "mn", "gq", "qg", "ce", "ec", "rn"]);

/**
 * Похожа ли метка домена на метку бренда (опечатка / подмена символа).
 * Для коротких меток допускаются только «визуальные» подмены, пропуск/удвоение
 * буквы и перестановка соседних букв — чтобы apply.com не считался подделкой apple.com.
 */
export function isTyposquat(candidate: string, label: string): boolean {
  if (label.length < 5 || !candidate || candidate === label) return false;
  if (leetSkeleton(candidate) === label) return true;
  const dist = editDistance(candidate, label);
  if (dist === 0) return false;
  if (label.length >= 9) return dist <= 2;
  if (dist !== 1) return false;
  if (candidate.length !== label.length) {
    if (label.length >= 6) return true;
    // Короткие метки: только удвоение/пропуск повторяющейся буквы (appple, aple, kasppi)
    const [long, short] = candidate.length > label.length ? [candidate, label] : [label, candidate];
    for (let i = 0; i < long.length; i++) {
      if (long.slice(0, i) + long.slice(i + 1) === short && (long[i] === long[i - 1] || long[i] === long[i + 1])) return true;
    }
    return false;
  }
  const diff: number[] = [];
  for (let i = 0; i < label.length; i++) if (candidate[i] !== label[i]) diff.push(i);
  if (diff.length === 2 && diff[1] === diff[0] + 1) return true; // перестановка соседних букв
  if (diff.length === 1) {
    const pair = candidate[diff[0]] + label[diff[0]];
    return VISUAL_PAIRS.has(pair) || label.length >= 7;
  }
  return false;
}

function brandMentioned(brand: Brand, tokens: string[]): boolean {
  return tokens.some(
    (t) => !(brand.exclude ?? []).some((ex) => t.includes(ex)) && brand.keywords.some((kw) => tokenMatchesKeyword(t, kw)),
  );
}

function lastSegmentExtensions(pathname: string): string[] {
  let seg = pathname.split("/").filter(Boolean).pop() ?? "";
  try {
    seg = decodeURIComponent(seg);
  } catch {
    /* оставить как есть */
  }
  const parts = seg.toLowerCase().split(".");
  return parts.length > 1 ? parts.slice(1) : [];
}

/**
 * Эвристический анализ адреса. Возвращает только находки (без итогового балла).
 */
export function analyzeHeuristics(p: ParsedUrl): Finding[] {
  const out: Finding[] = [];

  // ── Внутренний адрес ────────────────────────────────────────────────────
  if (p.isPrivate) out.push(f("private_host", 0, "info", { reason: p.privateReason ?? "reserved" }));

  // ── Схема ───────────────────────────────────────────────────────────────
  if (p.scheme === "http") out.push(f("scheme_http", WEIGHTS.scheme_http, "low"));
  else out.push(f("https_not_guarantee", 0, "info"));

  // ── Логин/пароль в адресе (символ @) ────────────────────────────────────
  if (p.hasCredentials) out.push(f("userinfo_at", WEIGHTS.userinfo_at, "high", { host: p.hostname }));

  // ── IP вместо домена ────────────────────────────────────────────────────
  if (p.isIp) {
    if (!p.isPrivate) out.push(f("ip_host", WEIGHTS.ip_host, "medium", { ip: p.hostname }));
    if (p.ipObfuscated) out.push(f("ip_obfuscated", WEIGHTS.ip_obfuscated, "high", { raw: p.rawHost, ip: p.hostname }));
  }

  // ── Нестандартный порт ──────────────────────────────────────────────────
  if (p.port && !["80", "443"].includes(p.port)) {
    out.push(f("nonstandard_port", WEIGHTS.nonstandard_port, "low", { port: p.port }));
  }

  if (!p.isIp && p.domain) {
    const hostLabels = p.hostname.replace(/\.$/, "").split(".");
    const subLabels = p.subdomain ? p.subdomain.split(".").filter(Boolean) : [];
    const unicodeLabels = p.unicodeHostname.split(".");

    // ── IDN / гомографы ───────────────────────────────────────────────────
    const hasIdn = hostLabels.some((l) => l.startsWith("xn--"));
    let homographBrand: Brand | null = null;
    if (hasIdn) {
      const mixed = unicodeLabels.find((l) => {
        const s = scriptsOf(l);
        return s.size > 1 && (s.has("latin") || s.has("cyrillic") || s.has("greek"));
      });
      const regUnicode = hostnameToUnicode(p.domainWithoutSuffix ?? "").split(".").pop() ?? "";
      const sk = leetSkeleton(regUnicode);
      homographBrand =
        BRANDS.find((b) => b.labels.includes(sk) || b.domains.some((d) => skeleton(p.unicodeHostname) === d)) ?? null;
      if (homographBrand && !isOfficial(homographBrand, p.domain, p.hostname, p.publicSuffix)) {
        out.push(
          f("homograph_brand", WEIGHTS.homograph_brand, "critical", {
            brand: homographBrand.name,
            official: homographBrand.domains[0],
            unicode: p.unicodeHostname,
          }),
        );
      } else homographBrand = null;
      if (mixed) out.push(f("mixed_script", WEIGHTS.mixed_script, "high", { label: mixed }));
      // Полностью кириллический домен в кириллической зоне (.рф, .қаз) — нормальная практика.
      const allNonLatin = unicodeLabels.every((l) => !scriptsOf(l).has("latin"));
      if (!mixed && !homographBrand) {
        out.push(f("idn_domain", allNonLatin ? 0 : WEIGHTS.idn_domain, allNonLatin ? "info" : "low", { unicode: p.unicodeHostname }));
      }
    }

    // ── Бренды: опечатки, бренд в поддомене/домене/пути ────────────────────
    const regLabel = (p.domainWithoutSuffix ?? "").split(".").pop() ?? "";
    const domainTokens = tokenize(regLabel);
    const subTokens = subLabels.flatMap(tokenize);
    const pathTokens = tokenize(p.pathname);
    const brandFindings = new Map<string, Finding>();
    const keep = (brandId: string, finding: Finding) => {
      const prev = brandFindings.get(brandId);
      if (!prev || prev.points < finding.points) brandFindings.set(brandId, finding);
    };

    for (const brand of BRANDS) {
      if (homographBrand?.id === brand.id) continue;
      if (isOfficial(brand, p.domain, p.hostname, p.publicSuffix)) continue;
      const params = { brand: brand.name, official: brand.domains[0] };

      // Опечатки (typosquatting) в регистрируемой метке домена
      if (!hasIdn && brand.labels.some((label) => isTyposquat(regLabel, label))) {
        keep(brand.id, f("typosquat", WEIGHTS.typosquat, "high", { ...params, domain: p.domain }));
      }
      // Регистрируемый домен = бренд, но в чужой зоне (kaspi.xyz вместо kaspi.kz)
      if (brand.labels.includes(regLabel) || brand.keywords.includes(regLabel)) {
        keep(brand.id, f("brand_in_domain", WEIGHTS.brand_in_domain, "high", { ...params, domain: p.domain }));
      } else if (brandMentioned(brand, domainTokens)) {
        keep(brand.id, f("brand_in_domain", WEIGHTS.brand_in_domain, "high", { ...params, domain: p.domain }));
      }
      if (brandMentioned(brand, subTokens)) {
        keep(brand.id, f("brand_in_subdomain", WEIGHTS.brand_in_subdomain, "high", { ...params, domain: p.domain }));
      }
      if (!brandFindings.has(brand.id) && brandMentioned(brand, pathTokens)) {
        keep(brand.id, f("brand_in_path", WEIGHTS.brand_in_path, "medium", params));
      }
    }
    // Не более двух брендовых находок: чтобы один адрес не «набирал» баллы за счёт перечисления брендов.
    out.push(...[...brandFindings.values()].sort((a, b) => b.points - a.points).slice(0, 2));

    // ── Доменная зона ─────────────────────────────────────────────────────
    const tld = (p.publicSuffix ?? "").split(".").pop() ?? "";
    if (SUSPICIOUS_TLDS.has(tld)) out.push(f("suspicious_tld", WEIGHTS.suspicious_tld, "low", { tld: `.${tld}` }));

    // ── Сокращатели ссылок ────────────────────────────────────────────────
    if (SHORTENERS.has(p.hostname) || SHORTENERS.has(p.domain)) {
      out.push(f("shortener", WEIGHTS.shortener, "medium", { service: p.domain }));
    } else if (OFFICIAL_SHORTENERS[p.hostname] || OFFICIAL_SHORTENERS[p.domain]) {
      out.push(f("official_shortener", 0, "info", { service: OFFICIAL_SHORTENERS[p.hostname] ?? OFFICIAL_SHORTENERS[p.domain] }));
    }

    // ── Бесплатный хостинг / туннели ──────────────────────────────────────
    const shared = SHARED_HOSTING_SUFFIXES.find((s) => p.hostname === s || p.hostname.endsWith(`.${s}`));
    if (shared || p.isSharedPlatform) {
      out.push(f("shared_hosting", WEIGHTS.shared_hosting, "low", { platform: shared ?? p.publicSuffix ?? "" }));
    }

    // ── Структура домена ──────────────────────────────────────────────────
    if (subLabels.length >= 3) out.push(f("deep_subdomains", WEIGHTS.deep_subdomains, "low", { count: hostLabels.length }));
    const hyphens = (p.hostname.match(/-/g) ?? []).length;
    if (hyphens >= 3) out.push(f("many_hyphens", WEIGHTS.many_hyphens, "low", { count: hyphens }));
  }

  // ── Ключевые слова ──────────────────────────────────────────────────────
  const allTokens = [...tokenize(p.hostname), ...tokenize(p.pathname), ...tokenize(p.search)];
  const words = SUSPICIOUS_KEYWORDS.filter((kw) =>
    allTokens.some((t) => t === kw || (kw.length >= 5 && t.startsWith(kw)) || (kw.length >= 7 && t.includes(kw))),
  );
  const uniqueWords = [...new Set(words)].slice(0, 5);
  if (uniqueWords.length) {
    const pts = Math.min(WEIGHTS.suspicious_keywords_max, uniqueWords.length * WEIGHTS.suspicious_keyword_each);
    out.push(f("suspicious_keywords", pts, "low", { words: uniqueWords.join(", ") }));
  }

  // ── Перенаправления ─────────────────────────────────────────────────────
  if (p.redirectTargets.length) {
    const first = p.redirectTargets[0];
    out.push(f("redirect_param", WEIGHTS.redirect_param, "medium", { param: first.param, target: first.target }));
  }

  // ── Загрузка файлов ─────────────────────────────────────────────────────
  const exts = lastSegmentExtensions(p.pathname);
  const lastExt = exts[exts.length - 1];
  if (lastExt && EXECUTABLE_EXTENSIONS.has(lastExt)) {
    out.push(f("executable_download", WEIGHTS.executable_download, "high", { ext: `.${lastExt}` }));
    if (exts.length >= 2 && DECOY_EXTENSIONS.has(exts[exts.length - 2])) {
      out.push(f("double_extension", WEIGHTS.double_extension, "high", { ext: `.${exts.slice(-2).join(".")}` }));
    }
  } else if (lastExt && ARCHIVE_EXTENSIONS.has(lastExt)) {
    out.push(f("archive_download", WEIGHTS.archive_download, "low", { ext: `.${lastExt}` }));
  }

  // ── Длина и кодирование ─────────────────────────────────────────────────
  if (p.href.length > 200) out.push(f("long_url", WEIGHTS.long_url, "low", { length: p.href.length }));
  const encodedCount = (p.href.match(/%[0-9a-f]{2}/gi) ?? []).length;
  if (encodedCount >= 12 || /%25[0-9a-f]{2}/i.test(p.href)) {
    out.push(f("encoded_chars", WEIGHTS.encoded_chars, "low", { count: encodedCount }));
  }

  // ── Приватные параметры (только информирование) ────────────────────────
  if (p.sensitiveParams.length) out.push(f("sensitive_params", 0, "info", { params: p.sensitiveParams.join(", ") }));

  return out;
}

/** Находки, которые порождают ответы внешних источников. */
export function sourceFindings(sources: SourceResult[], vtThreshold = 3): Finding[] {
  const out: Finding[] = [];
  for (const s of sources) {
    if (s.status !== "ok" || !s.details) continue;
    const d = s.details;
    if (d.kind === "google_web_risk") {
      for (const t of d.threatTypes) {
        if (t === "SOCIAL_ENGINEERING")
          out.push(f("webrisk_social_engineering", WEIGHTS.webrisk_social_engineering, "critical", { type: t }));
        else if (t === "MALWARE") out.push(f("webrisk_malware", WEIGHTS.webrisk_malware, "critical", { type: t }));
        else if (t === "UNWANTED_SOFTWARE") out.push(f("webrisk_unwanted", WEIGHTS.webrisk_unwanted, "critical", { type: t }));
      }
    } else if (d.kind === "urlhaus" && d.found) {
      out.push(
        f("urlhaus_listed", WEIGHTS.urlhaus_listed, "critical", {
          threat: d.threat ?? "malware_download",
          status: d.urlStatus ?? "unknown",
          dateAdded: d.dateAdded ?? "",
        }),
      );
      if (d.urlStatus === "online") out.push(f("urlhaus_online", WEIGHTS.urlhaus_online, "critical"));
      if (d.payloadCount > 0) {
        const sigs = [...new Set(d.payloads.map((x) => x.signature).filter(Boolean))].slice(0, 3).join(", ");
        out.push(f("urlhaus_payloads", 0, "high", { count: d.payloadCount, signatures: sigs || "—" }));
      }
    } else if (d.kind === "phishing_database" && d.found) {
      out.push(f("phishdb_listed", WEIGHTS.phishdb_listed, "critical", { domain: d.matchedDomain ?? "" }));
    } else if (d.kind === "virustotal" && d.found && d.stats) {
      const total = d.stats.malicious + d.stats.suspicious + d.stats.harmless + d.stats.undetected;
      if (d.stats.malicious >= vtThreshold)
        out.push(f("vt_malicious", WEIGHTS.vt_malicious, "critical", { count: d.stats.malicious, total }));
      else if (d.stats.malicious > 0)
        out.push(f("vt_flagged_few", WEIGHTS.vt_flagged_few, "medium", { count: d.stats.malicious, total }));
      if (d.stats.suspicious > 0)
        out.push(f("vt_suspicious", WEIGHTS.vt_suspicious, "low", { count: d.stats.suspicious, total }));
    }
  }
  return out;
}

export function riskLevelOf(score: number): RiskLevel {
  if (score >= HIGH_THRESHOLD) return "high";
  if (score >= MEDIUM_THRESHOLD) return "medium";
  return "low";
}

export interface ScoreOutcome {
  score: number;
  heuristicScore: number;
  verdict: Verdict;
  riskLevel: RiskLevel;
  confirmed: boolean;
  unverifiedReason?: UnverifiedReason;
  findings: Finding[];
  categories: ThreatCategory[];
  recommendations: RecommendationId[];
}

const SEVERITY_ORDER: Record<FindingSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export interface ScoreContext {
  isPrivate: boolean;
  noConsent: boolean;
  offline: boolean;
  vtThreshold?: number;
}

/**
 * Итоговая оценка: объединяет эвристики и ответы источников.
 */
export function computeScore(heuristics: Finding[], sources: SourceResult[], ctx: ScoreContext): ScoreOutcome {
  const srcFindings = sourceFindings(sources, ctx.vtThreshold ?? 3);
  const findings = [...srcFindings, ...heuristics];
  const heuristicScore = Math.min(100, heuristics.reduce((s, x) => s + x.points, 0));
  const confirmed = sources.some((s) => s.status === "ok" && s.matched);

  let sum = findings.reduce((s, x) => s + x.points, 0);
  if (confirmed && sum < CONFIRMED_MIN_SCORE) {
    findings.push(f("confirmed_minimum", CONFIRMED_MIN_SCORE - sum, "critical", { min: CONFIRMED_MIN_SCORE }));
    sum = CONFIRMED_MIN_SCORE;
  }
  if (sum > 100) findings.push(f("score_capped", 0, "info", { raw: sum }));
  const score = Math.max(0, Math.min(100, sum));

  const okSources = sources.filter((s) => s.status === "ok");
  const phishingCovered = okSources.some((s) => s.coverage.includes("phishing"));

  let verdict: Verdict;
  let unverifiedReason: UnverifiedReason | undefined;
  if (confirmed) verdict = "dangerous";
  else if (okSources.length === 0) {
    verdict = "unverified";
    if (ctx.offline) unverifiedReason = "offline";
    else if (ctx.isPrivate) unverifiedReason = "private_address";
    else if (ctx.noConsent) unverifiedReason = "no_consent";
    else if (sources.every((s) => s.status === "not_configured" || s.status === "disabled")) unverifiedReason = "not_configured";
    else unverifiedReason = "all_failed";
  } else if (score >= MEDIUM_THRESHOLD) verdict = "suspicious";
  else if (phishingCovered) verdict = "low";
  else {
    verdict = "unverified";
    unverifiedReason = "no_phishing_coverage";
  }

  // Категории угроз
  const categories = new Set<ThreatCategory>();
  for (const s of sources) if (s.status === "ok") for (const t of s.threats) categories.add(t);
  if (!confirmed && heuristicScore >= MEDIUM_THRESHOLD) categories.add("suspicious_signs");

  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.points - a.points);

  return {
    score,
    heuristicScore,
    verdict,
    riskLevel: riskLevelOf(score),
    confirmed,
    unverifiedReason,
    findings,
    categories: [...categories],
    recommendations: buildRecommendations(verdict, findings, unverifiedReason, score),
  };
}

export function buildRecommendations(
  verdict: Verdict,
  findings: Finding[],
  reason: UnverifiedReason | undefined,
  score: number,
): RecommendationId[] {
  const ids = new Set(findings.map((x) => x.id));
  const rec: RecommendationId[] = [];
  const add = (r: RecommendationId) => {
    if (!rec.includes(r)) rec.push(r);
  };
  if (verdict === "dangerous") {
    add("do_not_open");
    add("no_personal_data");
    add("no_downloads");
    add("if_entered_data");
    add("report_incident");
  } else if (verdict === "suspicious") {
    if (score >= HIGH_THRESHOLD) add("do_not_open");
    add("verify_official");
    add("no_personal_data");
    add("check_sender");
    add("use_2fa");
  } else if (verdict === "low") {
    add("low_not_guarantee");
    add("check_spelling");
  } else {
    add("unverified_caution");
    if (reason === "not_configured" || reason === "no_consent" || reason === "no_phishing_coverage") add("enable_sources");
    if (reason === "all_failed" || reason === "offline") add("retry_later");
    if (reason === "private_address") add("internal_address");
    add("verify_official");
    if (score >= MEDIUM_THRESHOLD) add("no_personal_data");
  }
  if (ids.has("shortener") || ids.has("redirect_param")) add("shortener_caution");
  if (ids.has("executable_download") || ids.has("archive_download") || ids.has("urlhaus_payloads")) add("no_downloads");
  return rec;
}
