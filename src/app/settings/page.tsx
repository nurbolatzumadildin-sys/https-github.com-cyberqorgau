"use client";

import { ChevronRight, Database, Download, Info, KeyRound, Moon, Palette, RotateCcw, Shield, Sun, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Dialog, PageHeader, SectionTitle, Segmented, Toggle } from "@/components/ui/primitives";
import { useSources } from "@/hooks/useData";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { clearHistory } from "@/services/historyService";
import { resetLocalStats } from "@/services/localStatsService";
import { useApp } from "@/store/AppProvider";

function Row({ label, value, tone }: { label: string; value: string; tone: "safe" | "unknown" | "warning" }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="text-[15px] font-semibold text-fg">{label}</span>
      <Badge tone={tone}>{value}</Badge>
    </li>
  );
}

export default function SettingsPage() {
  const { d, locale, setLocale, theme, setTheme, settings, updateSettings } = useApp();
  const sources = useSources();
  const pwa = useInstallPrompt();
  const [confirm, setConfirm] = useState<null | "history" | "stats">(null);
  const [done, setDone] = useState<string | null>(null);
  const [desktop, setDesktop] = useState(false);
  useEffect(() => setDesktop(Boolean(window.cqDesktop)), []);

  const flash = (key: string) => {
    setDone(key);
    setTimeout(() => setDone(null), 1800);
  };

  const vt = sources?.virustotal;
  const vtActive = vt && vt.configured && vt.enabled && vt.licenseConfirmed;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={d.settings.title} icon={<Palette className="size-6" />} />

      <Card>
        <SectionTitle>{d.settings.appearance}</SectionTitle>
        <div className="flex flex-wrap items-center justify-between gap-3 py-2">
          <span className="text-[15px] font-semibold text-fg">{d.lang.label}</span>
          <Segmented label={d.lang.label} value={locale} onChange={setLocale} options={[{ value: "kk", label: d.lang.kk }, { value: "ru", label: d.lang.ru }]} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-2">
          <span className="text-[15px] font-semibold text-fg">{d.theme.label}</span>
          <Segmented
            label={d.theme.label}
            value={theme}
            onChange={setTheme}
            options={[
              { value: "dark", label: <span className="inline-flex items-center gap-1.5"><Moon className="size-4" />{d.theme.dark}</span> },
              { value: "light", label: <span className="inline-flex items-center gap-1.5"><Sun className="size-4" />{d.theme.light}</span> },
            ]}
          />
        </div>
      </Card>

      <Card>
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <Shield className="size-5 text-accent-ink" />
            {d.settings.privacy}
          </span>
        </SectionTitle>
        <div className="divide-y divide-line">
          <Toggle checked={settings.consent === true} onChange={(v) => updateSettings({ consent: v })} label={d.settings.consent} hint={d.settings.consentHint} />
          <Toggle checked={settings.historyEnabled} onChange={(v) => updateSettings({ historyEnabled: v })} label={d.settings.history} hint={d.settings.historyHint} />
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="text-[15px] font-semibold text-fg">{d.settings.sensitive}</span>
            <Segmented
              label={d.settings.sensitive}
              value={settings.sensitiveMode}
              onChange={(v) => updateSettings({ sensitiveMode: v })}
              options={[
                { value: "ask", label: d.settings.sensitiveAsk },
                { value: "strip", label: d.settings.sensitiveStrip },
              ]}
            />
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>{d.settings.data}</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" size="sm" icon={<Trash2 className="size-4" />} onClick={() => setConfirm("history")}>
            {done === "history" ? d.settings.cleared : d.settings.clearHistory}
          </Button>
          <Button variant="secondary" size="sm" icon={<RotateCcw className="size-4" />} onClick={() => setConfirm("stats")}>
            {done === "stats" ? d.settings.cleared : d.settings.resetStats}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => updateSettings({ onboarded: false })}>
            {d.settings.onboarding}
          </Button>
        </div>
      </Card>

      <Card>
        <div id="sources" className="scroll-mt-24" />
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <Database className="size-5 text-accent-ink" />
            {d.settings.sources}
          </span>
        </SectionTitle>
        <p className="text-sm text-muted">{desktop ? d.settings.desktopHint : d.settings.sourcesHint}</p>
        {desktop && (
          <Button size="sm" className="mt-3" icon={<KeyRound className="size-4" />} onClick={() => window.cqDesktop?.openSettings()}>
            {d.settings.desktopKeys}
          </Button>
        )}
        {sources === undefined ? (
          <div className="cq-skeleton mt-4 h-40 rounded-2xl" />
        ) : sources === null ? (
          <p className="mt-4 text-sm text-danger-ink">{d.apiErrors.NETWORK}</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            <Row
              label="Phishing.Database"
              value={!sources.phishing_database.enabled ? d.settings.notConnected : sources.phishing_database.ready ? d.settings.connected : d.common.loading}
              tone={sources.phishing_database.ready ? "safe" : sources.phishing_database.enabled ? "warning" : "unknown"}
            />
            <Row label="Google Web Risk" value={sources.google_web_risk.configured ? d.settings.connected : d.settings.notConnected} tone={sources.google_web_risk.configured ? "safe" : "unknown"} />
            <Row label="URLhaus" value={sources.urlhaus.configured ? d.settings.connected : d.settings.notConnected} tone={sources.urlhaus.configured ? "safe" : "unknown"} />
            <Row
              label="VirusTotal"
              value={!vt?.configured ? d.settings.notConnected : !vtActive ? d.settings.vtDisabled : vt.submitAllowed ? d.settings.vtSubmit : d.settings.vtEnabled}
              tone={vtActive ? "safe" : vt?.configured ? "warning" : "unknown"}
            />
            <Row label={d.settings.globalStats} value={sources.stats.configured ? d.settings.connected : d.settings.notConnected} tone={sources.stats.configured ? "safe" : "unknown"} />
            <Row label={d.settings.rateLimiter} value={sources.rateLimiter === "upstash" ? d.settings.rateUpstash : d.settings.rateMemory} tone="safe" />
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <Download className="size-5 text-accent-ink" />
            {d.settings.install}
          </span>
        </SectionTitle>
        <p className="text-sm leading-relaxed text-muted">{d.settings.installHint}</p>
        <div className="mt-3">
          {pwa.installed ? (
            <Badge tone="safe">{d.settings.installed}</Badge>
          ) : pwa.canInstall ? (
            <Button size="sm" icon={<Download className="size-4" />} onClick={pwa.install}>
              {d.settings.installBtn}
            </Button>
          ) : pwa.ios ? (
            <p className="text-sm font-semibold text-fg-2">{d.settings.installIos}</p>
          ) : null}
        </div>
      </Card>

      <Link href="/about" className="glass flex items-center justify-between rounded-3xl p-5 font-semibold text-fg transition hover:border-line-strong">
        <span className="inline-flex items-center gap-3">
          <Info className="size-5 text-accent-ink" />
          {d.nav.about}
        </span>
        <ChevronRight className="size-5 text-muted" />
      </Link>

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "history" ? d.settings.clearHistory : d.settings.resetStats}
        icon={<Trash2 className="size-5" />}
      >
        <p className="text-sm text-muted">{confirm === "history" ? d.history.clearConfirm : d.settings.resetConfirm}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="danger"
            onClick={() => {
              if (confirm === "history") clearHistory();
              else resetLocalStats();
              flash(confirm!);
              setConfirm(null);
            }}
          >
            {d.common.confirm}
          </Button>
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            {d.common.cancel}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
