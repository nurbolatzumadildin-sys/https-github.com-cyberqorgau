"use client";

import { Link2 } from "lucide-react";
import { CheckFlow } from "@/components/scan/CheckFlow";
import { PageHeader } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";

export default function CheckPage() {
  const { d } = useApp();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={d.check.title} subtitle={d.check.subtitle} icon={<Link2 className="size-6" />} />
      <CheckFlow />
    </div>
  );
}
