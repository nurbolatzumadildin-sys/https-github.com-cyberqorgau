/**
 * Сборка итогового CheckResult. Изоморфный модуль: используется сервером
 * (полная проверка) и браузером (офлайн — только локальный анализ, без
 * выдачи его за полноценную проверку).
 */
import type { CheckResult, Coverage, PrivacyApplied, SourceId, SourceResult, SourceStatus } from "@/lib/types";
import { analyzeHeuristics, computeScore, type ScoreContext } from "@/services/riskScoringService";
import type { ParsedUrl } from "@/services/urlValidationService";

export const SOURCE_COVERAGE: Record<SourceId, Coverage[]> = {
  phishing_database: ["phishing"],
  google_web_risk: ["phishing", "malware", "unwanted"],
  urlhaus: ["malware"],
  virustotal: ["phishing", "malware"],
};

export function skippedSource(source: SourceId, status: SourceStatus): SourceResult {
  return { source, status, matched: false, threats: [], coverage: SOURCE_COVERAGE[source] };
}

/**
 * Скрывает пароль в адресе вида https://user:pass@host при отображении.
 * Работает со строкой (без new URL), чтобы не превращать Unicode-домен обратно в punycode.
 */
export function maskCredentials(href: string): string {
  return href.replace(/^(https?:\/\/[^/?#@:]*:)[^/?#@]*@/i, "$1***@");
}

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildResult(args: {
  parsed: ParsedUrl;
  sources: SourceResult[];
  privacy: PrivacyApplied;
  ctx: ScoreContext;
  localOnly?: boolean;
  now?: Date;
}): CheckResult {
  const heuristics = analyzeHeuristics(args.parsed);
  const outcome = computeScore(heuristics, args.sources, args.ctx);
  return {
    id: randomId(),
    version: 1,
    url: maskCredentials(args.parsed.href),
    displayUrl: maskCredentials(args.parsed.displayHref),
    hostname: args.parsed.unicodeHostname,
    checkedAt: (args.now ?? new Date()).toISOString(),
    verdict: outcome.verdict,
    riskLevel: outcome.riskLevel,
    score: outcome.score,
    heuristicScore: outcome.heuristicScore,
    confirmed: outcome.confirmed,
    ...(outcome.unverifiedReason ? { unverifiedReason: outcome.unverifiedReason } : {}),
    findings: outcome.findings,
    sources: args.sources,
    categories: outcome.categories,
    recommendations: outcome.recommendations,
    privacy: args.privacy,
    embeddedUrls: args.parsed.redirectTargets.map((r) => r.target).slice(0, 5),
    localOnly: Boolean(args.localOnly),
  };
}

/** Локальный (офлайн) анализ — честно помечается как неполная проверка. */
export function buildOfflineResult(parsed: ParsedUrl): CheckResult {
  const sources = (["phishing_database", "google_web_risk", "urlhaus", "virustotal"] as SourceId[]).map((s) => skippedSource(s, "skipped_offline"));
  return buildResult({
    parsed,
    sources,
    privacy: { mode: "local_only", sentToThirdParties: false, queryStripped: false, credentialsStripped: false, fragmentStripped: false },
    ctx: { isPrivate: parsed.isPrivate, noConsent: false, offline: true },
    localOnly: true,
  });
}
