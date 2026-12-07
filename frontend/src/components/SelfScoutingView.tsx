"use client";

import { ShieldAlert, Sparkles } from "lucide-react";
import { SelfScoutPayload } from "@/lib/api";

interface SelfScoutingViewProps {
  data: SelfScoutPayload;
}

export function SelfScoutingView({ data }: SelfScoutingViewProps) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#00AEEF]/35 bg-gradient-to-r from-[#0A1A30] to-[#0E1525] p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-[#6CD4FF]">
          <ShieldAlert className="h-4 w-4" />
          Self-Scouting &amp; Tendency Leak Audit — {data.team.name}
        </div>
        <p className="mt-1 text-xs text-slate-300">
          Applies the exact same GRID + Ontology scouting engine to {data.team.name}&apos;s own matches so
          coaches can patch predictable B1 openers, Fearless Game 3–5 pool vulnerabilities, and
          side-rate leaks before opponents exploit them.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {data.leaks.map((leak, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-800 bg-[#0E1525] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-white">{leak.title}</span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                  leak.severity === "HIGH"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-200"
                }`}
              >
                {leak.severity} · {leak.leak_type}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-300">{leak.evidence}</p>
            <div className="mt-3 rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-2.5 text-xs text-emerald-200">
              <div className="mb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-400">
                <Sparkles className="h-3 w-3" /> Coach Fix
              </div>
              {leak.remediation}
            </div>
          </div>
        ))}
        {data.leaks.length === 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5 text-xs text-slate-400">
            No major tendency leaks detected in current dataset.
          </div>
        )}
      </div>
    </div>
  );
}
