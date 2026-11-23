import { z } from "zod";
import { apiError, clientKey, limitOrError, readJsonPost } from "@/server/apiGuard";
import { getConfig, virusTotalUsable } from "@/server/env";
import { json } from "@/server/http";
import { MAX_URL_LENGTH, prepareForThirdParty, validateUrl } from "@/services/urlValidationService";
import { submitUrlToVirusTotal } from "@/services/virusTotalService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BodySchema = z
  .object({
    url: z.string().max(MAX_URL_LENGTH * 2),
    // Отправка на новое сканирование возможна только с явным согласием.
    consent: z.literal(true),
    stripQuery: z.boolean().default(true),
  })
  .strict();

/** POST /api/virustotal/submit — новое сканирование URL в VirusTotal (по согласию пользователя). */
export async function POST(req: Request) {
  const cfg = getConfig();
  if (!virusTotalUsable(cfg) || !cfg.virusTotal.allowSubmit) return apiError("NOT_AVAILABLE", 403);
  const limited = await limitOrError(`vtsubmit:${await clientKey(req)}`, [
    { name: "min", limit: 2, windowMs: 60_000 },
    { name: "day", limit: 20, windowMs: 86_400_000 },
  ]);
  if (limited) return limited;
  const read = await readJsonPost(req);
  if ("response" in read) return read.response;
  const parsed = BodySchema.safeParse(read.body);
  if (!parsed.success) return apiError("VALIDATION", 400);
  const url = validateUrl(parsed.data.url);
  if (!url.ok) return apiError("INVALID_URL", 400, { reason: url.code });
  if (url.isPrivate) return apiError("INVALID_URL", 400, { reason: "PRIVATE_ADDRESS" });
  const prepared = prepareForThirdParty(url, parsed.data.stripQuery && url.sensitiveParams.length > 0);
  const res = await submitUrlToVirusTotal(prepared.url, { timeoutMs: cfg.sourceTimeoutMs, config: cfg });
  if (!res.ok) {
    if (res.code === "SKIPPED_RATE_LIMIT" || res.code === "QUOTA" || res.code === "RATE_LIMIT") return apiError("RATE_LIMITED", 429, { retryAfter: 60 });
    return apiError("NOT_AVAILABLE", 502, { reason: res.code });
  }
  return json({ analysisId: res.analysisId });
}
