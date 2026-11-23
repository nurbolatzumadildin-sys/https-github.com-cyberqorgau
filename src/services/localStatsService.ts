/**
 * Статистика устройства: только счётчики по дням и категориям, без адресов.
 * Строится из реальных проверок на этом устройстве.
 */
import { THREAT_CATEGORIES, type CheckResult, type DailyStat, type StatsSummary, type ThreatCategory, type Verdict } from "@/lib/types";
import { readJson, removeKey, writeJson } from "@/lib/storage";

const KEY = "cq_stats_v1";
const KEEP_DAYS = 120;
export const STATS_EVENT = "cq:stats";

interface Store {
  days: Record<string, Record<Verdict, number>>;
  categories: Partial<Record<ThreatCategory, number>>;
}

const empty = (): Store => ({ days: {}, categories: {} });
const zeroDay = (): Record<Verdict, number> => ({ dangerous: 0, suspicious: 0, low: 0, unverified: 0 });

export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function load(): Store {
  const s = readJson<Store>(KEY, empty());
  return s && typeof s === "object" && s.days ? s : empty();
}

export function recordLocalStat(r: CheckResult, now = new Date()): void {
  const s = load();
  const k = dayKey(now);
  const day = s.days[k] ?? zeroDay();
  day[r.verdict] = (day[r.verdict] ?? 0) + 1;
  s.days[k] = day;
  for (const c of r.categories) s.categories[c] = (s.categories[c] ?? 0) + 1;
  const cutoff = dayKey(new Date(now.getTime() - KEEP_DAYS * 86_400_000));
  for (const key of Object.keys(s.days)) if (key < cutoff) delete s.days[key];
  writeJson(KEY, s);
  try {
    window.dispatchEvent(new Event(STATS_EVENT));
  } catch {
    /* ignore */
  }
}

export function resetLocalStats(): void {
  removeKey(KEY);
  try {
    window.dispatchEvent(new Event(STATS_EVENT));
  } catch {
    /* ignore */
  }
}

export interface DeviceStats extends StatsSummary {
  today: number;
  week: number;
  month: number;
}

const total = (d: Record<Verdict, number>) => d.dangerous + d.suspicious + d.low + d.unverified;

export function getDeviceStats(windowDays = 14, now = new Date()): DeviceStats {
  const s = load();
  const sums = zeroDay();
  for (const d of Object.values(s.days)) for (const v of Object.keys(sums) as Verdict[]) sums[v] += d[v] ?? 0;
  const daily: DailyStat[] = [];
  let week = 0;
  let month = 0;
  for (let i = Math.max(windowDays, 30) - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = dayKey(date);
    const d = s.days[k] ?? zeroDay();
    if (i < windowDays) daily.push({ day: k, ...d });
    if (i < 7) week += total(d);
    if (i < 30) month += total(d);
  }
  const categories = Object.fromEntries(THREAT_CATEGORIES.map((c) => [c, s.categories[c] ?? 0])) as Record<ThreatCategory, number>;
  return {
    total: total(sums),
    ...sums,
    daily,
    categories,
    today: total(s.days[dayKey(now)] ?? zeroDay()),
    week,
    month,
  };
}
