import { ShieldAlert, ShieldCheck, ShieldQuestionMark, ShieldX, type LucideIcon } from "lucide-react";
import type { RiskLevel, Verdict } from "@/lib/types";

export type Tone = "danger" | "warning" | "safe" | "unknown";

export const VERDICT_UI: Record<Verdict, { tone: Tone; Icon: LucideIcon; color: string; ink: string }> = {
  dangerous: { tone: "danger", Icon: ShieldX, color: "var(--cq-danger)", ink: "var(--cq-danger-ink)" },
  suspicious: { tone: "warning", Icon: ShieldAlert, color: "var(--cq-warning)", ink: "var(--cq-warning-ink)" },
  low: { tone: "safe", Icon: ShieldCheck, color: "var(--cq-safe)", ink: "var(--cq-safe-ink)" },
  unverified: { tone: "unknown", Icon: ShieldQuestionMark, color: "var(--cq-unknown)", ink: "var(--cq-unknown-ink)" },
};

export const RISK_COLOR: Record<RiskLevel, string> = {
  low: "var(--cq-safe)",
  medium: "var(--cq-warning)",
  high: "var(--cq-danger)",
};

export const TONE_TEXT: Record<Tone, string> = {
  danger: "text-danger-ink",
  warning: "text-warning-ink",
  safe: "text-safe-ink",
  unknown: "text-unknown-ink",
};

export const TONE_BG: Record<Tone, string> = {
  danger: "bg-danger/12 border-danger/30",
  warning: "bg-warning/12 border-warning/30",
  safe: "bg-safe/12 border-safe/30",
  unknown: "bg-unknown/12 border-unknown/30",
};
