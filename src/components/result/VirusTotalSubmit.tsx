"use client";

import { Bug, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";

/**
 * Новое сканирование в VirusTotal — только по явному согласию пользователя и
 * только если администратор разрешил (VIRUSTOTAL_ALLOW_SUBMIT) и лицензия подтверждена.
 */
export function VirusTotalSubmit({ url }: { url: string }) {
  const { d } = useApp();
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<"idle" | "pending" | "done" | "failed">("idle");

  const submit = async () => {
    setState("pending");
    try {
      const res = await fetch("/api/virustotal/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, consent: true, stripQuery: true }),
      });
      if (!res.ok) throw new Error("submit");
      const { analysisId } = (await res.json()) as { analysisId: string };
      for (let i = 0; i < 8; i++) {
        await new Promise((r) => setTimeout(r, 15_000));
        const poll = await fetch(`/api/virustotal/analysis/${encodeURIComponent(analysisId)}`, { cache: "no-store" });
        if (!poll.ok) continue;
        const body = (await poll.json()) as { status?: string };
        if (body.status === "completed") {
          setState("done");
          return;
        }
      }
      setState("done");
    } catch {
      setState("failed");
    }
  };

  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent-ink">
          <Bug className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-fg">{d.vt.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{d.vt.text}</p>
          {state === "idle" && (
            <>
              <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-fg-2">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="size-4 accent-[var(--cq-accent)]" />
                {d.vt.agree}
              </label>
              <Button size="sm" className="mt-3" disabled={!agree} onClick={submit}>
                {d.vt.submit}
              </Button>
            </>
          )}
          {state === "pending" && (
            <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-accent-ink">
              <LoaderCircle className="size-4 animate-spin" />
              {d.vt.pending}
            </p>
          )}
          {state === "done" && <p className="mt-3 text-sm font-semibold text-safe-ink">{d.vt.done}</p>}
          {state === "failed" && <p className="mt-3 text-sm font-semibold text-danger-ink">{d.vt.failed}</p>}
        </div>
      </div>
    </Card>
  );
}
