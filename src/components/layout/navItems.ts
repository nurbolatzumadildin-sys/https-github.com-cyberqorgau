import { BookOpen, ChartColumn, GraduationCap, History, House, Info, Link2, ScanQrCode, Settings, Trophy, type LucideIcon } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

export interface NavItem {
  href: string;
  key: keyof Dictionary["nav"];
  Icon: LucideIcon;
}

export const NAV_GROUPS: Array<{ title: keyof Dictionary["nav"]; items: NavItem[] }> = [
  {
    title: "mainMenu",
    items: [
      { href: "/", key: "home", Icon: House },
      { href: "/check", key: "check", Icon: Link2 },
      { href: "/qr", key: "qr", Icon: ScanQrCode },
      { href: "/history", key: "history", Icon: History },
    ],
  },
  {
    title: "learnMenu",
    items: [
      { href: "/academy", key: "academy", Icon: GraduationCap },
      { href: "/quiz", key: "quiz", Icon: Trophy },
    ],
  },
  {
    title: "appMenu",
    items: [
      { href: "/stats", key: "stats", Icon: ChartColumn },
      { href: "/settings", key: "settings", Icon: Settings },
      { href: "/about", key: "about", Icon: Info },
    ],
  },
];

export const BOTTOM_NAV: Array<{ href: string; key: keyof Dictionary["navShort"]; Icon: LucideIcon; center?: boolean }> = [
  { href: "/", key: "home", Icon: House },
  { href: "/history", key: "history", Icon: History },
  { href: "/qr", key: "qr", Icon: ScanQrCode, center: true },
  { href: "/academy", key: "academy", Icon: BookOpen },
  { href: "/settings", key: "settings", Icon: Settings },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
