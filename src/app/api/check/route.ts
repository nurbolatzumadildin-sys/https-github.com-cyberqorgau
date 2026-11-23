import { after } from "next/server";
import { z } from "zod";
import { MAX_URL_LENGTH } from "@/services/urlValidationService";
import { runCheck } from "@/services/scanOrchestrator";
import { recordScanEvent } from "@/services/statsService";
import { apiError, clientKey, limitOrError, readJsonPost } from "@/server/apiGuard";
import { getConfig } from "@/server/env";
import { json } from "@/server/http";
import { log } from "@/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const BodySchema = z
  .object({
    url: z.string().max(MAX_URL_LENGTH * 2),
    consent: z.boolean(),
    privacyMode: z.enum(["full", "strip_query", "local_only"]).default("strip_query"),
  })
  .strict();

/** POST /api/check — проверка ссылки. */
export async function POST(req: Request) {
  const cfg = getConfig();
  const key = await clientKey(req);
  const limited = await limitOrError(`check:${key}`, [
    { name: "min", limit: cfg.rateLimit.perMinute, windowMs: 60_000 },
    { name: "day", limit: cfg.rateLimit.perDay, windowMs: 86_400_000 },
  ]);
  if (limited) return limited;

  const read = await readJsonPost(req);
  if ("response" in read) return read.response;
  const parsed = BodySchema.safeParse(read.body);
  if (!parsed.success) return apiError("VALIDATION", 400);

  try {
    const outcome = await runCheck(parsed.data);
    if (!outcome.ok) return apiError("INVALID_URL", 400, { reason: outcome.code });
    const result = outcome.result;
    try {
      after(() => recordScanEvent(result));
    } catch {
      void recordScanEvent(result);
    }
    return json(result);
  } catch {
    log.error("check.failed", { route: "check" });
    return apiError("INTERNAL", 500);
  }
}
