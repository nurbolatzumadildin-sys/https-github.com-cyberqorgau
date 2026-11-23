import { ShieldCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";

/**
 * Светящийся «орб» со щитом и волнами — как в референсе дизайна.
 * scanning — вращающийся радарный луч и пульсирующие кольца.
 */
export function ShieldOrb({
  color = "var(--cq-accent)",
  Icon = ShieldCheck,
  scanning,
  size = "md",
  className,
}: {
  color?: string;
  Icon?: LucideIcon;
  scanning?: boolean;
  size?: "md" | "lg";
  className?: string;
}) {
  const dim = size === "lg" ? "size-40 sm:size-44" : "size-28";
  return (
    <div className={cn("relative mx-auto grid place-items-center", className)} style={{ ["--orb" as string]: color }}>
      {/* волны */}
      <svg viewBox="0 0 400 120" className="pointer-events-none absolute left-1/2 top-1/2 w-[340%] max-w-[720px] -translate-x-1/2 -translate-y-1/2 opacity-80" aria-hidden>
        <defs>
          <linearGradient id="wave-a" x1="0" x2="1">
            <stop offset="0" stopColor="var(--cq-accent-3)" stopOpacity="0" />
            <stop offset="0.45" stopColor="var(--cq-accent-3)" stopOpacity="0.9" />
            <stop offset="1" stopColor="var(--cq-accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="wave-b" x1="0" x2="1">
            <stop offset="0" stopColor="var(--cq-accent-2)" stopOpacity="0" />
            <stop offset="0.6" stopColor="var(--cq-accent-2)" stopOpacity="0.85" />
            <stop offset="1" stopColor="var(--cq-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 90 C 90 30, 150 110, 200 62 S 320 10, 400 40" fill="none" stroke="url(#wave-a)" strokeWidth="2.2" />
        <path d="M0 70 C 80 110, 160 20, 205 60 S 300 100, 400 28" fill="none" stroke="url(#wave-b)" strokeWidth="1.6" />
        <path d="M0 100 C 110 60, 140 90, 200 66 S 330 50, 400 70" fill="none" stroke="url(#wave-a)" strokeWidth="1" className="cq-dash" />
      </svg>
      <div className={cn("relative grid place-items-center rounded-full", dim)}>
        {scanning && (
          <>
            <span className="absolute inset-0 rounded-full border-2 cq-pulse-ring" style={{ borderColor: "var(--orb)" }} aria-hidden />
            <span className="absolute inset-0 rounded-full border cq-pulse-ring [animation-delay:1.2s]" style={{ borderColor: "var(--orb)" }} aria-hidden />
            <span
              className="absolute inset-1 rounded-full cq-sweep"
              style={{ background: "conic-gradient(from 0deg, transparent 0deg, color-mix(in oklab, var(--orb) 55%, transparent) 60deg, transparent 90deg)" }}
              aria-hidden
            />
          </>
        )}
        <span
          className="absolute inset-0 rounded-full"
          style={{
            background: "radial-gradient(circle at 50% 40%, color-mix(in oklab, var(--orb) 38%, transparent), color-mix(in oklab, var(--cq-bg) 70%, transparent) 70%)",
            boxShadow: "0 0 60px -6px color-mix(in oklab, var(--orb) 70%, transparent), inset 0 0 30px color-mix(in oklab, var(--orb) 35%, transparent)",
            border: "1.5px solid color-mix(in oklab, var(--orb) 60%, transparent)",
          }}
          aria-hidden
        />
        <span className="absolute inset-[18%] rounded-full border" style={{ borderColor: "color-mix(in oklab, var(--orb) 45%, transparent)" }} aria-hidden />
        <Icon className={cn("relative", size === "lg" ? "size-14" : "size-11")} style={{ color: "var(--orb)", filter: "drop-shadow(0 0 12px var(--orb))" }} strokeWidth={1.8} />
      </div>
    </div>
  );
}
