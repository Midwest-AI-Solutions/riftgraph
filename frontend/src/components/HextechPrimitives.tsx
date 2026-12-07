"use client";

import { ReactNode } from "react";
import { motion } from "motion/react";

export function HextechSectionHeader({
  eyebrow,
  title,
  right,
}: {
  eyebrow?: string;
  title: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-[#785A28]/45 pb-2.5">
      <div>
        {eyebrow && (
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#0AC8B9]">
            {eyebrow}
          </div>
        )}
        <h3 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F0E6D2]">
          {title}
        </h3>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function HextechCrest({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
      {/* Outer forged brass octagon */}
      <polygon
        points="22,2 38,10 42,22 38,34 22,42 6,34 2,22 6,10"
        fill="#061220"
        stroke="#C8AA6E"
        strokeWidth="1.6"
      />
      {/* Inner recessed teal hexagon */}
      <polygon
        points="22,7 34,14 34,30 22,37 10,30 10,14"
        fill="#091C2F"
        stroke="#0AC8B9"
        strokeWidth="1"
        strokeOpacity="0.8"
      />
      {/* Center rune diamond */}
      <polygon points="22,13 28,22 22,31 16,22" fill="#0AC8B9" fillOpacity="0.22" stroke="#F0E6D2" strokeWidth="1.2" />
      <circle cx="22" cy="22" r="2.2" fill="#C8AA6E" />
    </svg>
  );
}

export function RoleGlyph({ role, className = "h-3.5 w-3.5" }: { role: string; className?: string }) {
  const r = role.toUpperCase();
  if (r === "TOP") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M2 12V2H12" stroke="currentColor" strokeWidth="2.2" />
        <path d="M6 14H14V6" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.35" />
        <rect x="6.5" y="6.5" width="3" height="3" fill="currentColor" fillOpacity="0.4" />
      </svg>
    );
  }
  if (r === "JUNGLE") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M8 2C6.5 5 5.5 7 5.5 10.5L8 14L10.5 10.5C10.5 7 9.5 5 8 2Z" fill="currentColor" />
        <path d="M3 5.5C3.5 8 4.2 9.5 5 11" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.7" />
        <path d="M13 5.5C12.5 8 11.8 9.5 11 11" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.7" />
      </svg>
    );
  }
  if (r === "MID") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M2.5 13.5L13.5 2.5" stroke="currentColor" strokeWidth="2.4" />
        <path d="M2 7V2H7" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.35" />
        <path d="M9 14H14V9" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.35" />
      </svg>
    );
  }
  if (r === "BOT") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
        <path d="M4 14H14V4" stroke="currentColor" strokeWidth="2.2" />
        <path d="M2 10V2H10" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.35" />
        <rect x="6.5" y="6.5" width="3" height="3" fill="currentColor" fillOpacity="0.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M8 2L13 5V9.5C13 12 10.8 13.7 8 14.5C5.2 13.7 3 12 3 9.5V5L8 2Z" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="8" cy="8" r="1.8" fill="currentColor" />
    </svg>
  );
}

export const hextechContainerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.045, delayChildren: 0.02 },
  },
};

export const hextechItemVariants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function HextechDiamondDivider() {
  return (
    <div className="relative my-4 flex items-center justify-center">
      <div className="hex-divider w-full" />
      <div className="absolute h-2 w-2 rotate-45 border border-[#C8AA6E] bg-[#010A13]" />
    </div>
  );
}

export function HextechMeterBar({
  value,
  tone = "teal",
}: {
  value: number;
  tone?: "teal" | "gold" | "crimson";
}) {
  const pct = Math.max(2, Math.min(100, Math.round(value * 100)));
  const grad =
    tone === "gold"
      ? "from-[#785A28] via-[#C8AA6E] to-[#F0E6D2]"
      : tone === "crimson"
      ? "from-[#7A1C29] via-[#C83232] to-[#FF6B7E]"
      : "from-[#035E6B] via-[#0AC8B9] to-[#7CF7EC]";

  return (
    <div className="relative h-2 w-full overflow-hidden border border-[#785A28]/50 bg-[#010A13]">
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: pct / 100 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "left center" }}
        className={`h-full w-full bg-gradient-to-r ${grad}`}
      />
    </div>
  );
}
