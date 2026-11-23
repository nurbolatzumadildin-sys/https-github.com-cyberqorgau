"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/store/AppProvider";
import { cn } from "@/components/ui/cn";
import { Logo } from "./Logo";
import { BOTTOM_NAV, isActive, NAV_GROUPS } from "./navItems";
import { LanguageSwitch, ThemeToggle } from "./Switchers";

export function Sidebar() {
  const pathname = usePathname();
  const { d } = useApp();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-line bg-bg/60 px-5 py-6 backdrop-blur-xl lg:flex">
      <Link href="/" className="mb-1 px-2" aria-label={d.nav.home}>
        <Logo />
      </Link>
      <p className="mb-7 px-2 text-xs font-medium text-muted">{d.common.tagline}</p>
      <nav className="flex-1 space-y-6 overflow-y-auto scrollbar-none" aria-label={d.nav.mainMenu}>
        {NAV_GROUPS.map((g) => (
          <div key={g.title}>
            <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted/80">{d.nav[g.title]}</p>
            <ul className="space-y-1">
              {g.items.map(({ href, key, Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[14.5px] font-semibold transition",
                        active ? "glass text-fg" : "text-muted hover:bg-card hover:text-fg",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-8 place-items-center rounded-xl transition",
                          active ? "bg-accent-gradient text-on-accent" : "bg-card text-fg-2 group-hover:text-accent-ink",
                        )}
                      >
                        <Icon className="size-[17px]" />
                      </span>
                      {d.nav[key]}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function TopBar() {
  const { d } = useApp();
  return (
    <header className="sticky top-0 z-20 border-b border-line/60 bg-bg/70 backdrop-blur-xl lg:border-none lg:bg-transparent lg:backdrop-blur-none">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="lg:invisible" aria-label={d.nav.home}>
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { d } = useApp();
  return (
    <nav aria-label={d.nav.mainMenu} className="fixed inset-x-0 bottom-0 z-40 px-3 pb-safe lg:hidden">
      <ul className="glass-strong mx-auto flex max-w-md items-end justify-between rounded-[28px] px-2 pt-2 pb-2">
        {BOTTOM_NAV.map(({ href, key, Icon, center }) => {
          const active = isActive(pathname, href);
          if (center)
            return (
              <li key={href} className="-mt-7">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  aria-label={d.nav.qr}
                  className="grid size-[60px] place-items-center rounded-full bg-accent-gradient text-on-accent glow-accent ring-4 ring-bg transition active:scale-95"
                >
                  <Icon className="size-7" />
                </Link>
              </li>
            );
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-semibold transition",
                  active ? "text-fg" : "text-muted",
                )}
              >
                <Icon className={cn("size-[22px]", active && "text-accent-ink")} />
                {d.navShort[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
