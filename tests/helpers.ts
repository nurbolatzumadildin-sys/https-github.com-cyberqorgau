import type { FetchLike } from "@/server/http";

export interface RecordedCall {
  url: string;
  init: RequestInit;
}

/** Мок fetch: по хосту выбирает обработчик и записывает все вызовы. */
export function mockFetch(handlers: Record<string, (url: URL, init: RequestInit) => Response | Promise<Response>>) {
  const calls: RecordedCall[] = [];
  const impl: FetchLike = async (input, init = {}) => {
    calls.push({ url: input, init });
    const u = new URL(input);
    const h = handlers[u.hostname];
    if (!h) throw new TypeError(`fetch failed: no mock for ${u.hostname}`);
    return h(u, init);
  };
  return { impl, calls };
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Обработчик, который ждёт отмены запроса (имитация зависшего API). */
export const hang = (_u: URL, init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => {
      const err = new Error("aborted");
      err.name = "AbortError";
      reject(err);
    });
  });

export const TEST_ENV_KEYS = [
  "GOOGLE_WEB_RISK_API_KEY",
  "URLHAUS_AUTH_KEY",
  "VIRUSTOTAL_API_KEY",
  "VIRUSTOTAL_ENABLED",
  "VIRUSTOTAL_LICENSE_CONFIRMED",
  "VIRUSTOTAL_ALLOW_SUBMIT",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "RATE_LIMIT_PER_MINUTE",
  "RATE_LIMIT_PER_DAY",
  "API_REQUIRE_ORIGIN",
  "SOURCE_TIMEOUT_MS",
  "PHISHING_DB_ENABLED",
];

export function resetEnv(values: Record<string, string> = {}) {
  for (const k of TEST_ENV_KEYS) delete process.env[k];
  // В тестах локальная база по умолчанию выключена, чтобы не скачивать её из сети.
  Object.assign(process.env, { PHISHING_DB_ENABLED: "false" }, values);
}
