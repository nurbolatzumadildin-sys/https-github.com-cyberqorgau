import "server-only";
import { getConfig, type ServerConfig } from "@/server/env";
import type { FetchLike } from "@/server/http";
import { log } from "@/server/logger";
import type { CheckResult, PrivacyMode, SourceId, SourceResult, UrlErrorCode } from "@/lib/types";
import { checkGoogleWebRisk } from "@/services/googleWebRiskService";
import { buildResult, skippedSource } from "@/services/scanCore";
import { checkUrlhaus } from "@/services/urlhausService";
import { prepareForThirdParty, validateUrl } from "@/services/urlValidationService";
import { checkVirusTotal } from "@/services/virusTotalService";

/**
 * Оркестратор проверки: валидация → эвристики → параллельный опрос источников
 * (каждый со своим тайм-аутом; падение одного не ломает проверку) → оценка.
 */
export interface CheckInput {
  url: string;
  /** Согласие пользователя на передачу адреса внешним базам угроз. */
  consent: boolean;
  /**
   * full        — отправить адрес целиком (кроме #фрагмента и логина/пароля);
   * strip_query — убрать параметры запроса, если в них похожие на приватные данные;
   * local_only  — ничего не отправлять, только локальный анализ.
   */
  privacyMode: PrivacyMode;
}

export type CheckOutcome = { ok: true; result: CheckResult } | { ok: false; code: UrlErrorCode };

export async function runCheck(input: CheckInput, deps: { fetchImpl?: FetchLike; config?: ServerConfig } = {}): Promise<CheckOutcome> {
  const config = deps.config ?? getConfig();
  const parsed = validateUrl(input.url);
  if (!parsed.ok) return { ok: false, code: parsed.code };

  const noConsent = !input.consent || input.privacyMode === "local_only";
  const ids: SourceId[] = ["google_web_risk", "urlhaus", "virustotal"];

  // Параметры запроса удаляются, если пользователь так выбрал, либо если в них
  // обнаружены похожие на приватные данные и пользователь явно не разрешил отправку.
  const stripQuery = input.privacyMode === "strip_query" && parsed.sensitiveParams.length > 0;
  const prepared = prepareForThirdParty(parsed, stripQuery);

  let sources: SourceResult[];
  let sent = false;
  if (noConsent) {
    sources = ids.map((s) => skippedSource(s, "skipped_no_consent"));
  } else if (parsed.isPrivate) {
    sources = ids.map((s) => skippedSource(s, "skipped_private"));
  } else {
    sent = true;
    const timeoutMs = config.sourceTimeoutMs;
    const tasks: Array<Promise<SourceResult>> = [
      checkGoogleWebRisk(prepared.url, { apiKey: config.googleWebRiskKey, timeoutMs, fetchImpl: deps.fetchImpl }),
      checkUrlhaus(prepared.url, { authKey: config.urlhausKey, timeoutMs, fetchImpl: deps.fetchImpl }),
      checkVirusTotal(prepared.url, { timeoutMs, fetchImpl: deps.fetchImpl, config }),
    ];
    const settled = await Promise.allSettled(tasks);
    sources = settled.map((s, i) => {
      if (s.status === "fulfilled") return s.value;
      log.error("source.crash", { source: ids[i], code: "NETWORK" });
      return { ...skippedSource(ids[i], "error"), error: { code: "NETWORK" } };
    });
    // Если реально никуда не отправили (все источники не настроены) — так и сообщаем.
    sent = sources.some((s) => s.status === "ok" || s.status === "error");
  }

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
    localOnly: !sent,
  });
  log.info("check.done", { verdict: result.verdict, score: result.score });
  return { ok: true, result };
}
