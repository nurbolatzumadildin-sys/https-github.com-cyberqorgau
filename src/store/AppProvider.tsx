"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dictionaries, fmt, isLocale, LOCALE_COOKIE, THEME_COOKIE, type Dictionary } from "@/lib/i18n";
import { getCookie, readJson, setCookie, writeJson } from "@/lib/storage";
import type { Locale } from "@/lib/types";

export type Theme = "dark" | "light";

export interface Settings {
  /** Приветствие и выбор приватности пройдены. */
  onboarded: boolean;
  /** Согласие на передачу адресов в базы угроз: null — ещё не спрашивали. */
  consent: boolean | null;
  /** Сохранять историю на устройстве (по умолчанию выключено). */
  historyEnabled: boolean;
  /** Что делать со ссылками с приватными параметрами. */
  sensitiveMode: "ask" | "strip";
}

const SETTINGS_KEY = "cq_settings_v1";
export const DEFAULT_SETTINGS: Settings = { onboarded: false, consent: null, historyEnabled: false, sensitiveMode: "ask" };
const THEME_COLORS: Record<Theme, string> = { dark: "#071426", light: "#EEF4F9" };

interface AppContextValue {
  locale: Locale;
  d: Dictionary;
  t: (template: string, params?: Record<string, string | number | undefined>) => string;
  setLocale: (l: Locale) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  settings: Settings;
  settingsReady: boolean;
  updateSettings: (patch: Partial<Settings>) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ initialLocale, initialTheme, children }: { initialLocale: Locale; initialTheme: Theme; children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsReady, setSettingsReady] = useState(false);

  useEffect(() => {
    const stored = readJson<Partial<Settings>>(SETTINGS_KEY, {});
    setSettings({ ...DEFAULT_SETTINGS, ...(stored && typeof stored === "object" ? stored : {}) });
    setSettingsReady(true);
    // Страница могла прийти из кэша Service Worker с другим языком — сверяемся с cookie.
    const c = getCookie(LOCALE_COOKIE);
    if (isLocale(c)) setLocaleState(c);
    const th = getCookie(THEME_COOKIE);
    if (th === "light" || th === "dark") setThemeState(th);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("dark", theme === "dark");
    el.classList.toggle("light", theme === "light");
    el.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme]);
  }, [theme]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    setCookie(LOCALE_COOKIE, l);
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    setCookie(THEME_COOKIE, t);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeJson(SETTINGS_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      locale,
      d: dictionaries[locale],
      t: fmt,
      setLocale,
      theme,
      setTheme,
      settings,
      settingsReady,
      updateSettings,
    }),
    [locale, setLocale, theme, setTheme, settings, settingsReady, updateSettings],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
