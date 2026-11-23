"use client";

import {
  ArrowLeft,
  CalendarClock,
  Copy,
  CornerDownRight,
  Info,
  ListChecks,
  Lock,
  Plus,
  RotateCw,
  ShieldHalf,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldOrb } from "@/components/scan/ShieldOrb";
import { Badge, Button, Card, SectionTitle } from "@/components/ui/primitives";
import { cn } from "@/components/ui/cn";
import { TONE_BG, TONE_TEXT, VERDICT_UI } from "@/components/ui/verdict";
import { defang, formatDateTime } from "@/lib/format";
import type { CheckResult } from "@/lib/types";
import { useApp } from "@/store/AppProvider";
import { setPendingCheck } from "@/store/scanSession";
import { FindingList } from "./FindingList";
import { RiskGauge } from "./RiskGauge";
import { SourceCard } from "./SourceCard";
import { VirusTotalSubmit } from "./VirusTotalSubmit";

export function ResultView({ result }: { result: CheckResult }) {
  const { d, t, locale } = useApp();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const ui = VERDICT_UI[result.verdict];
  const keyFindings = result.findings.filter((f) => f.points > 0 && f.id !== "confirmed_minimum").slice(0, 4);
  const partial = result.sources.some((s) => s.status === "error") && result.sources.some((s) => s.status === "ok");
  const vt = result.sources.find((s) => s.source === "virustotal");
  const vtCanSubmit = vt?.status === "ok" && vt.details?.kind === "virustotal" && !vt.details.found && vt.details.submitAllowed;
  const asciiDiffers = result.displayUrl !== result.url;

  const recheck = () => {
    setPendingCheck(result.url, "result");
    router.push("/check");
  };

  const copyReport = async () => {
    const lines = [
      `${d.result.reportTitle}`,
      `${d.result.checkedUrl}: ${defang(result.url)}`,
      `${d.result.status}: ${d.verdict[result.verdict]}`,
      `${d.result.riskScore}: ${result.score}/100 (${d.risk[result.riskLevel]})`,
      `${d.result.sources}: ${result.sources.map((s) => `${d.sources[s.source].name} — ${s.status === "ok" ? (s.matched ? d.sources.found : d.sources.notFound) : d.sources.status[s.status]}`).join("; ")}`,
      `${d.result.detected}:`,
      ...result.findings.filter((f) => f.points > 0).map((f) => `  • ${t(d.findings[f.id].title, f.params)} (+${f.points})`),
      `${d.result.recommendations}:`,
      ...result.recommendations.map((r) => `  • ${d.recommendations[r]}`),
      `${d.result.checkedAt}: ${formatDateTime(result.checkedAt, locale)}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* буфер обмена недоступен */
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          aria-label={d.common.back}
          className="glass grid size-11 place-items-center rounded-full text-fg transition hover:border-line-strong"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="text-xl font-extrabold tracking-tight text-fg sm:text-2xl">{d.result.title}</h1>
      </header>

      {/* ── Итог ───────────────────────────────────────────────────────── */}
      <section className={cn("glass relative overflow-hidden rounded-[32px] p-5 sm:p-8 animate-fade-up")}>
        <div
          className="pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full blur-3xl"
          style={{ background: `color-mix(in oklab, ${ui.color} 22%, transparent)` }}
          aria-hidden
        />
        <div className="relative grid items-center gap-8 md:grid-cols-[1fr_1.15fr]">
          <div className="text-center">
            <ShieldOrb color={ui.color} Icon={ui.Icon} size="lg" className="my-6" />
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">{d.result.status}</p>
            <h2 className={cn("mt-1 text-3xl font-extrabold uppercase tracking-tight sm:text-4xl", TONE_TEXT[ui.tone])}>{d.verdict[result.verdict]}</h2>
            {result.confirmed && (
              <Badge tone="danger" className="mt-3">
                <ShieldHalf className="size-3.5" />
                {d.result.confirmedBadge}
              </Badge>
            )}
          </div>
          <div>
            <RiskGauge score={result.score} level={result.riskLevel} label={d.result.riskScore} levelLabel={`${d.result.riskLevel}: ${d.risk[result.riskLevel]}`} />
            <p className={cn("mt-5 rounded-2xl border p-4 text-sm font-semibold leading-relaxed", TONE_BG[ui.tone], TONE_TEXT[ui.tone])}>
              {d.verdictText[result.verdict]}
            </p>
            {result.unverifiedReason && <p className="mt-3 text-sm leading-relaxed text-muted">{d.unverifiedReason[result.unverifiedReason]}</p>}
            {keyFindings.length > 0 && (
              <ul className="mt-4 space-y-1.5">
                {keyFindings.map((f) => (
                  <li key={f.id} className="flex items-start gap-2 text-sm text-fg-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full" style={{ background: ui.color }} />
                    <span className="break-url">{t(d.findings[f.id].title, f.params)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* ── Адрес ──────────────────────────────────────────────────────── */}
      <Card>
        <p className="text-xs font-bold uppercase tracking-wider text-muted">{d.result.checkedUrl}</p>
        <p className="mt-2 font-mono text-[15px] leading-relaxed text-fg break-url">{result.displayUrl}</p>
        {asciiDiffers && (
          <p className="mt-3 flex gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span className="break-url">{t(d.result.unicodeNote, { ascii: result.url })}</span>
          </p>
        )}
        {result.embeddedUrls.length > 0 && (
          <div className="mt-3 rounded-2xl border border-line bg-input/60 p-3">
            <p className="text-sm font-semibold text-fg">{d.result.embedded}</p>
            {result.embeddedUrls.map((u) => (
              <p key={u} className="mt-1 flex gap-1.5 font-mono text-sm text-muted break-url">
                <CornerDownRight className="mt-0.5 size-4 shrink-0" />
                {u}
              </p>
            ))}
          </div>
        )}
        <p className="mt-3 flex items-center gap-2 text-xs text-muted">
          <Lock className="size-3.5" />
          {d.result.neverOpen}
        </p>
      </Card>

      {(result.localOnly || partial) && (
        <div className="flex gap-3 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm font-semibold text-warning-ink">
          <Info className="mt-0.5 size-5 shrink-0" />
          <span>
            {result.localOnly ? d.result.localOnlyBanner : d.result.partial}
            {result.localOnly && <span className="ml-1 font-normal">{t(d.result.heuristicNote, { score: result.heuristicScore })}</span>}
          </span>
        </div>
      )}

      {/* ── Источники ──────────────────────────────────────────────────── */}
      <section>
        <SectionTitle>{d.result.sources}</SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {result.sources.map((s) => (
            <SourceCard key={s.source} s={s} />
          ))}
        </div>
      </section>

      {vtCanSubmit && <VirusTotalSubmit url={result.url} />}

      {/* ── Находки и объяснения ──────────────────────────────────────── */}
      <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <SectionTitle>{d.result.breakdown}</SectionTitle>
          {result.findings.length ? <FindingList findings={result.findings} /> : <p className="text-sm text-muted">{d.result.noFindings}</p>}
          <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm font-bold">
            <span className="text-muted">{d.result.riskScore}</span>
            <span className="text-fg tabular-nums">{result.score}/100</span>
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <SectionTitle>{d.result.recommendations}</SectionTitle>
            <ol className="space-y-3">
              {result.recommendations.map((r, i) => (
                <li key={r} className="flex gap-3 text-sm leading-relaxed text-fg-2">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-lg text-xs font-extrabold", TONE_BG[ui.tone], TONE_TEXT[ui.tone])}>{i + 1}</span>
                  <span>{d.recommendations[r]}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card>
            <dl className="space-y-3 text-sm">
              <div className="flex gap-3">
                <CalendarClock className="mt-0.5 size-4 shrink-0 text-accent-ink" />
                <div>
                  <dt className="text-muted">{d.result.checkedAt}</dt>
                  <dd className="font-semibold text-fg">{formatDateTime(result.checkedAt, locale)}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <ListChecks className="mt-0.5 size-4 shrink-0 text-accent-ink" />
                <div>
                  <dt className="text-muted">{d.result.privacyTitle}</dt>
                  <dd className="space-y-0.5 font-semibold text-fg">
                    <p>{result.privacy.sentToThirdParties ? d.result.privacySent : d.result.privacyNone}</p>
                    {result.privacy.queryStripped && <p className="font-normal text-muted">{d.result.privacyQuery}</p>}
                    {result.privacy.fragmentStripped && <p className="font-normal text-muted">{d.result.privacyFragment}</p>}
                    {result.privacy.credentialsStripped && <p className="font-normal text-muted">{d.result.privacyCreds}</p>}
                  </dd>
                </div>
              </div>
            </dl>
          </Card>
        </div>
      </section>

      {/* ── Действия ───────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <Button size="lg" icon={<RotateCw className="size-5" />} onClick={recheck}>
          {d.result.recheck}
        </Button>
        <Link href="/check" className="glass inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-6 font-semibold text-fg transition hover:border-line-strong">
          <Plus className="size-5" />
          {d.result.newCheck}
        </Link>
        <Button size="lg" variant="ghost" icon={<Copy className="size-5" />} onClick={copyReport}>
          {copied ? d.common.copied : d.result.copyReport}
        </Button>
      </div>
    </div>
  );
}
