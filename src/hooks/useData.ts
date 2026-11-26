"use client";

import { useEffect, useState } from "react";
import type { SourcesStatus } from "@/lib/types";
import { HISTORY_EVENT, listHistory, type HistoryEntry } from "@/services/historyService";
import { getDeviceStats, STATS_EVENT, type DeviceStats } from "@/services/localStatsService";

let sourcesCache: SourcesStatus | null = null;
let sourcesPromise: Promise<SourcesStatus | null> | null = null;

function loadSources(): Promise<SourcesStatus | null> {
  if (sourcesCache) return Promise.resolve(sourcesCache);
  sourcesPromise ??= fetch("/api/sources", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<SourcesStatus>) : null))
    .then((s) => {
      sourcesCache = s;
      return s;
    })
    .catch(() => null)
    .finally(() => {
      sourcesPromise = null;
    });
  return sourcesPromise;
}

/** Статус подключения источников (только флаги, без ключей). undefined — загрузка, null — ошибка. */
export function useSources(): SourcesStatus | null | undefined {
  const [s, setS] = useState<SourcesStatus | null | undefined>(sourcesCache ?? undefined);
  useEffect(() => {
    let alive = true;
    loadSources().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, []);
  return s;
}

export function connectedCount(s: SourcesStatus): { n: number; total: number } {
  const vtActive = s.virustotal.configured && s.virustotal.enabled && s.virustotal.licenseConfirmed;
  const local = s.phishing_database?.enabled ? 1 : 0;
  const n = Number(s.phishing_database?.enabled && s.phishing_database.ready) + Number(s.google_web_risk.configured) + Number(s.urlhaus.configured) + Number(vtActive);
  return { n, total: 2 + local + (vtActive ? 1 : 0) };
}

/** Статистика устройства с подпиской на обновления. */
export function useDeviceStats(windowDays = 14): DeviceStats | null {
  const [stats, setStats] = useState<DeviceStats | null>(null);
  useEffect(() => {
    const update = () => setStats(getDeviceStats(windowDays));
    update();
    window.addEventListener(STATS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(STATS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, [windowDays]);
  return stats;
}

export function useHistory(): HistoryEntry[] | null {
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  useEffect(() => {
    const update = () => setItems(listHistory());
    update();
    window.addEventListener(HISTORY_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(HISTORY_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return items;
}
