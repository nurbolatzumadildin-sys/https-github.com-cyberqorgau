import { useId } from "react";
import { cn } from "@/components/ui/cn";

/** Логотип CyberQorgau: щит с буквой Q (лупа-проверка). */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 48 48" className={cn("size-10", className)} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#18E07A" />
          <stop offset="0.5" stopColor="#20D6CF" />
          <stop offset="1" stopColor="#2F8CFF" />
        </linearGradient>
      </defs>
      <path
        d="M24 3.5 41 9.8v12.6c0 10.9-7.1 18.8-17 22.4-9.9-3.6-17-11.5-17-22.4V9.8z"
        fill={`url(#g${id})`}
        fillOpacity="0.14"
        stroke={`url(#g${id})`}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="23.2" cy="22.4" r="7.4" fill="none" stroke={`url(#g${id})`} strokeWidth="3.2" />
      <path d="m27.6 27 4.6 4.6" stroke={`url(#g${id})`} strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className="text-[19px] font-extrabold tracking-tight text-fg">
          Cyber<span className="text-gradient">Qorgau</span>
        </span>
      )}
    </span>
  );
}
