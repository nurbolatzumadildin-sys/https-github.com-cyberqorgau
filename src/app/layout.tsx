import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_LOCALE, dictionaries, isLocale, LOCALE_COOKIE, THEME_COOKIE } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { AppProvider, type Theme } from "@/store/AppProvider";

async function resolveLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  // Первый визит: учитываем язык браузера (ru → русский, иначе казахский).
  const accept = ((await headers()).get("accept-language") ?? "").toLowerCase();
  const ruIdx = accept.indexOf("ru");
  const kkIdx = accept.indexOf("kk");
  if (ruIdx >= 0 && (kkIdx < 0 || ruIdx < kkIdx)) return "ru";
  return DEFAULT_LOCALE;
}

async function resolveTheme(): Promise<Theme> {
  const c = (await cookies()).get(THEME_COOKIE)?.value;
  return c === "light" ? "light" : "dark";
}

export async function generateMetadata(): Promise<Metadata> {
  const d = dictionaries[await resolveLocale()];
  return {
    title: { default: d.meta.title, template: `%s · CyberQorgau` },
    description: d.meta.description,
    applicationName: "CyberQorgau",
    appleWebApp: { capable: true, title: "CyberQorgau", statusBarStyle: "black-translucent" },
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: "/icons/favicon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    robots: { index: true, follow: true },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await resolveTheme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: theme === "light" ? "#EEF4F9" : "#071426",
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await resolveLocale();
  const theme = await resolveTheme();
  return (
    <html lang={locale} className={theme} style={{ colorScheme: theme }} suppressHydrationWarning>
      <body>
        <AppProvider initialLocale={locale} initialTheme={theme}>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
