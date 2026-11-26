"use client";

import { CircleCheck, CircleX, Clock, ExternalLink, MinusCircle, TriangleAlert } from "lucide-react";
import type { SourceResult } from "@/lib/types";
import { Badge } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/format";
import { useApp } from "@/store/AppProvider";

export function SourceCard({ s }: { s: SourceResult }) {
  const { d, t, locale } = useApp();
  const meta = d.sources[s.source];
  let tone: "safe" | "danger" | "warning" | "unknown" = "unknown";
  let Icon = MinusCircle;
  let statusText = d.sources.status[s.status];
  if (s.status === "ok") {
    if (s.matched) {
      tone = "danger";
      Icon = CircleX;
      statusText = d.sources.found;
    } else {
      tone = "safe";
      Icon = CircleCheck;
      statusText = s.details?.kind === "virustotal" && !s.details.found ? d.sources.noReport : d.sources.notFound;
    }
  } else if (s.status === "error" || s.status === "skipped_rate_limit") {
    tone = "warning";
    Icon = TriangleAlert;
  }

  const lines: Array<[string, string]> = [];
  const det = s.details;
  if (det?.kind === "google_web_risk" && det.threatTypes.length) {
    lines.push(["", det.threatTypes.map((x) => d.sources.webriskTypes[x as keyof typeof d.sources.webriskTypes] ?? x).join(", ")]);
  }
  if (det?.kind === "urlhaus" && det.found) {
    lines.push([d.sources.urlhausState, d.sources.urlhausStatus[det.urlStatus ?? "unknown"]]);
    if (det.threat) lines.push([d.sources.urlhausThreat, det.threat]);
    if (det.dateAdded) lines.push([d.sources.urlhausAdded, det.dateAdded]);
    if (det.payloadCount) lines.push([d.sources.urlhausFiles, String(det.payloadCount)]);
    if (det.tags.length) lines.push([d.sources.urlhausTags, det.tags.join(", ")]);
  }
  if (det?.kind === "virustotal" && det.found && det.stats) {
    lines.push(["", t(d.sources.vtEngines, { m: det.stats.malicious, s: det.stats.suspicious, h: det.stats.harmless, u: det.stats.undetected })]);
    if (det.lastAnalysisDate) lines.push([d.sources.vtDate, formatDateTime(det.lastAnalysisDate, locale)]);
  }
  if (det?.kind === "phishing_database") {
    if (det.found && det.matchedDomain) lines.push([d.sources.pdbMatched, det.matchedDomain]);
    lines.push(["", t(d.sources.pdbInfo, { n: det.entries.toLocaleString(locale === "kk" ? "kk-KZ" : "ru-RU"), date: det.updatedAt ? formatDateTime(det.updatedAt, locale) : "—" })]);
  }
  const reportUrl =
    det?.kind === "urlhaus"
      ? det.reference
      : det?.kind === "virustotal"
        ? det.permalink
        : det?.kind === "phishing_database"
          ? "https://github.com/Phishing-Database/Phishing.Database"
          : undefined;

  const note =
    s.status === "error" && s.error
      ? d.sources.errors[s.error.code] + (s.error.httpStatus ? ` (HTTP ${s.error.httpStatus})` : "")
      : s.status !== "ok"
        ? d.sources.statusText[s.status as keyof typeof d.sources.statusText]
        : null;

  return (
    <article className="glass flex flex-col rounded-3xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-fg">{meta.name}</h3>
          <p className="mt-0.5 text-xs leading-snug text-muted">{meta.desc}</p>
        </div>
        <Badge tone={tone} className="shrink-0">
          <Icon className="size-3.5" />
          {statusText}
        </Badge>
      </div>
      {lines.length > 0 && (
        <dl className="mt-3 space-y-1 text-sm">
          {lines.map(([k, v], i) => (
            <div key={i} className="flex flex-wrap gap-x-2">
              {k && <dt className="text-muted">{k}:</dt>}
              <dd className="font-semibold text-fg break-url">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p className="mt-3 text-sm text-muted">{note}</p>}
      <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-muted">
        {typeof s.durationMs === "number" ? (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" />
            {s.durationMs} {d.sources.ms}
            {s.cached ? ` · ${d.sources.cached}` : ""}
          </span>
        ) : (
          <span />
        )}
        {reportUrl && (
          <a href={reportUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-semibold text-accent-ink hover:underline">
            {det?.kind === "phishing_database" ? d.sources.pdbProject : d.sources.openReport}
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}
