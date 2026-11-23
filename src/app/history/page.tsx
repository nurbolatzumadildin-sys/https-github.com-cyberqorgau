"use client";

import { ArrowUpDown, ChevronRight, History as HistoryIcon, RotateCw, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Dialog, EmptyState, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/components/ui/cn";
import { VERDICT_UI } from "@/components/ui/verdict";
import { useHistory } from "@/hooks/useData";
import { formatShortDate } from "@/lib/format";
import type { Verdict } from "@/lib/types";
import { clearHistory, queryHistory, removeFromHistory, type HistorySort } from "@/services/historyService";
import { useApp } from "@/store/AppProvider";
import { setPendingCheck } from "@/store/scanSession";

const FILTERS: Array<Verdict | "all"> = ["all", "dangerous", "suspicious", "low", "unverified"];

export default function HistoryPage() {
  const { d, t, locale, settings, settingsReady, updateSettings } = useApp();
  const router = useRouter();
  const items = useHistory();
  const [search, setSearch] = useState("");
  const [verdict, setVerdict] = useState<Verdict | "all">("all");
  const [sort, setSort] = useState<HistorySort>("new");
  const [confirmClear, setConfirmClear] = useState(false);

  const visible = useMemo(() => queryHistory(items ?? [], { search, verdict, sort }), [items, search, verdict, sort]);

  const recheck = (url: string) => {
    setPendingCheck(url, "history");
    router.push("/check");
  };

  const header = <PageHeader title={d.history.title} subtitle={d.history.subtitle} icon={<HistoryIcon className="size-6" />} />;

  if (!settingsReady || items === null)
    return (
      <div>
        {header}
        <div className="cq-skeleton h-64 rounded-3xl" />
      </div>
    );

  if (!settings.historyEnabled && items.length === 0)
    return (
      <div>
        {header}
        <Card>
          <EmptyState
            icon={<HistoryIcon className="size-8" />}
            title={d.history.disabledTitle}
            text={d.history.disabledText}
            action={<Button onClick={() => updateSettings({ historyEnabled: true })}>{d.history.enable}</Button>}
          />
        </Card>
      </div>
    );

  return (
    <div>
      {header}
      {!settings.historyEnabled && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/30 bg-warning/10 p-3 text-sm font-semibold text-warning-ink">
          <span>{d.history.disabledTitle}</span>
          <Button size="sm" variant="secondary" onClick={() => updateSettings({ historyEnabled: true })}>
            {d.history.enable}
          </Button>
        </div>
      )}

      <div className="glass mb-4 flex flex-col gap-3 rounded-3xl p-3 sm:flex-row sm:items-center">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-line bg-input px-3">
          <Search className="size-4 shrink-0 text-muted" />
          <span className="sr-only">{d.history.search}</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={d.history.search}
            className="h-11 w-full min-w-0 bg-transparent text-sm text-fg placeholder:text-muted focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-2 rounded-2xl border border-line bg-input px-3">
          <ArrowUpDown className="size-4 text-muted" />
          <span className="sr-only">{d.history.sort}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as HistorySort)} className="h-11 bg-transparent text-sm font-semibold text-fg focus:outline-none [&>option]:bg-bg-2">
            <option value="new">{d.history.sortNew}</option>
            <option value="old">{d.history.sortOld}</option>
            <option value="riskHigh">{d.history.sortRiskHigh}</option>
            <option value="riskLow">{d.history.sortRiskLow}</option>
          </select>
        </label>
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label={d.history.filterAll}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={verdict === f}
            onClick={() => setVerdict(f)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
              verdict === f ? "border-accent/50 bg-accent/15 text-accent-ink" : "border-line bg-card text-muted hover:text-fg",
            )}
          >
            {f === "all" ? d.history.filterAll : d.verdictShort[f]}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={<HistoryIcon className="size-8" />} title={d.history.emptyTitle} text={d.history.emptyText} />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-muted">{d.history.nothingFound}</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {visible.map((e) => {
            const ui = VERDICT_UI[e.verdict];
            return (
              <li key={e.id} className="glass flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center">
                <Link href={`/result?id=${encodeURIComponent(e.id)}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl border" style={{ color: ui.ink, borderColor: `color-mix(in oklab, ${ui.color} 35%, transparent)`, background: `color-mix(in oklab, ${ui.color} 12%, transparent)` }}>
                    <ui.Icon className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-sm font-semibold text-fg">{e.displayUrl}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <Badge tone={ui.tone}>{d.verdictShort[e.verdict]}</Badge>
                      <span className="font-bold tabular-nums text-fg-2">{e.score}/100</span>
                      <span>·</span>
                      <span>{formatShortDate(e.checkedAt, locale)}</span>
                      <span>·</span>
                      <span>{e.sourcesOk.length ? e.sourcesOk.map((s) => d.sources[s].name).join(", ") : t(d.history.sourcesShort, { n: 0 })}</span>
                    </span>
                  </span>
                  <ChevronRight className="hidden size-5 shrink-0 text-muted sm:block" />
                </Link>
                <div className="flex gap-2 sm:shrink-0">
                  <Button size="sm" variant="secondary" icon={<RotateCw className="size-4" />} onClick={() => recheck(e.url)} className="flex-1 sm:flex-none">
                    {d.history.recheck}
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={d.common.delete} title={d.common.delete} onClick={() => removeFromHistory(e.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {items.length > 0 && (
        <div className="mt-6 flex items-center justify-between">
          <span className="text-sm text-muted">{t(d.history.count, { n: items.length })}</span>
          <Button variant="danger" size="sm" icon={<Trash2 className="size-4" />} onClick={() => setConfirmClear(true)}>
            {d.history.clearAll}
          </Button>
        </div>
      )}

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} title={d.history.clearAll} icon={<Trash2 className="size-5" />}>
        <p className="text-sm text-muted">{d.history.clearConfirm}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="danger"
            onClick={() => {
              clearHistory();
              setConfirmClear(false);
            }}
          >
            {d.common.delete}
          </Button>
          <Button variant="secondary" onClick={() => setConfirmClear(false)}>
            {d.common.cancel}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
