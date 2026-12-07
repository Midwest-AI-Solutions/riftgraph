"use client";

import { useState } from "react";
import { championIconUrl } from "@/lib/api";

interface ChampionBadgeProps {
  name: string;
  size?: "sm" | "md" | "lg";
  locked?: boolean;
  banned?: boolean;
  subtitle?: string;
}

export function ChampionBadge({
  name,
  size = "md",
  locked = false,
  banned = false,
  subtitle,
}: ChampionBadgeProps) {
  const [imgError, setImgError] = useState(false);
  const dim =
    size === "sm" ? "h-8 w-8 text-[10px]" : size === "lg" ? "h-12 w-12 text-sm" : "h-10 w-10 text-xs";

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`relative shrink-0 overflow-hidden border transition-transform duration-150 ${
          banned
            ? "border-[#E84057]/80 grayscale opacity-75"
            : locked
            ? "border-[#785A28]/70 grayscale opacity-55"
            : "border-[#C8AA6E]/75 shadow-[inset_0_0_8px_rgba(1,10,19,0.75)]"
        } bg-[#06101D] ${dim} flex items-center justify-center font-display font-bold text-[#C8AA6E]`}
      >
        {!imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={championIconUrl(name)}
            alt={name}
            className="h-full w-full scale-[1.08] object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{name.slice(0, 2).toUpperCase()}</span>
        )}
        {banned && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#3A0A12]/55">
            <span className="h-[2px] w-[140%] rotate-45 bg-[#E84057] shadow-[0_0_6px_#E84057]" />
          </div>
        )}
        {locked && !banned && (
          <div className="absolute inset-0 border border-[#C8AA6E]/40 bg-[#010A13]/45" />
        )}
      </div>
      <div className="min-w-0">
        <div
          className={`truncate font-semibold tracking-wide ${
            size === "sm" ? "text-xs" : "text-sm"
          } ${locked ? "line-through text-[#785A28]" : "text-[#F0E6D2]"}`}
        >
          {name}
        </div>
        {subtitle && (
          <div className="truncate font-mono text-[10px] text-[#A09B8C] tabular-nums">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
