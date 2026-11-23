"use client";

import { SearchX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ResultView } from "@/components/result/ResultView";
import { EmptyState } from "@/components/ui/primitives";
import type { CheckResult } from "@/lib/types";
import { useApp } from "@/store/AppProvider";
import { findResult } from "@/store/scanSession";

function ResultLoader() {
  const { d } = useApp();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const [state, setState] = useState<{ loaded: boolean; result: CheckResult | null }>({ loaded: false, result: null });

  useEffect(() => {
    setState({ loaded: true, result: id ? findResult(id) : null });
  }, [id]);

  if (!state.loaded) return <div className="cq-skeleton mt-8 h-96 rounded-[32px]" />;
  if (!state.result)
    return (
      <EmptyState
        icon={<SearchX className="size-8" />}
        title={d.result.notFound}
        text={d.result.notFoundText}
        action={
          <Link href="/check" className="bg-accent-gradient inline-flex h-11 items-center rounded-2xl px-5 font-bold text-on-accent">
            {d.result.newCheck}
          </Link>
        }
      />
    );
  return <ResultView result={state.result} />;
}

export default function ResultPage() {
  return (
    <Suspense fallback={<div className="cq-skeleton mt-8 h-96 rounded-[32px]" />}>
      <ResultLoader />
    </Suspense>
  );
}
