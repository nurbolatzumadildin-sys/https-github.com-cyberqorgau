"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { VERDICT_UI } from "@/components/ui/verdict";
import { formatDay } from "@/lib/format";
import { THREAT_CATEGORIES, type DailyStat, type StatsSummary, type Verdict } from "@/lib/types";
import { useApp } from "@/store/AppProvider";

/** Порядок в стопке: серый «не проверено» разделяет зелёный и жёлтый (слабая пара при дальтонизме). */
const STACK: Verdict[] = ["low", "unverified", "suspicious", "dangerous"];

function Legend() {
  const { d } = useApp();
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-fg-2">
      {[...STACK].reverse().map((v) => {
        const ui = VERDICT_UI[v];
        return (
          <li key={v} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: ui.color }} />
            <ui.Icon className="size-3.5 text-muted" aria-hidden />
            {d.verdictShort[v]}
          </li>
        );
      })}
    </ul>
  );
}

interface TipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{ dataKey?: string | number; value?: number }>;
}

function DailyTooltip({ active, label, payload }: TipProps) {
  const { d, locale } = useApp();
  if (!active || !payload?.length || !label) return null;
  const rows = [...STACK].reverse().map((v) => ({ v, n: Number(payload.find((p) => p.dataKey === v)?.value ?? 0) }));
  return (
    <div className="glass-strong rounded-xl px-3 py-2 text-xs">
      <p className="mb-1 font-bold text-fg">{formatDay(label, locale)}</p>
      {rows.map(({ v, n }) => (
        <p key={v} className="flex items-center justify-between gap-4 text-fg-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm" style={{ background: VERDICT_UI[v].color }} />
            {d.verdictShort[v]}
          </span>
          <span className="font-bold tabular-nums text-fg">{n}</span>
        </p>
      ))}
    </div>
  );
}

export function DailyChart({ daily }: { daily: DailyStat[] }) {
  const { d, locale } = useApp();
  return (
    <div>
      <Legend />
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={daily} margin={{ top: 4, right: 4, bottom: 0, left: -24 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="var(--cq-line)" />
            <XAxis
              dataKey="day"
              tickFormatter={(v: string) => formatDay(v, locale)}
              tick={{ fill: "var(--cq-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis allowDecimals={false} tick={{ fill: "var(--cq-muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
            <Tooltip cursor={{ fill: "var(--cq-line)" }} content={<DailyTooltip />} />
            {STACK.map((v, i) => (
              <Bar
                key={v}
                dataKey={v}
                stackId="v"
                fill={VERDICT_UI[v].color}
                stroke="var(--cq-card-solid)"
                strokeWidth={2}
                radius={i === STACK.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
                name={d.verdictShort[v]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-accent-ink">{d.stats.table}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-semibold">{d.stats.date}</th>
                {[...STACK].reverse().map((v) => (
                  <th key={v} className="py-1.5 pr-3 text-right font-semibold">
                    {d.verdictShort[v]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-fg-2">
              {daily.map((row) => (
                <tr key={row.day} className="border-t border-line">
                  <td className="py-1.5 pr-3">{formatDay(row.day, locale)}</td>
                  {[...STACK].reverse().map((v) => (
                    <td key={v} className="py-1.5 pr-3 text-right tabular-nums">
                      {row[v]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Распределение категорий угроз — одна серия, поэтому один цвет и подписи на осях. */
export function CategoryChart({ categories }: { categories: StatsSummary["categories"] }) {
  const { d } = useApp();
  const data = THREAT_CATEGORIES.map((c) => ({ key: c, name: d.categories[c], value: categories[c] ?? 0 }));
  const total = data.reduce((s, x) => s + x.value, 0);
  if (total === 0) return <p className="py-10 text-center text-sm text-muted">{d.stats.noCategories}</p>;
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 28, bottom: 0, left: 8 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke="var(--cq-line)" />
          <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--cq-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={150} tick={{ fill: "var(--cq-fg-2)", fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: "var(--cq-line)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="glass-strong rounded-xl px-3 py-2 text-xs">
                  <p className="font-bold text-fg">{String(payload[0].payload.name)}</p>
                  <p className="text-fg-2">
                    {d.stats.count}: <b className="tabular-nums text-fg">{String(payload[0].value)}</b>
                  </p>
                </div>
              ) : null
            }
          />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: "right", fill: "var(--cq-fg-2)", fontSize: 12 }}>
            {data.map((x) => (
              <Cell key={x.key} fill="var(--cq-accent)" />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
