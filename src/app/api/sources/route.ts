import { getConfig } from "@/server/env";
import { json } from "@/server/http";
import { limiterBackend } from "@/server/rateLimiter";
import { phishingDbStatus } from "@/services/phishingDatabaseService";
import { statsConfigured } from "@/services/statsService";
import type { SourcesStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/sources — какие источники подключены. Возвращает ТОЛЬКО флаги, никаких ключей. */
export async function GET() {
  const c = getConfig();
  const body: SourcesStatus = {
    phishing_database: phishingDbStatus(),
    google_web_risk: { configured: Boolean(c.googleWebRiskKey) },
    urlhaus: { configured: Boolean(c.urlhausKey) },
    virustotal: {
      configured: Boolean(c.virusTotal.key),
      enabled: c.virusTotal.enabled,
      licenseConfirmed: c.virusTotal.licenseConfirmed,
      submitAllowed: c.virusTotal.allowSubmit,
    },
    stats: { configured: statsConfigured() },
    rateLimiter: limiterBackend(),
  };
  return json(body);
}
