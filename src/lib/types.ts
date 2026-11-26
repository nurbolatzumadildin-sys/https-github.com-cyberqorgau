/**
 * Общие типы CyberQorgau. Используются и на сервере, и в браузере.
 * Сервер возвращает только КОДЫ (findings, ошибки, рекомендации), а тексты
 * берутся из словарей локализации на клиенте — так все сообщения переводятся.
 */

export type Locale = "kk" | "ru";
export const LOCALES: Locale[] = ["kk", "ru"];

/** Итоговый вердикт проверки. */
export type Verdict = "dangerous" | "suspicious" | "low" | "unverified";

/** Уровень риска по шкале 0–100: 0–29 низкий, 30–69 средний, 70–100 высокий. */
export type RiskLevel = "low" | "medium" | "high";

export type SourceId = "google_web_risk" | "urlhaus" | "virustotal" | "phishing_database";
export const SOURCE_IDS: SourceId[] = ["phishing_database", "google_web_risk", "urlhaus", "virustotal"];

export type SourceStatus =
  | "ok" // источник ответил корректно
  | "error" // источник недоступен / ошибка
  | "not_configured" // нет API-ключа
  | "disabled" // выключен в конфигурации (VirusTotal по умолчанию)
  | "skipped_no_consent" // пользователь не дал согласия на отправку ссылок
  | "skipped_private" // внутренний/приватный адрес — внешним сервисам не передаётся
  | "skipped_rate_limit" // исчерпан локальный лимит запросов к источнику
  | "skipped_offline"; // нет интернета — проверка выполнена только локально

export type SourceErrorCode =
  | "TIMEOUT"
  | "AUTH"
  | "RATE_LIMIT"
  | "QUOTA"
  | "UPSTREAM"
  | "NETWORK"
  | "BAD_RESPONSE"
  | "INVALID_REQUEST"
  | "NOT_READY";

/** Покрытие источника: какие классы угроз он вообще умеет находить. */
export type Coverage = "phishing" | "malware" | "unwanted";

/** Категории угроз для отчёта и статистики. */
export type ThreatCategory = "phishing" | "malware" | "unwanted_software" | "malicious" | "suspicious_signs";
export const THREAT_CATEGORIES: ThreatCategory[] = [
  "phishing",
  "malware",
  "unwanted_software",
  "malicious",
  "suspicious_signs",
];

export interface GoogleWebRiskDetails {
  kind: "google_web_risk";
  threatTypes: string[];
  expireTime?: string;
}

export interface UrlhausPayload {
  fileType?: string;
  signature?: string;
  firstSeen?: string;
}

export interface UrlhausDetails {
  kind: "urlhaus";
  found: boolean;
  urlStatus?: "online" | "offline" | "unknown";
  threat?: string;
  dateAdded?: string;
  lastOnline?: string;
  tags: string[];
  payloadCount: number;
  payloads: UrlhausPayload[];
  reference?: string;
}

export interface VirusTotalStats {
  malicious: number;
  suspicious: number;
  harmless: number;
  undetected: number;
  timeout: number;
}

export interface VirusTotalDetails {
  kind: "virustotal";
  found: boolean;
  stats?: VirusTotalStats;
  lastAnalysisDate?: string;
  reputation?: number;
  permalink?: string;
  submitAllowed: boolean;
}

/** Локальная открытая база фишинговых доменов (Phishing.Database). */
export interface PhishingDatabaseDetails {
  kind: "phishing_database";
  found: boolean;
  matchedDomain?: string;
  entries: number;
  updatedAt?: string;
}

export type SourceDetails = GoogleWebRiskDetails | UrlhausDetails | VirusTotalDetails | PhishingDatabaseDetails;

export interface SourceResult {
  source: SourceId;
  status: SourceStatus;
  /** Ссылка найдена в базе подтверждённых угроз этого источника. */
  matched: boolean;
  threats: ThreatCategory[];
  coverage: Coverage[];
  error?: { code: SourceErrorCode; httpStatus?: number };
  durationMs?: number;
  cached?: boolean;
  details?: SourceDetails;
}

export type FindingSeverity = "info" | "low" | "medium" | "high" | "critical";

export type FindingId =
  // внешние базы
  | "webrisk_social_engineering"
  | "webrisk_malware"
  | "webrisk_unwanted"
  | "urlhaus_listed"
  | "urlhaus_online"
  | "urlhaus_payloads"
  | "vt_malicious"
  | "vt_flagged_few"
  | "vt_suspicious"
  | "phishdb_listed"
  | "confirmed_minimum"
  // эвристики
  | "scheme_http"
  | "https_not_guarantee"
  | "ip_host"
  | "ip_obfuscated"
  | "userinfo_at"
  | "idn_domain"
  | "mixed_script"
  | "homograph_brand"
  | "brand_in_subdomain"
  | "brand_in_domain"
  | "typosquat"
  | "brand_in_path"
  | "suspicious_tld"
  | "deep_subdomains"
  | "many_hyphens"
  | "long_url"
  | "suspicious_keywords"
  | "shortener"
  | "official_shortener"
  | "redirect_param"
  | "nonstandard_port"
  | "executable_download"
  | "archive_download"
  | "double_extension"
  | "encoded_chars"
  | "shared_hosting"
  | "private_host"
  | "sensitive_params"
  | "score_capped";

export interface Finding {
  id: FindingId;
  /** Сколько баллов эта находка добавила к итоговой оценке. */
  points: number;
  severity: FindingSeverity;
  params?: Record<string, string | number>;
}

export type RecommendationId =
  | "do_not_open"
  | "no_personal_data"
  | "no_downloads"
  | "if_entered_data"
  | "report_incident"
  | "verify_official"
  | "check_sender"
  | "shortener_caution"
  | "use_2fa"
  | "low_not_guarantee"
  | "check_spelling"
  | "retry_later"
  | "enable_sources"
  | "unverified_caution"
  | "internal_address";

export type UnverifiedReason =
  | "no_consent"
  | "not_configured"
  | "all_failed"
  | "private_address"
  | "no_phishing_coverage"
  | "offline";

export type PrivacyMode = "full" | "strip_query" | "local_only";

export interface PrivacyApplied {
  mode: PrivacyMode;
  sentToThirdParties: boolean;
  queryStripped: boolean;
  credentialsStripped: boolean;
  fragmentStripped: boolean;
}

export interface CheckResult {
  id: string;
  version: 1;
  /** Нормализованный URL (ASCII/punycode). Отображается только как текст. */
  url: string;
  /** URL с доменом в Unicode — для наглядности гомографов. */
  displayUrl: string;
  hostname: string;
  checkedAt: string;
  verdict: Verdict;
  riskLevel: RiskLevel;
  score: number;
  heuristicScore: number;
  confirmed: boolean;
  unverifiedReason?: UnverifiedReason;
  findings: Finding[];
  sources: SourceResult[];
  categories: ThreatCategory[];
  recommendations: RecommendationId[];
  privacy: PrivacyApplied;
  embeddedUrls: string[];
  /** Проверка выполнена только на устройстве (офлайн / без согласия). */
  localOnly: boolean;
}

export type ApiErrorCode =
  | "INVALID_JSON"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "FORBIDDEN_ORIGIN"
  | "VALIDATION"
  | "INVALID_URL"
  | "RATE_LIMITED"
  | "NOT_AVAILABLE"
  | "NOT_FOUND"
  | "INTERNAL";

export type UrlErrorCode =
  | "EMPTY"
  | "TOO_LONG"
  | "CONTROL_CHARS"
  | "UNSUPPORTED_SCHEME"
  | "INVALID_URL"
  | "INVALID_HOST";

export interface ApiError {
  error: { code: ApiErrorCode; reason?: UrlErrorCode | string; retryAfter?: number };
}

export interface SourcesStatus {
  phishing_database: { enabled: boolean; ready: boolean; entries: number; updatedAt: string | null };
  google_web_risk: { configured: boolean };
  urlhaus: { configured: boolean };
  virustotal: { configured: boolean; enabled: boolean; licenseConfirmed: boolean; submitAllowed: boolean };
  stats: { configured: boolean };
  rateLimiter: "memory" | "upstash";
}

export interface DailyStat {
  day: string; // YYYY-MM-DD
  dangerous: number;
  suspicious: number;
  low: number;
  unverified: number;
}

export interface StatsSummary {
  total: number;
  dangerous: number;
  suspicious: number;
  low: number;
  unverified: number;
  daily: DailyStat[];
  categories: Record<ThreatCategory, number>;
}
