import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getConfig } from "@/server/env";
import { log } from "@/server/logger";
import { THREAT_CATEGORIES, type CheckResult, type StatsSummary, type ThreatCategory } from "@/lib/types";

/**
 * statsService — анонимная агрегированная статистика в Supabase PostgreSQL.
 * В базу пишутся ТОЛЬКО: вердикт, балл, категории угроз, число ответивших
 * источников. Ни URL, ни домен, ни IP, ни идентификаторы пользователя не хранятся.
 * Доступ — только с service_role ключом на сервере; RLS запрещает всё остальное.
 */
let client: SupabaseClient | null = null;
let clientKey = "";

function getClient(): SupabaseClient | null {
  const { url, serviceKey } = getConfig().supabase;
  if (!url || !serviceKey) return null;
  const key = `${url}|${serviceKey.slice(-6)}`;
  if (!client || clientKey !== key) {
    client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(4000) }),
      },
    });
    clientKey = key;
  }
  return client;
}

export function statsConfigured(): boolean {
  const { url, serviceKey } = getConfig().supabase;
  return Boolean(url && serviceKey);
}

export async function recordScanEvent(r: CheckResult): Promise<void> {
  const sb = getClient();
  if (!sb) return;
  try {
    const { error } = await sb.from("scan_events").insert({
      verdict: r.verdict,
      risk_score: r.score,
      categories: r.categories.filter((c) => (THREAT_CATEGORIES as string[]).includes(c)),
      sources_ok: r.sources.filter((s) => s.status === "ok").length,
      local_only: r.localOnly,
    });
    if (error) log.warn("stats.insert_failed", { code: error.code ?? "unknown" });
  } catch {
    log.warn("stats.insert_failed", { code: "exception" });
  }
}

interface RpcStats {
  total: number;
  dangerous: number;
  suspicious: number;
  low: number;
  unverified: number;
  daily: Array<{ day: string; dangerous: number; suspicious: number; low: number; unverified: number }>;
  categories: Record<string, number>;
}

let memo: { at: number; days: number; value: StatsSummary } | null = null;

export async function getGlobalStats(days = 30): Promise<StatsSummary | null> {
  const sb = getClient();
  if (!sb) return null;
  if (memo && memo.days === days && Date.now() - memo.at < 30_000) return memo.value;
  const { data, error } = await sb.rpc("get_scan_stats", { p_days: days });
  if (error || !data) {
    log.warn("stats.query_failed", { code: error?.code ?? "empty" });
    throw new Error("stats unavailable");
  }
  const raw = data as RpcStats;
  const categories = Object.fromEntries(THREAT_CATEGORIES.map((c) => [c, Number(raw.categories?.[c] ?? 0)])) as Record<
    ThreatCategory,
    number
  >;
  const value: StatsSummary = {
    total: Number(raw.total ?? 0),
    dangerous: Number(raw.dangerous ?? 0),
    suspicious: Number(raw.suspicious ?? 0),
    low: Number(raw.low ?? 0),
    unverified: Number(raw.unverified ?? 0),
    daily: (raw.daily ?? []).map((d) => ({
      day: String(d.day),
      dangerous: Number(d.dangerous ?? 0),
      suspicious: Number(d.suspicious ?? 0),
      low: Number(d.low ?? 0),
      unverified: Number(d.unverified ?? 0),
    })),
    categories,
  };
  memo = { at: Date.now(), days, value };
  return value;
}
