import { apiError, clientKey, limitOrError } from "@/server/apiGuard";
import { json } from "@/server/http";
import { getGlobalStats, statsConfigured } from "@/services/statsService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/stats?days=14 — анонимная агрегированная статистика всех пользователей (Supabase). */
export async function GET(req: Request) {
  const limited = await limitOrError(`stats:${await clientKey(req)}`, [{ name: "min", limit: 30, windowMs: 60_000 }]);
  if (limited) return limited;
  if (!statsConfigured()) return json({ configured: false });
  const daysParam = Number(new URL(req.url).searchParams.get("days") ?? "14");
  const days = Number.isFinite(daysParam) ? Math.min(90, Math.max(1, Math.floor(daysParam))) : 14;
  try {
    const stats = await getGlobalStats(days);
    return json({ configured: true, stats });
  } catch {
    return apiError("NOT_AVAILABLE", 503);
  }
}
