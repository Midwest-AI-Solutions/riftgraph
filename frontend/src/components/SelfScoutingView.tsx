"use client";

import { motion } from "motion/react";
import { ShieldAlert, Sparkles } from "lucide-react";
import { SelfScoutPayload } from "@/lib/api";
import {
  hextechContainerVariants,
  hextechItemVariants,
  HextechSectionHeader,
} from "./HextechPrimitives";

interface SelfScoutingViewProps {
  data: SelfScoutPayload;
}

export function SelfScoutingView({ data }: SelfScoutingViewProps) {
  return (
    <motion.div
      variants={hextechContainerVariants}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      <motion.section variants={hextechItemVariants} className="hex-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#0AC8B9]">
              <ShieldAlert className="h-3.5 w-3.5" />
              INTERNAL COUNTER-INTELLIGENCE AUDIT
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.12em] text-[#F0E6D2]">
              {data.team.name} — Self-Scouting &amp; Leak Detection
            </h2>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[#A09B8C]">
              Applies the same GRID telemetry and Fearless Ontology queries to {data.team.name}&apos;s own
              pro match history so coaching staff can patch side-rate gaps and narrow Fearless Game
              3–5 pools before playoff opponents exploit them.
            </p>
          </div>
          <div className="border border-[#785A28]/60 bg-[#040C17] px-4 py-2.5 text-right font-mono">
            <div className="text-[10px] uppercase tracking-widest text-[#A09B8C]">
              OVERALL RECORD
            </div>
            <div className="mt-0.5 font-display text-xl font-bold text-[#0AC8B9] tabular-nums">
              {Math.round(data.record.overall.win_rate * 100)}%
            </div>
            <div className="text-[10px] text-[#C8AA6E] tabular-nums">
              {data.record.overall.wins}W–{data.record.overall.games - data.record.overall.wins}L
            </div>
          </div>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {data.leaks.map((leak, idx) => (
          <motion.article
            key={idx}
            variants={hextechItemVariants}
            className="hex-panel p-5"
          >
            <HextechSectionHeader
              eyebrow={leak.leak_type}
              title={leak.title}
              right={
                <span
                  className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                    leak.severity === "HIGH"
                      ? "border-[#E84057] bg-[#E84057]/15 text-[#FF8C9C]"
                      : "border-[#C8AA6E] bg-[#C8AA6E]/15 text-[#F0E6D2]"
                  }`}
                >
                  {leak.severity} PRIORITY
                </span>
              }
            />
            <p className="text-xs leading-relaxed text-[#D6CEBE]">{leak.evidence}</p>
            <div className="mt-4 border-l-2 border-[#0AC8B9] bg-[#041821] p-3">
              <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#0AC8B9]">
                <Sparkles className="h-3 w-3" /> Coach Remediation
              </div>
              <p className="text-xs text-[#F0E6D2]">{leak.remediation}</p>
            </div>
          </motion.article>
        ))}

        {data.leaks.length === 0 && (
          <div className="hex-panel p-6 text-xs text-[#A09B8C]">
            No major tendency leaks detected in current dataset.
          </div>
        )}
      </div>
    </motion.div>
  );
}
