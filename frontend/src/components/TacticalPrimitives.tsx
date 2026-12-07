"use client";

import { ReactNode } from "react";
import { motion } from "motion/react";
import { championMonogram } from "@/lib/api";

/* 100% Original Geometric Brand Mark for RiftGraph (zero Riot IP) */
export function RiftGraphMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="4" fill="#0E131D" stroke="#009EE3" strokeWidth="1.5" />
      <path d="M8 23L16 9L24 23" stroke="#E8EDF5" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M12 20H20" stroke="#009EE3" strokeWidth="1.8" />
      <circle cx="16" cy="9" r="2.2" fill="#009EE3" />
      <circle cx="8" cy="23" r="1.8" fill="#E8EDF5" />
      <circle cx="24" cy="23" r="1.8" fill="#E8EDF5" />
    </svg>
  );
}

/* Original minimalist geometric lane/position glyphs */
export function PositionGlyph({ role, className = "h-3.5 w-3.5" }: { role: string; className?: string }) {
  const r = role.toUpperCase();
  if (r === "TOP") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M2.5 11.5V2.5H11.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
        <path d="M6.5 13.5H13.5V6.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.3" />
      </svg>
    );
  }
  if (r === "JUNGLE") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <polygon points="8,2 13,8 8,14 3,8" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="8" cy="8" r="1.8" fill="currentColor" />
      </svg>
    );
  }
  if (r === "MID") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M3 13L13 3" stroke="currentColor" strokeWidth="2.3" strokeLinecap="square" />
        <path d="M2.5 6.5V2.5H6.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.3" />
        <path d="M9.5 13.5H13.5V9.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.3" />
      </svg>
    );
  }
  if (r === "BOT") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M4.5 13.5H13.5V4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
        <path d="M2.5 9.5V2.5H9.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M8 2.5L13 5V9.2C13 11.7 10.8 13.2 8 14C5.2 13.2 3 11.7 3 9.2V5L8 2.5Z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 5.8V10.4M5.7 8.1H10.3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/* Original geometric Archetype Sigils (zero Riot artwork) */
export function archetypeAccent(archetypes?: string[]): {
  color: string;
  bg: string;
  border: string;
  shortLabel: string;
} {
  const first = (archetypes?.[0] ?? "").toLowerCase();
  if (first.includes("engage") || first.includes("front")) {
    return {
      color: "text-[#38BDF8]",
      bg: "bg-[#38BDF8]/12",
      border: "border-[#38BDF8]/35",
      shortLabel: "ENGAGE",
    };
  }
  if (first.includes("skirmisher") || first.includes("dive") || first.includes("split")) {
    return {
      color: "text-[#F87171]",
      bg: "bg-[#F87171]/12",
      border: "border-[#F87171]/35",
      shortLabel: "SKIRMISH",
    };
  }
  if (first.includes("mage") || first.includes("control") || first.includes("poke")) {
    return {
      color: "text-[#A78BFA]",
      bg: "bg-[#A78BFA]/12",
      border: "border-[#A78BFA]/35",
      shortLabel: "CONTROL",
    };
  }
  if (first.includes("adc") || first.includes("hypercarry")) {
    return {
      color: "text-[#F5A524]",
      bg: "bg-[#F5A524]/12",
      border: "border-[#F5A524]/35",
      shortLabel: "CARRY",
    };
  }
  if (first.includes("enchanter") || first.includes("peel") || first.includes("weak")) {
    return {
      color: "text-[#34D399]",
      bg: "bg-[#34D399]/12",
      border: "border-[#34D399]/35",
      shortLabel: "ANCHOR",
    };
  }
  return {
    color: "text-[#94A3B8]",
    bg: "bg-white/[0.05]",
    border: "border-white/15",
    shortLabel: "FLEX",
  };
}

/* 100% IP-Free Tactical Champion Chip (Monogram Seal + Role/Archetype tint) */
export function ChampionSeal({
  name,
  role,
  archetypes,
  size = "md",
  banned = false,
  locked = false,
  subtitle,
}: {
  name: string;
  role?: string;
  archetypes?: string[];
  size?: "xs" | "sm" | "md";
  banned?: boolean;
  locked?: boolean;
  subtitle?: string;
}) {
  const accent = archetypeAccent(archetypes);
  const dim =
    size === "xs"
      ? "h-6 w-6 text-[9px]"
      : size === "sm"
      ? "h-7 w-7 text-[10px]"
      : "h-9 w-9 text-xs";

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`relative flex shrink-0 items-center justify-center rounded font-mono font-bold tracking-tight border ${dim} ${
          banned
            ? "border-[#E5484D]/60 bg-[#E5484D]/12 text-[#E5484D]"
            : locked
            ? "border-[#F5A524]/45 bg-[#F5A524]/10 text-[#F5A524]/70"
            : `${accent.border} ${accent.bg} ${accent.color}`
        }`}
      >
        <span>{championMonogram(name)}</span>
        {banned && (
          <span className="pointer-events-none absolute inset-x-0.5 h-[1.5px] rotate-45 bg-[#E5484D]" />
        )}
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`truncate font-medium ${
              size === "xs" ? "text-xs" : "text-[13px]"
            } ${locked ? "line-through text-[#5A667C]" : "text-[#E8EDF5]"}`}
          >
            {name}
          </span>
          {role && (
            <span className="shrink-0 font-mono text-[9px] uppercase text-[#5A667C]">
              {role === "SUPPORT" ? "SUP" : role === "JUNGLE" ? "JG" : role}
            </span>
          )}
        </div>
        {subtitle && (
          <div className="truncate font-mono text-[10px] text-[#8F9BB0] tabular-nums">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

export function TelemetryBar({
  value,
  tone = "blue",
}: {
  value: number;
  tone?: "blue" | "red" | "amber" | "emerald";
}) {
  const pct = Math.max(2, Math.min(100, Math.round(value * 100)));
  const fill =
    tone === "red"
      ? "bg-[#E5484D]"
      : tone === "amber"
      ? "bg-[#F5A524]"
      : tone === "emerald"
      ? "bg-[#22C55E]"
      : "bg-[#009EE3]";

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: pct / 100 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "left center" }}
        className={`h-full w-full rounded-full ${fill}`}
      />
    </div>
  );
}

export function SectionTitle({
  label,
  right,
}: {
  label: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F9BB0]">
        {label}
      </h3>
      {right}
    </div>
  );
}
