"use client";

import { LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  size = "md",
  loading,
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean; icon?: ReactNode }) {
  const v: Record<Variant, string> = {
    primary: "bg-accent-gradient text-on-accent font-bold glow-accent hover:brightness-110",
    secondary: "glass text-fg hover:border-line-strong",
    ghost: "text-fg-2 hover:bg-card hover:text-fg",
    danger: "bg-danger/15 text-danger-ink border border-danger/30 hover:bg-danger/25",
  };
  const s = { sm: "h-9 px-3.5 text-sm rounded-xl gap-1.5", md: "h-11 px-5 text-[15px] rounded-2xl gap-2", lg: "h-14 px-6 text-base rounded-2xl gap-2.5" };
  return (
    <button
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        v[variant],
        s[size],
        className,
      )}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function Card({ className, children, as: As = "section" }: { className?: string; children: ReactNode; as?: "section" | "div" | "article" }) {
  return <As className={cn("glass rounded-3xl p-5 sm:p-6", className)}>{children}</As>;
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 className="text-lg font-bold tracking-tight text-fg sm:text-xl">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, icon, back }: { title: string; subtitle?: string; icon?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-6 flex items-start gap-4 pt-2 animate-fade-up">
      {back}
      {icon && (
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-accent/30 bg-accent/10 text-accent-ink">{icon}</div>
      )}
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted sm:text-[15px]">{subtitle}</p>}
      </div>
    </header>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "accent" | "danger" | "warning" | "safe" | "unknown"; className?: string }) {
  const t = {
    neutral: "bg-card text-fg-2 border-line",
    accent: "bg-accent/12 text-accent-ink border-accent/30",
    danger: "bg-danger/12 text-danger-ink border-danger/30",
    warning: "bg-warning/12 text-warning-ink border-warning/30",
    safe: "bg-safe/12 text-safe-ink border-safe/30",
    unknown: "bg-unknown/12 text-unknown-ink border-unknown/30",
  }[tone];
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold", t, className)}>{children}</span>;
}

export function Toggle({ checked, onChange, label, hint, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; id?: string }) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <label htmlFor={inputId} className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-fg">{label}</span>
        {hint && <span className="mt-0.5 block text-sm leading-snug text-muted">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={inputId} type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full border border-line-strong bg-input transition peer-checked:border-accent/50 peer-checked:bg-accent/80 peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
        <span className="absolute left-1 top-1 size-5 rounded-full bg-fg shadow transition peer-checked:translate-x-5 peer-checked:bg-on-accent" />
      </span>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: ReactNode }>;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-2xl border border-line bg-input p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-xl px-3 py-1.5 text-sm font-bold transition",
            value === o.value ? "bg-accent-gradient text-on-accent shadow" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <div className="relative mb-5 grid size-20 place-items-center rounded-3xl border border-accent/25 bg-accent/10 text-accent-ink">
        <span className="absolute inset-0 rounded-3xl border border-accent/30 cq-pulse-ring" aria-hidden />
        {icon}
      </div>
      <h3 className="text-lg font-bold text-fg">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  icon,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    node?.querySelector<HTMLElement>("button, [href], input, select, textarea")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && node) {
        const f = [...node.querySelectorAll<HTMLElement>("button, [href], input, select, textarea")].filter((x) => !x.hasAttribute("disabled"));
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center sm:p-6">
      <button type="button" aria-label="close" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} tabIndex={-1} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="glass-strong relative w-full max-w-lg rounded-3xl p-6 animate-fade-up"
      >
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-xl p-1.5 text-muted hover:bg-card hover:text-fg" aria-label="×">
          <X className="size-5" />
        </button>
        <div className="mb-3 flex items-center gap-3 pr-8">
          {icon && <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent-ink">{icon}</div>}
          <h2 id={titleId} className="text-lg font-bold leading-snug text-fg">
            {title}
          </h2>
        </div>
        {children}
      </div>
    </div>
  );
}
