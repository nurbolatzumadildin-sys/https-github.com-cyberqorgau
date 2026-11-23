"use client";

import { WifiOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";

/** Показывается Service Worker'ом, если страница недоступна без сети. */
export default function OfflinePage() {
  const { d } = useApp();
  return (
    <EmptyState
      icon={<WifiOff className="size-8" />}
      title={d.offlinePage.title}
      text={d.offlinePage.text}
      action={
        <Link href="/academy" className="bg-accent-gradient inline-flex h-11 items-center rounded-2xl px-5 font-bold text-on-accent">
          {d.nav.academy}
        </Link>
      }
    />
  );
}
