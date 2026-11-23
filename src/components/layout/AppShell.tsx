"use client";

import { WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "@/store/AppProvider";
import { BottomNav, Sidebar, TopBar } from "./Navigation";

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

function OfflineBanner() {
  const online = useOnline();
  const { d } = useApp();
  if (online) return null;
  return (
    <div role="status" className="mx-auto mt-3 flex max-w-6xl items-center gap-2.5 px-4 sm:px-6">
      <div className="flex w-full items-center gap-2.5 rounded-2xl border border-warning/30 bg-warning/12 px-4 py-2.5 text-sm font-semibold text-warning-ink">
        <WifiOff className="size-4 shrink-0" />
        {d.network.offline}
      </div>
    </div>
  );
}

function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
  }, []);
  return null;
}

export function Background() {
  return (
    <>
      <div className="cq-aurora" aria-hidden />
      <div className="cq-grid" aria-hidden />
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const bare = pathname === "/onboarding";
  return (
    <div className="relative min-h-dvh">
      <Background />
      <ServiceWorkerRegister />
      {bare ? (
        <div className="relative z-10">{children}</div>
      ) : (
        <>
          <Sidebar />
          <div className="relative z-10 lg:pl-72">
            <TopBar />
            <OfflineBanner />
            <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-32 pt-2 sm:px-6 lg:pb-14">
              {children}
            </main>
          </div>
          <BottomNav />
        </>
      )}
    </div>
  );
}
