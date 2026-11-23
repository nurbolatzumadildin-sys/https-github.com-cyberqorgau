import { apiError, clientKey, limitOrError } from "@/server/apiGuard";
import { getConfig, virusTotalUsable } from "@/server/env";
import { json } from "@/server/http";
import { getVirusTotalAnalysis, VT_ANALYSIS_ID } from "@/services/virusTotalService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/virustotal/analysis/:id — статус сканирования, запущенного пользователем. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const cfg = getConfig();
  if (!virusTotalUsable(cfg)) return apiError("NOT_AVAILABLE", 403);
  const limited = await limitOrError(`vtpoll:${await clientKey(req)}`, [{ name: "min", limit: 12, windowMs: 60_000 }]);
  if (limited) return limited;
  const { id } = await ctx.params;
  if (!VT_ANALYSIS_ID.test(id)) return apiError("VALIDATION", 400);
  const res = await getVirusTotalAnalysis(id, { timeoutMs: cfg.sourceTimeoutMs, config: cfg });
  if (!res.ok) {
    if (res.code === "SKIPPED_RATE_LIMIT" || res.code === "QUOTA" || res.code === "RATE_LIMIT") return apiError("RATE_LIMITED", 429, { retryAfter: 60 });
    return apiError("NOT_AVAILABLE", 502, { reason: res.code });
  }
  return json(res);
}
