/**
 * Запускается один раз при старте сервера Next.js. Загружает локальную базу
 * фишинговых доменов в фоне (не блокируя старт) и обновляет её раз в 6 часов.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if ((process.env.PHISHING_DB_ENABLED ?? "true").toLowerCase() === "false") return;
  const { warmUpPhishingDb } = await import("@/services/phishingDatabaseService");
  warmUpPhishingDb();
}
