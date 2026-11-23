"use client";

import { ClipboardPaste, Link2, ScanQrCode, Search } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/components/ui/cn";
import { validateUrl } from "@/services/urlValidationService";
import { useApp } from "@/store/AppProvider";

/**
 * Поле ввода ссылки. Валидация выполняется сразу в браузере (тот же модуль,
 * что и на сервере); сервер всё равно перепроверяет ввод.
 */
export function UrlForm({
  onSubmit,
  initialValue = "",
  busy,
  showQr = true,
  autoFocus,
  size = "lg",
}: {
  onSubmit: (url: string) => void;
  initialValue?: string;
  busy?: boolean;
  showQr?: boolean;
  autoFocus?: boolean;
  size?: "md" | "lg";
}) {
  const { d } = useApp();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errId = `${inputId}-err`;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const r = validateUrl(value);
    if (!r.ok) {
      setError(d.urlErrors[r.code]);
      return;
    }
    setError(null);
    onSubmit(value.trim());
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setValue(text.trim().slice(0, 4096));
        setError(null);
      }
    } catch {
      /* доступ к буферу обмена запрещён — пользователь вставит вручную */
    }
  };

  return (
    <form onSubmit={submit} noValidate className="w-full">
      <label htmlFor={inputId} className="sr-only">
        {d.home.inputLabel}
      </label>
      <div
        className={cn(
          "glass flex flex-col gap-2 rounded-[26px] p-2 transition focus-within:border-accent/50 sm:flex-row sm:items-center",
          error && "border-danger/50",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 pl-3">
          <Link2 className="size-5 shrink-0 text-accent-ink" aria-hidden />
          <input
            id={inputId}
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={4096}
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError(null);
            }}
            placeholder={d.home.inputPlaceholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errId : undefined}
            className={cn(
              "w-full min-w-0 bg-transparent font-mono text-fg placeholder:font-sans placeholder:text-muted focus:outline-none",
              size === "lg" ? "h-12 text-[15px]" : "h-11 text-sm",
            )}
          />
          <button
            type="button"
            onClick={paste}
            className="hidden shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold text-muted transition hover:bg-card hover:text-fg sm:inline-flex"
            title={d.common.paste}
          >
            <ClipboardPaste className="size-4" />
            {d.common.paste}
          </button>
        </div>
        <div className="flex gap-2">
          <Button type="submit" size={size === "lg" ? "lg" : "md"} loading={busy} icon={<Search className="size-5" />} className="flex-1 sm:flex-none">
            {d.common.check}
          </Button>
          {showQr && (
            <Link
              href="/qr"
              aria-label={d.nav.qr}
              title={d.nav.qr}
              className={cn(
                "glass grid shrink-0 place-items-center rounded-2xl text-accent-ink transition hover:border-accent/40",
                size === "lg" ? "size-14" : "size-11",
              )}
            >
              <ScanQrCode className="size-6" />
            </Link>
          )}
        </div>
      </div>
      {error && (
        <p id={errId} role="alert" className="mt-2 px-3 text-sm font-semibold text-danger-ink">
          {error}
        </p>
      )}
    </form>
  );
}
