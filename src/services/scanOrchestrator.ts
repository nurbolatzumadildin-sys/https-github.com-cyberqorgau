import "server-only";
import { getConfig, type ServerConfig } from "@/server/env";
import type { FetchLike } from "@/server/http";
import { log } from "@/server/logger";
import type { CheckResult, PrivacyMode, SourceId, SourceResult, UrlErrorCode } from "@/lib/types";
import { checkGoogleWebRisk } from "@/services/googleWebRiskService";
import { checkPhishingDatabase } from "@/services/phishingDatabaseService";
import { buildResult, skippedSource } from "@/services/scanCore";
import { checkUrlhaus } from "@/services/urlhausService";
import { prepareForThirdParty, validateUrl } from "@/services/urlValidationService";
import { checkVirusTotal } from "@/services/virusTotalService";

/**
 * Оркестратор проверки: валидация → эвристики → параллельный опрос источников
 * (каждый со своим тайм-аутом; падение одного не ломает проверку) → оценка.
 *
 * Источники:
 * - phishing_database — локальная открытая база (адрес никуда не отправляется),
 *   работает всегда, кроме внутренних адресов;
 * - google_web_risk / urlhaus / virustotal — внешние сервисы, только с согласия.
 */
export interface CheckInput {
  url: string;
  /** Согласие пользователя на передачу адреса внешним базам угроз. */
  consent: boolean;
  /**
   * full        — отправить адрес целиком (кроме #фрагмента и логина/пароля);
   * strip_query — убрать параметры запроса, если в них похожие на приватные данные;
   * local_only  — ничего не отправлять, только локальные проверки.
   */
  privacyMode: PrivacyMode;
}

export type CheckOutcome = { ok: true; result: CheckResult } | { ok: false; code: UrlErrorCode };

export interface CheckDeps {
  fetchImpl?: FetchLike;
  config?: ServerConfig;
  /** Подмена локальной базы (тесты). */
  phishDb?: (hostname: string) => Promise<SourceResult>;
}

const THIRD_PARTY: SourceId[] = ["google_web_risk", "urlhaus", "virustotal"];

export async function runCheck(input: CheckInput, deps: CheckDeps = {}): Promise<CheckOutcome> {
  const config = deps.config ?? getConfig();
  const parsed = validateUrl(input.url);
  if (!parsed.ok) return { ok: false, code: parsed.code };

  const noConsent = !input.consent || input.privacyMode === "local_only";

  // Параметры запроса удаляются, если пользователь так выбрал, либо если в них
  // обнаружены похожие на приватные данные и пользователь явно не разрешил отправку.
  const stripQuery = input.privacyMode === "strip_query" && parsed.sensitiveParams.length > 0;
  const prepared = prepareForThirdParty(parsed, stripQuery);

  const localCheck = deps.phishDb ?? ((h: string) => checkPhishingDatabase(h, { fetchImpl: deps.fetchImpl }));
  const localTask: Promise<SourceResult> = parsed.isPrivate
    ? Promise.resolve(skippedSource("phishing_database", "skipped_private"))
    : localCheck(parsed.hostname).catch(() => ({ ...skippedSource("phishing_database", "error"), error: { code: "NOT_READY" as const } }));

  let thirdTask: Promise<SourceResult[]>;
  if (noConsent) {
    thirdTask = Promise.resolve(THIRD_PARTY.map((s) => skippedSource(s, "skipped_no_consent")));
  } else if (parsed.isPrivate) {
    thirdTask = Promise.resolve(THIRD_PARTY.map((s) => skippedSource(s, "skipped_private")));
  } else {
    const timeoutMs = config.sourceTimeoutMs;
    thirdTask = Promise.allSettled([
      checkGoogleWebRisk(prepared.url, { apiKey: config.googleWebRiskKey, timeoutMs, fetchImpl: deps.fetchImpl }),
      checkUrlhaus(prepared.url, { authKey: config.urlhausKey, timeoutMs, fetchImpl: deps.fetchImpl }),
      checkVirusTotal(prepared.url, { timeoutMs, fetchImpl: deps.fetchImpl, config }),
    ]).then((settled) =>
      settled.map((s, i) => {
        if (s.status === "fulfilled") return s.value;
        log.error("source.crash", { source: THIRD_PARTY[i], code: "NETWORK" });
        return { ...skippedSource(THIRD_PARTY[i], "error"), error: { code: "NETWORK" as const } };
      }),
    );
  }

  const [local, third] = await Promise.all([localTask, thirdTask]);
  const sources = [local, ...third];
  // «Отправлено наружу» — только если реально обращались к внешним сервисам.
  const sent = third.some((s) => s.status === "ok" || s.status === "error");

  const result = buildResult({
    parsed,
    sources,
    privacy: {
      mode: noConsent ? "local_only" : input.privacyMode,
      sentToThirdParties: sent,
      queryStripped: sent && prepared.queryStripped,
      credentialsStripped: sent && prepared.credentialsStripped,
      fragmentStripped: sent && prepared.fragmentStripped,
    },
    ctx: { isPrivate: parsed.isPrivate, noConsent, offline: false, vtThreshold: config.virusTotal.maliciousThreshold },
    // «Только предварительная оценка» — если не ответила ни одна база угроз (включая локальную).
    localOnly: !sources.some((s) => s.status === "ok"),
  });
  log.info("check.done", { verdict: result.verdict, score: result.score });
  return { ok: true, result };
}
