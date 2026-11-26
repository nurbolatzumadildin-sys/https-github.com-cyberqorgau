"use client";

import { Lock, LockOpen } from "lucide-react";
import Link from "next/link";
import { connectedCount, useSources } from "@/hooks/useData";
import { useApp } from "@/store/AppProvider";
import { cn } from "@/components/ui/cn";

export function ProtectionPill() {
  const { d, t } = useApp();
  const s = useSources();
  let text = d.home.protectionLoading;
  let tone: "ok" | "warn" | "load" = "load";
  if (s) {
    const { n, total } = connectedCount(s);
    if (n === 0) {
      text = d.home.protectionLocal;
      tone = "warn";
    } else {
      // Защита считается активной, если работает хотя бы один источник по фишингу
      // (локальная база Phishing.Database или Google Web Risk / VirusTotal).
      const phishingCovered = Boolean(s.phishing_database?.ready || s.google_web_risk.configured);
      text = t(phishingCovered ? d.home.protectionActive : d.home.protectionPartial, { n, total });
      tone = phishingCovered ? "ok" : "warn";
    }
  } else if (s === null) {
    text = d.apiErrors.NETWORK;
    tone = "warn";
  }
  return (
    <Link
      href="/settings#sources"
      className="glass inline-flex max-w-full items-center gap-3 rounded-full py-2 pl-2 pr-4 text-left text-[13px] font-semibold leading-snug text-fg-2 transition hover:text-fg sm:text-sm"
    >
      <span
        className={cn(
          "relative grid size-8 shrink-0 place-items-center rounded-full",
          tone === "ok" ? "bg-safe/15 text-safe-ink" : tone === "warn" ? "bg-warning/15 text-warning-ink" : "bg-card text-muted",
        )}
      >
        {tone === "ok" && <span className="absolute inset-0 rounded-full border border-safe/50 cq-pulse-ring" aria-hidden />}
        {tone === "warn" ? <LockOpen className="size-4" /> : <Lock className="size-4" />}
      </span>
      <span className="min-w-0">{text}</span>
    </Link>
  );
}
