"use client";

import { Moon, Sun } from "lucide-react";
import { useApp } from "@/store/AppProvider";
import { cn } from "@/components/ui/cn";

export function LanguageSwitch({ className }: { className?: string }) {
  const { locale, setLocale, d } = useApp();
  return (
    <div role="radiogroup" aria-label={d.lang.label} className={cn("inline-flex rounded-full border border-line bg-input p-0.5 text-xs font-extrabold", className)}>
      {(["kk", "ru"] as const).map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={locale === l}
          title={d.lang[l]}
          aria-label={d.lang[l]}
          onClick={() => setLocale(l)}
          className={cn(
            "min-w-10 rounded-full px-2.5 py-1.5 tracking-wide transition",
            locale === l ? "bg-accent-gradient text-on-accent shadow" : "text-muted hover:text-fg",
          )}
        >
          {l === "kk" ? "KZ" : "RU"}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme, d } = useApp();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={d.theme.toggle}
      title={next === "light" ? d.theme.light : d.theme.dark}
      className={cn("grid size-9 place-items-center rounded-full border border-line bg-input text-fg-2 transition hover:text-fg", className)}
    >
      {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}
