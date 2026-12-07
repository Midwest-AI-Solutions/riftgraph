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
    size === "sm" ? "h-7 w-7 text-[10px]" : size === "lg" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";

  return (
    <div className="flex items-center gap-2 min-w-0">
      <div
        className={`relative shrink-0 overflow-hidden rounded-md border ${
          banned
            ? "border-rose-500/60 grayscale opacity-70"
            : locked
            ? "border-amber-500/50 grayscale opacity-55"
            : "border-slate-700/80"
        } bg-slate-900 ${dim} flex items-center justify-center font-semibold text-slate-300`}
      >
        {!imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={championIconUrl(name)}
            alt={name}
            className="h-full w-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{name.slice(0, 2).toUpperCase()}</span>
        )}
        {banned && (
          <div className="absolute inset-0 flex items-center justify-center bg-rose-950/50">
            <span className="h-[2px] w-full rotate-45 bg-rose-400" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div
          className={`truncate font-medium ${
            size === "sm" ? "text-xs" : "text-sm"
          } ${locked ? "line-through text-slate-500" : "text-slate-100"}`}
        >
          {name}
        </div>
        {subtitle && <div className="truncate text-[11px] text-slate-400 tabular-nums">{subtitle}</div>}
      </div>
    </div>
  );
}
