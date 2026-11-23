"use client";

import { CircleAlert, Database, KeyRound, RotateCw, ShieldCheck, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useOnline } from "@/components/layout/AppShell";
import { Button, Card, Dialog } from "@/components/ui/primitives";
import type { PrivacyMode } from "@/lib/types";
import { buildOfflineResult } from "@/services/scanCore";
import { validateUrl } from "@/services/urlValidationService";
import { useApp } from "@/store/AppProvider";
import { persistResult, requestCheck, runErrorMessage, type RunError } from "@/store/checkRunner";
import { takePendingCheck } from "@/store/scanSession";
import { ScanProgress } from "./ScanProgress";
import { UrlForm } from "./UrlForm";

type Phase =
  | { kind: "form" }
  | { kind: "scanning"; url: string; stage: 0 | 1 | 2 | 3 }
  | { kind: "error"; url: string; error: RunError }
  | { kind: "offline"; url: string };

const MIN_ANIMATION_MS = 1200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function CheckFlow() {
  const { d, t, settings, settingsReady, updateSettings } = useApp();
  const router = useRouter();
  const online = useOnline();
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [sensitiveFor, setSensitiveFor] = useState<{ url: string; params: string[] } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);

  const finish = useCallback(
    (resultId: string) => {
      router.replace(`/result?id=${encodeURIComponent(resultId)}`);
    },
    [router],
  );

  const runOffline = useCallback(
    (url: string) => {
      const parsed = validateUrl(url);
      if (!parsed.ok) return;
      const result = buildOfflineResult(parsed);
      persistResult(result, settings.historyEnabled);
      finish(result.id);
    },
    [finish, settings.historyEnabled],
  );

  const execute = useCallback(
    async (url: string, consent: boolean, mode: PrivacyMode) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setPhase({ kind: "scanning", url, stage: 0 });
      await sleep(350);
      setPhase({ kind: "scanning", url, stage: 1 });
      const [out] = await Promise.all([requestCheck(url, consent, mode, ctrl.signal), sleep(MIN_ANIMATION_MS)]);
      if (ctrl.signal.aborted || !mountedRef.current) {
        // Пользователь ушёл со страницы: результат сохраняем, но никуда не перенаправляем.
        if (out.ok) persistResult(out.result, settings.historyEnabled);
        return;
      }
      if (!out.ok) {
        if (out.error.kind === "network" && !navigator.onLine) setPhase({ kind: "offline", url });
        else setPhase({ kind: "error", url, error: out.error });
        return;
      }
      setPhase({ kind: "scanning", url, stage: 2 });
      persistResult(out.result, settings.historyEnabled);
      await sleep(250);
      setPhase({ kind: "scanning", url, stage: 3 });
      finish(out.result.id);
    },
    [finish, settings.historyEnabled],
  );

  /** Решения о приватности перед отправкой. */
  const proceed = useCallback(
    (url: string, consent: boolean | null) => {
      const parsed = validateUrl(url);
      if (!parsed.ok) {
        setPhase({ kind: "error", url, error: { kind: "url", code: parsed.code } });
        return;
      }
      if (!navigator.onLine) {
        setPhase({ kind: "offline", url });
        return;
      }
      if (consent === null) {
        setConsentFor(url);
        return;
      }
      if (!consent) {
        void execute(url, false, "local_only");
        return;
      }
      if (parsed.sensitiveParams.length > 0 && settings.sensitiveMode === "ask" && !parsed.isPrivate) {
        setSensitiveFor({ url, params: parsed.sensitiveParams });
        return;
      }
      void execute(url, true, "strip_query");
    },
    [execute, settings.sensitiveMode],
  );

  const start = useCallback((url: string) => proceed(url, settings.consent), [proceed, settings.consent]);

  // Автозапуск, если адрес передан с главной / QR / истории
  useEffect(() => {
    if (!settingsReady || startedRef.current) return;
    startedRef.current = true;
    const pending = takePendingCheck();
    if (pending) start(pending.url);
  }, [settingsReady, start]);

  // В StrictMode эффекты монтируются дважды, поэтому запрос не отменяется при
  // размонтировании — вместо этого проверяется флаг mountedRef.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  return (
    <>
      {phase.kind === "scanning" ? (
        <ScanProgress url={phase.url} stage={phase.stage} />
      ) : (
        <div className="space-y-6">
          <UrlForm onSubmit={start} autoFocus={phase.kind === "form"} initialValue={phase.kind !== "form" ? phase.url : ""} />

          {phase.kind === "error" && (
            <Card className="border-danger/30">
              <div className="flex items-start gap-3">
                <CircleAlert className="mt-0.5 size-6 shrink-0 text-danger-ink" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-fg">{d.check.failed}</p>
                  <p className="mt-1 text-sm text-muted">{runErrorMessage(d, phase.error)}</p>
                  {phase.error.kind !== "url" && (
                    <Button variant="secondary" size="sm" className="mt-4" icon={<RotateCw className="size-4" />} onClick={() => start(phase.url)}>
                      {d.common.retry}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}

          {phase.kind === "offline" && (
            <Card className="border-warning/30">
              <div className="flex items-start gap-3">
                <WifiOff className="mt-0.5 size-6 shrink-0 text-warning-ink" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-fg">{d.check.offlineTitle}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{d.check.offlineText}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => runOffline(phase.url)}>
                      {d.check.offlineLocal}
                    </Button>
                    <Button variant="ghost" size="sm" icon={<RotateCw className="size-4" />} disabled={!online} onClick={() => start(phase.url)}>
                      {d.common.retry}
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <h2 className="mb-3 text-base font-bold text-fg">{d.check.howTitle}</h2>
            <ol className="space-y-3 text-sm leading-relaxed text-muted">
              {[d.check.how1, d.check.how2, d.check.how3, d.check.how4].map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-accent/12 text-xs font-extrabold text-accent-ink">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}

      <Dialog open={consentFor !== null} onClose={() => setConsentFor(null)} title={d.privacy.consentTitle} icon={<Database className="size-5" />}>
        <p className="text-sm leading-relaxed text-muted">{d.privacy.consentText}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            icon={<ShieldCheck className="size-4" />}
            onClick={() => {
              const url = consentFor!;
              setConsentFor(null);
              updateSettings({ consent: true });
              proceed(url, true);
            }}
          >
            {d.privacy.consentAgree}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              const url = consentFor!;
              setConsentFor(null);
              updateSettings({ consent: false });
              proceed(url, false);
            }}
          >
            {d.privacy.consentLocal}
          </Button>
        </div>
      </Dialog>

      <Dialog open={sensitiveFor !== null} onClose={() => setSensitiveFor(null)} title={d.privacy.sensitiveTitle} icon={<KeyRound className="size-5" />}>
        <p className="text-sm leading-relaxed text-muted">{t(d.privacy.sensitiveText, { params: sensitiveFor?.params.join(", ") })}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            onClick={() => {
              const u = sensitiveFor!.url;
              setSensitiveFor(null);
              void execute(u, true, "strip_query");
            }}
          >
            {d.privacy.sensitiveStrip}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              const u = sensitiveFor!.url;
              setSensitiveFor(null);
              void execute(u, true, "full");
            }}
          >
            {d.privacy.sensitiveFull}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              const u = sensitiveFor!.url;
              setSensitiveFor(null);
              void execute(u, false, "local_only");
            }}
          >
            {d.privacy.sensitiveLocal}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
