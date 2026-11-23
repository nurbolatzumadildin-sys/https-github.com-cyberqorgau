"use client";

import { ChartColumn, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { CategoryChart, DailyChart } from "@/components/stats/StatsCharts";
import { Card, EmptyState, PageHeader, SectionTitle, Segmented } from "@/components/ui/primitives";
import { VERDICT_UI } from "@/components/ui/verdict";
import { useDeviceStats } from "@/hooks/useData";
import type { StatsSummary, Verdict } from "@/lib/types";
import { useApp } from "@/store/AppProvider";

type GlobalState = { kind: "loading" } | { kind: "off" } | { kind: "error" } | { kind: "ok"; stats: StatsSummary };

function Tiles({ s }: { s: Pick<StatsSummary, "total" | Verdict> }) {
  const { d } = useApp();
  const items: Array<{ label: string; value: number; v?: Verdict }> = [
    { label: d.stats.total, value: s.total },
    { label: d.stats.dangerous, value: s.dangerous, v: "dangerous" },
    { label: d.stats.suspicious, value: s.suspicious, v: "suspicious" },
    { label: d.stats.low, value: s.low, v: "low" },
    { label: d.stats.unverified, value: s.unverified, v: "unverified" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {items.map(({ label, value, v }, i) => {
        const ui = v ? VERDICT_UI[v] : null;
        return (
          <div key={label} className={`glass rounded-3xl p-4 ${i === 0 ? "col-span-2 sm:col-span-1" : ""}`}>
            <div className="flex items-center gap-2 text-xs font-semibold text-muted">
              {ui && <ui.Icon className="size-4" style={{ color: ui.ink }} />}
              {label}
            </div>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-fg tabular-nums">{value}</p>
          </div>
        );
      })}
    </div>
  );
}

export default function StatsPage() {
  const { d } = useApp();
  const [tab, setTab] = useState<"device" | "global">("device");
  const device = useDeviceStats(14);
  const [global, setGlobal] = useState<GlobalState>({ kind: "loading" });

  useEffect(() => {
    if (tab !== "global" || global.kind === "ok") return;
    let alive = true;
    fetch("/api/stats?days=14", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error("stats");
        const body = (await r.json()) as { configured: boolean; stats?: StatsSummary };
        if (!alive) return;
        setGlobal(body.configured && body.stats ? { kind: "ok", stats: body.stats } : { kind: "off" });
      })
      .catch(() => alive && setGlobal({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [tab, global.kind]);

  const data: StatsSummary | null = tab === "device" ? device : global.kind === "ok" ? global.stats : null;

  return (
    <div>
      <PageHeader title={d.stats.title} subtitle={d.stats.subtitle} icon={<ChartColumn className="size-6" />} />
      <Segmented
        label={d.stats.title}
        value={tab}
        onChange={setTab}
        options={[
          { value: "device", label: d.stats.device },
          { value: "global", label: d.stats.global },
        ]}
        className="mb-5"
      />
      <p className="mb-5 flex items-start gap-2 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0" />
        {tab === "device" ? d.stats.deviceNote : d.stats.globalNote}
      </p>

      {tab === "global" && global.kind !== "ok" ? (
        <Card>
          {global.kind === "loading" ? (
            <div className="cq-skeleton h-40 rounded-2xl" />
          ) : (
            <EmptyState icon={<ChartColumn className="size-8" />} title={d.stats.global} text={global.kind === "off" ? d.stats.globalNotConfigured : d.stats.globalError} />
          )}
        </Card>
      ) : !data ? (
        <div className="cq-skeleton h-72 rounded-3xl" />
      ) : (
        <div className="space-y-5">
          <Tiles s={data} />
          {data.total === 0 ? (
            <Card>
              <EmptyState icon={<ChartColumn className="size-8" />} title={d.stats.emptyTitle} text={d.stats.emptyText} />
            </Card>
          ) : (
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <Card>
                <SectionTitle>{d.stats.byDay}</SectionTitle>
                <DailyChart daily={data.daily} />
              </Card>
              <Card>
                <SectionTitle>{d.stats.categories}</SectionTitle>
                <CategoryChart categories={data.categories} />
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
