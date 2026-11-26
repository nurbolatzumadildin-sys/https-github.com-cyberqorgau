"use client";

import { CircleCheck, ExternalLink, Info, KeyRound, Lock, PhoneCall, TriangleAlert } from "lucide-react";
import { LogoMark } from "@/components/layout/Logo";
import { Card, SectionTitle } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";
import { APP_VERSION } from "@/lib/version";

const SOURCES = [
  { name: "Phishing.Database (MIT)", url: "https://github.com/Phishing-Database/Phishing.Database" },
  { name: "Google Web Risk", url: "https://cloud.google.com/web-risk" },
  { name: "URLhaus (abuse.ch)", url: "https://urlhaus.abuse.ch/" },
  { name: "VirusTotal", url: "https://www.virustotal.com/" },
];

function List({ items, Icon, tone }: { items: string[]; Icon: typeof CircleCheck; tone: string }) {
  return (
    <ul className="space-y-2.5">
      {items.map((x) => (
        <li key={x} className="flex gap-3 text-sm leading-relaxed text-fg-2">
          <Icon className={`mt-0.5 size-4 shrink-0 ${tone}`} />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AboutPage() {
  const { d, t } = useApp();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="glass relative overflow-hidden rounded-[32px] p-6 text-center sm:p-10">
        <div className="pointer-events-none absolute left-1/2 top-0 size-72 -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" aria-hidden />
        <LogoMark className="relative mx-auto size-20" />
        <h1 className="relative mt-4 text-3xl font-extrabold tracking-tight text-fg">
          Cyber<span className="text-gradient">Qorgau</span>
        </h1>
        <p className="relative mt-1 text-sm font-bold uppercase tracking-[0.16em] text-accent-ink">{d.common.tagline}</p>
        <p className="relative mx-auto mt-4 max-w-xl leading-relaxed text-muted">{d.about.mission}</p>
        <p className="relative mt-4 text-xs font-semibold text-muted">{t(d.about.version, { v: APP_VERSION })}</p>
      </section>
      <Card>
        <SectionTitle>{d.about.howTitle}</SectionTitle>
        <List items={d.about.how} Icon={CircleCheck} tone="text-accent-ink" />
      </Card>
      <Card>
        <SectionTitle>{d.about.privacyTitle}</SectionTitle>
        <List items={d.about.privacy} Icon={Lock} tone="text-safe-ink" />
      </Card>
      <Card>
        <SectionTitle>{d.about.limitsTitle}</SectionTitle>
        <List items={d.about.limits} Icon={TriangleAlert} tone="text-warning-ink" />
      </Card>
      <Card>
        <SectionTitle>{d.about.sourcesTitle}</SectionTitle>
        <ul className="flex flex-wrap gap-2">
          {SOURCES.map((s) => (
            <li key={s.name}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-input px-3 py-1.5 text-sm font-semibold text-fg-2 hover:text-fg">
                {s.name}
                <ExternalLink className="size-3.5" />
              </a>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <SectionTitle>{d.about.keysTitle}</SectionTitle>
        <List items={d.about.keys} Icon={KeyRound} tone="text-accent-ink" />
      </Card>
      <div className="flex items-center gap-3 rounded-3xl border border-accent/30 bg-accent/10 p-5 text-sm font-semibold text-fg">
        <PhoneCall className="size-5 shrink-0 text-accent-ink" />
        {d.about.help}
      </div>
      <p className="flex items-center justify-center gap-1.5 pb-4 text-xs text-muted">
        <Info className="size-3.5" />© {new Date().getFullYear()} CyberQorgau
      </p>
    </div>
  );
}
