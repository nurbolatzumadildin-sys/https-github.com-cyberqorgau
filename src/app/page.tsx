"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { HomeDashboard } from "@/components/home/HomeDashboard";
import { ProtectionPill } from "@/components/home/ProtectionPill";
import { UrlForm } from "@/components/scan/UrlForm";
import { useApp } from "@/store/AppProvider";
import { setPendingCheck } from "@/store/scanSession";

export default function HomePage() {
  const { d, settings, settingsReady } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (settingsReady && !settings.onboarded) router.replace("/onboarding");
  }, [settingsReady, settings.onboarded, router]);

  const start = (url: string) => {
    setPendingCheck(url, "home");
    router.push("/check");
  };

  return (
    <div className="space-y-8">
      <section className="relative pt-4 text-center sm:pt-8 animate-fade-up">
        <div className="mb-5 flex justify-center">
          <ProtectionPill />
        </div>
        <h1 className="mx-auto max-w-3xl text-[32px] font-extrabold leading-[1.08] tracking-tight text-fg sm:text-5xl">
          {d.home.heroTitle.split(" ").slice(0, -1).join(" ")} <span className="text-gradient">{d.home.heroTitle.split(" ").slice(-1)}</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">{d.home.heroSubtitle}</p>
        <div className="mx-auto mt-7 max-w-3xl">
          <UrlForm onSubmit={start} />
        </div>
      </section>
      <HomeDashboard />
    </div>
  );
}
