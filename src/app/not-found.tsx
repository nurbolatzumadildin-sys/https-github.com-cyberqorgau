"use client";

import { Compass } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";

export default function NotFound() {
  const { d } = useApp();
  return (
    <EmptyState
      icon={<Compass className="size-8" />}
      title={d.notFound.title}
      text={d.notFound.text}
      action={
        <Link href="/" className="bg-accent-gradient inline-flex h-11 items-center rounded-2xl px-5 font-bold text-on-accent">
          {d.notFound.home}
        </Link>
      }
    />
  );
}
