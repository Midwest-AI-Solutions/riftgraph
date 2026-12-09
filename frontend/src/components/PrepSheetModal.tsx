"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, FileText, Printer, X } from "lucide-react";
import { DraftEvaluation, TeamDossier } from "@/lib/api";

interface PrepSheetModalProps {
  open: boolean;
  onClose: () => void;
  ownTeamName: string;
  dossier: TeamDossier;
  draftEval?: DraftEvaluation | null;
  blueBans?: string[];
  redBans?: string[];
  bluePicks?: string[];
  redPicks?: string[];
}

export function PrepSheetModal({
  open,
  onClose,
  ownTeamName,
  dossier,
  draftEval,
  blueBans = [],
  redBans = [],
  bluePicks = [],
  redPicks = [],
}: PrepSheetModalProps) {
  const [copied, setCopied] = useState(false);

  const markdownSheet = useMemo(() => {
    const lines: string[] = [];
    const { record, macro, draft } = dossier;
    const drop = Math.round((record.games_1_2.win_rate - record.fearless_games_3_5.win_rate) * 100);
    lines.push(`# Match-Day Prep Sheet: ${ownTeamName} vs. ${dossier.team.name}`);
    lines.push("");
    lines.push("## 1. Executive Telemetry");
    lines.push(
      `- **Overall:** ${Math.round(record.overall.win_rate * 100)}% (${record.overall.wins}W-${record.overall.games - record.overall.wins}L, n=${record.overall.games})`
    );
    lines.push(
      `- **Side Split:** Blue ${Math.round(record.blue.win_rate * 100)}% (n=${record.blue.games}) | Red ${Math.round(record.red.win_rate * 100)}% (n=${record.red.games})`
    );
    lines.push(
      `- **Fearless Shift:** Games 1–2 ${Math.round(record.games_1_2.win_rate * 100)}% → Games 3–5 ${Math.round(record.fearless_games_3_5.win_rate * 100)}% (${drop > 0 ? `-${drop}pp drop` : `+${Math.abs(drop)}pp`})`
    );
    lines.push(
      `- **0–14m Early Script:** First Grubs ${Math.round(macro.first_grubs_rate * 100)}% | First Dragon ${Math.round(macro.first_drake_rate * 100)}% | First Blood ${Math.round(macro.first_blood_rate * 100)}% | JG Pathing: Top ${Math.round(macro.jg_quadrant_bias.top * 100)}% / Bot ${Math.round(macro.jg_quadrant_bias.bot * 100)}%`
    );
    lines.push("");

    if (dossier.counter_strategies.length > 0) {
      lines.push("## 2. Priority Counter-Strategies");
      for (const cs of dossier.counter_strategies.slice(0, 4)) {
        lines.push(`- **${cs.title}:** ${cs.action_text} *(${cs.trigger_condition})*`);
      }
      lines.push("");
    }

    lines.push("## 3. 5-Role Comfort Pools & Target Bans");
    for (const p of dossier.roster_pools) {
      const top3 = p.top_champions
        .slice(0, 3)
        .map((c) => `${c.champion} (${c.wins}W-${c.games - c.wins}L, ${Math.round(c.win_rate * 100)}%)`)
        .join(", ");
      lines.push(`- **${p.role} — ${p.player_name}** (${p.unique_champions} unique): ${top3}`);
    }
    if (draft.b1_priority.length > 0) {
      lines.push(
        `- **Blue B1 Openers:** ${draft.b1_priority
          .slice(0, 4)
          .map((b) => `${b.champion} (${b.count}x)`)
          .join(", ")}`
      );
    }
    lines.push("");

    const vlmTraits = dossier.ontology_traits.filter((t) => t.evidence_clips.length > 0);
    if (vlmTraits.length > 0) {
      lines.push("## 4. Film-Verified Ontology Habits (Clickable Proof)");
      for (const t of vlmTraits.slice(0, 6)) {
        const clip = t.evidence_clips[0];
        const link = clip.vod_url ? `${clip.vod_url}&t=${clip.timestamp_s}s` : "";
        lines.push(
          `- **[${t.polarity}] ${t.subject} — ${t.trait_label}:** ${t.summary} → *Counter:* ${t.counterplay_hint} ${link ? `[Proof G${clip.game_number}](${link})` : ""}`
        );
      }
      lines.push("");
    }

    if (draftEval && (bluePicks.length || redPicks.length || blueBans.length || redBans.length)) {
      const bPct = Math.round(draftEval.win_probability.blue * 100);
      const rPct = 100 - bPct;
      lines.push(`## 5. Active Bo5 Fearless Draft Board (Game ${draftEval.game_number})`);
      lines.push(`- **Live Win Odds:** Blue ${bPct}% vs Red ${rPct}%`);
      lines.push(`- **Blue Bans:** ${blueBans.join(", ") || "—"} | **Red Bans:** ${redBans.join(", ") || "—"}`);
      lines.push(`- **Blue Picks:** ${bluePicks.join(", ") || "—"} | **Red Picks:** ${redPicks.join(", ") || "—"}`);
      if (draftEval.locked_champions.all.length > 0) {
        lines.push(`- **Fearless Vault Locked:** ${draftEval.locked_champions.all.join(", ")}`);
      }
      if (draftEval.empirical_insights?.lane_counters.length) {
        lines.push(
          `- **Empirical Lane Matchups:** ${draftEval.empirical_insights.lane_counters
            .map(
              (m) =>
                `${m.role} ${m.blue_champion} vs ${m.red_champion} (${Math.round(m.blue_win_rate * 100)}% WR, n=${m.games})`
            )
            .join(" | ")}`
        );
      }
    }
    return lines.join("\n");
  }, [ownTeamName, dossier, draftEval, blueBans, redBans, bluePicks, redPicks]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdownSheet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in headless tests
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="prep-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
          onClick={onClose}
        >
          <motion.div
            key="prep-sheet-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="prep-sheet-printable pit-surface-raised flex max-h-[86dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg shadow-2xl print:max-h-none print:border-none print:bg-white print:text-black print:shadow-none"
          >
            {/* Header Actions (hidden when printing) */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 print:hidden">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#009EE3]" />
                <span className="font-display text-sm font-semibold text-white">
                  Match-Day Coach Prep Sheet — {ownTeamName} vs. {dossier.team.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied Markdown" : "Copy Markdown"}
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded bg-[#009EE3] px-3 py-1.5 text-xs font-semibold text-[#05111B] hover:bg-[#1EB2F3]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  onClick={onClose}
                  className="rounded p-1.5 text-[#8F9BB0] hover:bg-white/10 hover:text-white"
                  aria-label="Close prep sheet"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Structured 1-Page Coach Brief */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs leading-relaxed">
              <div className="flex flex-wrap items-end justify-between border-b border-white/10 pb-3 print:border-slate-300">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-[#009EE3]">
                    RIFTGRAPH MATCH-DAY DOSSIER
                  </div>
                  <h2 className="font-display text-xl font-bold text-white print:text-black">
                    {ownTeamName} vs. {dossier.team.name}
                  </h2>
                </div>
                <div className="font-mono text-[11px] text-[#8F9BB0] tabular-nums print:text-slate-600">
                  {dossier.record.overall.wins}W–
                  {dossier.record.overall.games - dossier.record.overall.wins}L (
                  {Math.round(dossier.record.overall.win_rate * 100)}%) · Blue{" "}
                  {Math.round(dossier.record.blue.win_rate * 100)}% / Red{" "}
                  {Math.round(dossier.record.red.win_rate * 100)}%
                </div>
              </div>

              {/* Priority Exploits */}
              <div>
                <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#8F9BB0]">
                  Priority Game Plan &amp; Exploits
                </h3>
                <ul className="space-y-1.5 text-[#E8EDF5] print:text-slate-800">
                  {dossier.counter_strategies.slice(0, 4).map((cs) => (
                    <li key={cs.strategy_id} className="rounded border border-white/[0.08] bg-[#090C12] px-3 py-2 print:border-slate-200 print:bg-slate-50">
                      <strong className="text-white print:text-black">{cs.title}:</strong> {cs.action_text}{" "}
                      <span className="text-[#8F9BB0]">({cs.trigger_condition})</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 5-Role Comfort Table */}
              <div>
                <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#8F9BB0]">
                  5-Role Comfort Targets
                </h3>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
                  {dossier.roster_pools.map((p) => (
                    <div
                      key={p.player_id}
                      className="rounded border border-white/[0.08] bg-[#090C12] p-2.5 print:border-slate-200 print:bg-white"
                    >
                      <div className="font-mono text-[9px] text-[#009EE3]">{p.role}</div>
                      <div className="font-semibold text-white print:text-black">{p.player_name}</div>
                      <div className="mt-1 space-y-0.5 font-mono text-[10px] text-[#B5C0D0] print:text-slate-700">
                        {p.top_champions.slice(0, 3).map((c) => (
                          <div key={c.champion} className="truncate">
                            {c.champion} ({Math.round(c.win_rate * 100)}%, {c.games}g)
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Film-Verified Habits */}
              {dossier.ontology_traits.some((t) => t.evidence_clips.length > 0) && (
                <div>
                  <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5A524]">
                    Film-Verified VLM Habits (Timestamped Proof)
                  </h3>
                  <div className="space-y-1.5">
                    {dossier.ontology_traits
                      .filter((t) => t.evidence_clips.length > 0)
                      .slice(0, 5)
                      .map((t) => (
                        <div
                          key={t.edge_id}
                          className="rounded border border-white/[0.08] bg-[#090C12] px-3 py-2 print:border-slate-200 print:bg-white"
                        >
                          <span className="font-semibold text-white print:text-black">
                            [{t.polarity}] {t.subject} — {t.trait_label}:
                          </span>{" "}
                          <span className="text-[#CBD5E1] print:text-slate-700">{t.summary}</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Active Bo5 Draft Snapshot if present */}
              {draftEval && (bluePicks.length > 0 || redPicks.length > 0) && (
                <div className="rounded border border-[#009EE3]/30 bg-[#009EE3]/[0.05] p-3 print:border-slate-300 print:bg-slate-50">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#009EE3]">
                    Active Bo5 Fearless State · Game {draftEval.game_number} (Blue{" "}
                    {Math.round(draftEval.win_probability.blue * 100)}% / Red{" "}
                    {100 - Math.round(draftEval.win_probability.blue * 100)}%)
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-3 font-mono text-[11px]">
                    <div>
                      <strong className="text-[#38BDF8]">BLUE:</strong> {bluePicks.join(", ") || "—"}
                    </div>
                    <div>
                      <strong className="text-[#F87171]">RED:</strong> {redPicks.join(", ") || "—"}
                    </div>
                  </div>
                  {draftEval.locked_champions.all.length > 0 && (
                    <div className="mt-1 font-mono text-[10px] text-[#F5A524]">
                      Vault Locked: {draftEval.locked_champions.all.join(", ")}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
