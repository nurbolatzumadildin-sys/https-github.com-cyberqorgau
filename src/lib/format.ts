import type { Locale } from "@/lib/types";

const intlLocale = (l: Locale) => (l === "kk" ? "kk-KZ" : "ru-RU");

// В ряде браузеров (Chromium, Android WebView) нет полных ICU-данных для kk,
// поэтому казахские даты форматируются вручную.
const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const KK_MONTHS_SHORT = ["қаң.", "ақп.", "нау.", "сәу.", "мам.", "мау.", "шіл.", "там.", "қыр.", "қаз.", "қар.", "жел."];
const pad = (n: number) => String(n).padStart(2, "0");

export function formatDateTime(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (locale === "kk") return `${d.getFullYear()} ж. ${d.getDate()} ${KK_MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  try {
    return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "long", timeStyle: "medium" }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function formatShortDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (locale === "kk") return `${d.getDate()} ${KK_MONTHS_SHORT[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  try {
    return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function formatDay(day: string, locale: Locale): string {
  const [y, m, dd] = day.split("-").map(Number);
  const d = new Date(y, (m ?? 1) - 1, dd ?? 1);
  if (locale === "kk") return `${d.getDate()} ${KK_MONTHS_SHORT[d.getMonth()]}`;
  try {
    return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short" }).format(d);
  } catch {
    return day.slice(5);
  }
}

/** «Обезвреживает» адрес для копирования в отчёт: hxxps://example[.]com — не кликабелен. */
export function defang(url: string): string {
  return url.replace(/^http/i, "hxxp").replace(/\./g, "[.]");
}
