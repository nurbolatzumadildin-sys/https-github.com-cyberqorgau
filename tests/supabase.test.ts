import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

/** Миграция выполняется на настоящем Postgres (PGlite, WASM). */
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  // Роли, которые в Supabase существуют по умолчанию
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;`);
  await db.exec(readFileSync(path.resolve(__dirname, "../supabase/migrations/001_init.sql"), "utf8"));
}, 60_000);

describe("Supabase: миграция и статистика", () => {
  it("пустая база → нулевые значения и дни без данных", async () => {
    const { rows } = await db.query<{ s: Record<string, unknown> }>("select public.get_scan_stats(7) as s");
    const s = rows[0].s as { total: number; daily: unknown[]; categories: Record<string, number> };
    expect(s.total).toBe(0);
    expect(s.daily).toHaveLength(7);
    expect(s.categories).toEqual({});
  });

  it("агрегирует вердикты и категории", async () => {
    await db.exec(`
      insert into public.scan_events (verdict, risk_score, categories, sources_ok) values
        ('dangerous', 95, '{malware}', 2),
        ('dangerous', 92, '{phishing}', 1),
        ('suspicious', 45, '{suspicious_signs}', 2),
        ('low', 5, '{}', 2);
    `);
    const { rows } = await db.query<{ s: { total: number; dangerous: number; low: number; daily: Array<Record<string, number | string>>; categories: Record<string, number> } }>(
      "select public.get_scan_stats(14) as s",
    );
    const s = rows[0].s;
    expect(s.total).toBe(4);
    expect(s.dangerous).toBe(2);
    expect(s.low).toBe(1);
    expect(s.categories).toEqual({ malware: 1, phishing: 1, suspicious_signs: 1 });
    const today = s.daily[s.daily.length - 1];
    expect(Number(today.dangerous)).toBe(2);
  });

  it("CHECK-ограничения не дают записать мусор или URL", async () => {
    await expect(db.exec(`insert into public.scan_events (verdict, risk_score) values ('safe', 10)`)).rejects.toThrow();
    await expect(db.exec(`insert into public.scan_events (verdict, risk_score) values ('low', 150)`)).rejects.toThrow();
    await expect(db.exec(`insert into public.scan_events (verdict, risk_score, categories) values ('low', 1, '{https://evil.example}')`)).rejects.toThrow();
  });

  it("RLS: роль anon не может ни читать, ни писать", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select count(*) from public.scan_events")).rejects.toThrow();
      await expect(db.exec(`insert into public.scan_events (verdict, risk_score) values ('low', 1)`)).rejects.toThrow();
      await expect(db.query("select public.get_scan_stats(7)")).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
  });
});
