"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Crosshair,
  FileText,
  Film,
  Network,
  ShieldAlert,
  Swords,
  X,
} from "lucide-react";
import { EvidenceClip, RosterPool, SelfScoutPayload, TeamDossier } from "@/lib/api";
import {
  ChampionSeal,
  PositionGlyph,
  SectionTitle,
  TelemetryBar,
} from "./TacticalPrimitives";
import { PrepSheetModal } from "./PrepSheetModal";
import { VodClipModal } from "./VodClipModal";

interface PrepBriefStageProps {
  ownTeamName: string;
  dossier: TeamDossier;
  selfScoutMode: boolean;
  selfScoutData: SelfScoutPayload | null;
  onGoToDraft: () => void;
  onGoToFilmOntology: () => void;
}

function PolarityChip({ polarity }: { polarity: string }) {
  const cls =
    polarity === "STRENGTH"
      ? "bg-[#22C55E]/12 text-[#4ADE80] border-[#22C55E]/30"
      : polarity === "WEAKNESS"
      ? "bg-[#E5484D]/12 text-[#F87171] border-[#E5484D]/30"
      : "bg-white/[0.06] text-[#CBD5E1] border-white/10";
  return (
    <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${cls}`}>
      {polarity}
    </span>
  );
}

export function PrepBriefStage({
  ownTeamName,
  dossier,
  selfScoutMode,
  selfScoutData,
  onGoToDraft,
  onGoToFilmOntology,
}: PrepBriefStageProps) {
  const [selectedPlayer, setSelectedPlayer] = useState<RosterPool | null>(null);
  const [activeClip, setActiveClip] = useState<{ clip: EvidenceClip; title: string } | null>(null);
  const [prepSheetOpen, setPrepSheetOpen] = useState(false);

  const { record, macro, draft } = dossier;
  const jg = macro.jg_quadrant_bias;
  const fearlessDrop = record.games_1_2.win_rate - record.fearless_games_3_5.win_rate;
  const topStrategy = dossier.counter_strategies[0] ?? null;

  return (
    <div className="space-y-5">
      {/* EXECUTIVE TELEMETRY STRIP (5-second coach scan) */}
      <section className="pit-surface rounded-lg overflow-hidden">
        {/* Top Priority Callout Bar */}
        <div className="flex flex-col gap-3 border-b border-white/[0.07] bg-[#111723] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            {selfScoutMode ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F5A524]" />
            ) : (
              <Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-[#009EE3]" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8F9BB0]">
                  {selfScoutMode ? "INTERNAL LEAK AUDIT" : "PRIMARY MATCHUP EXPLOIT"}
                </span>
                {!selfScoutMode && fearlessDrop >= 0.1 && (
                  <span className="rounded bg-[#F5A524]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#F5A524]">
                    FEARLESS DECAY −{Math.round(fearlessDrop * 100)}PP
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm font-medium text-white">
                {selfScoutMode
                  ? selfScoutData?.leaks[0]
                    ? `${selfScoutData.leaks[0].title} — ${selfScoutData.leaks[0].remediation}`
                    : "Review own side-rate splits and narrow Fearless pools below."
                  : topStrategy
                  ? `${topStrategy.title}: ${topStrategy.action_text}`
                  : `${dossier.team.name} posts ${Math.round(record.overall.win_rate * 100)}% WR across ${record.overall.games} GRID games — inspect role comfort & early pathing below.`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              onClick={() => setPrepSheetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] transition hover:border-[#009EE3]/60 hover:bg-white/[0.09]"
            >
              <FileText className="h-3.5 w-3.5 text-[#009EE3]" />
              Prep Sheet
            </button>
            <button
              onClick={onGoToFilmOntology}
              className="inline-flex items-center gap-1.5 rounded border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] transition hover:bg-white/[0.09]"
            >
              <Network className="h-3.5 w-3.5 text-[#8F9BB0]" />
              Film &amp; Graph
            </button>
            {!selfScoutMode && (
              <button
                onClick={onGoToDraft}
                className="inline-flex items-center gap-1.5 rounded bg-[#009EE3] px-3.5 py-1.5 text-xs font-semibold text-[#05111B] transition hover:bg-[#1EB2F3] active:scale-[0.98]"
              >
                <Swords className="h-3.5 w-3.5" />
                Draft vs. {dossier.team.name}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 5-Metric Unified Ledger (zero boxed cards) */}
        <div className="grid grid-cols-2 divide-y divide-white/[0.06] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          {[
            { label: "Overall", s: record.overall, accent: "text-white" },
            { label: "Blue Side", s: record.blue, accent: "text-[#38BDF8]" },
            { label: "Red Side", s: record.red, accent: "text-[#F87171]" },
            { label: "Games 1–2", s: record.games_1_2, accent: "text-[#E8EDF5]" },
            {
              label: "Fearless G3–G5",
              s: record.fearless_games_3_5,
              accent: fearlessDrop >= 0.1 ? "text-[#F5A524]" : "text-[#4ADE80]",
            },
          ].map((m) => (
            <div key={m.label} className="px-5 py-3.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8F9BB0]">
                {m.label}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className={`font-display text-2xl font-bold tabular-nums ${m.accent}`}>
                  {Math.round(m.s.win_rate * 100)}%
                </span>
                <span className="font-mono text-[11px] text-[#5A667C] tabular-nums">
                  {m.s.wins}W–{m.s.games - m.s.wins}L (n={m.s.games})
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SELF-SCOUT LEAK AUDIT STRIP (shown only when Self-Scout C9 toggle is active) */}
      {selfScoutMode && selfScoutData && (
        <section className="pit-surface rounded-lg p-5">
          <SectionTitle
            label={`Detected Tendency Leaks — ${selfScoutData.team.name}`}
            right={
              <span className="font-mono text-[10px] text-[#F5A524]">
                {selfScoutData.leaks.length} ACTION ITEMS
              </span>
            }
          />
          <div className="divide-y divide-white/[0.06]">
            {selfScoutData.leaks.map((leak, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        leak.severity === "HIGH"
                          ? "bg-[#E5484D]/15 text-[#F87171]"
                          : "bg-[#F5A524]/15 text-[#F5A524]"
                      }`}
                    >
                      {leak.severity}
                    </span>
                    <span className="text-sm font-semibold text-white">{leak.title}</span>
                  </div>
                  <p className="text-xs text-[#8F9BB0]">{leak.evidence}</p>
                </div>
                <div className="shrink-0 rounded border border-[#009EE3]/25 bg-[#009EE3]/[0.06] px-3 py-2 text-xs text-[#C7EAFC] md:max-w-sm">
                  <span className="font-mono text-[10px] font-semibold uppercase text-[#009EE3]">
                    FIX:{" "}
                  </span>
                  {leak.remediation}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* GOLDEN RATIO 62 / 38 CORE BRIEF */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT (62% -> 8 cols): 5-Role Roster Table + Ontology Playstyle Ledger */}
        <div className="space-y-5 lg:col-span-8">
          {/* 5-Role Matchup & Fearless Depth Table */}
          <section className="pit-surface rounded-lg overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  5-Role Comfort Pools &amp; Fearless Depth
                </h2>
                <p className="text-[11px] text-[#8F9BB0]">
                  Click any player row to inspect their full champion depth &amp; film evidence
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#5A667C]">
                {dossier.roster_pools.length} ACTIVE STARTERS
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-[#0B0F17] font-mono text-[10px] uppercase tracking-wider text-[#5A667C]">
                    <th className="py-2.5 pl-5 pr-3 font-medium">Role / Player</th>
                    <th className="px-3 py-2.5 font-medium">Top Comfort Picks (W-L · WR)</th>
                    <th className="px-3 py-2.5 font-medium text-right">Pool Depth</th>
                    <th className="py-2.5 pl-2 pr-4 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {dossier.roster_pools.map((p) => {
                    const isNarrow = p.unique_champions <= 14;
                    return (
                      <tr
                        key={p.player_id}
                        onClick={() => setSelectedPlayer(p)}
                        className="group cursor-pointer transition-colors hover:bg-white/[0.03]"
                      >
                        <td className="py-3 pl-5 pr-3 align-middle">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-white/10 bg-[#090C12] text-[#8F9BB0] group-hover:border-[#009EE3]/50 group-hover:text-[#009EE3]">
                              <PositionGlyph role={p.role} className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <div className="text-sm font-semibold text-white">
                                {p.player_name}
                              </div>
                              <div className="font-mono text-[10px] text-[#5A667C] tabular-nums">
                                {p.role} · {p.games_played}g
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <div className="flex flex-wrap gap-2">
                            {p.top_champions.slice(0, 3).map((c) => (
                              <div
                                key={c.champion}
                                className="rounded border border-white/[0.07] bg-[#090C12] px-2 py-1"
                              >
                                <ChampionSeal
                                  name={c.champion}
                                  archetypes={c.archetypes}
                                  size="xs"
                                  subtitle={`${c.wins}W-${c.games - c.wins}L · ${Math.round(c.win_rate * 100)}%`}
                                />
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right align-middle font-mono tabular-nums">
                          <div
                            className={`text-xs font-semibold ${
                              isNarrow ? "text-[#F5A524]" : "text-[#E8EDF5]"
                            }`}
                          >
                            {p.unique_champions} unique
                          </div>
                          <div className="text-[10px] text-[#5A667C]">
                            {isNarrow ? "Pinchable" : "Deep pool"}
                          </div>
                        </td>

                        <td className="py-3 pl-2 pr-4 align-middle text-right text-[#5A667C] group-hover:text-white">
                          <ChevronRight className="h-4 w-4 inline" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Ontology Playstyle Signals & Counterplay Ledger */}
          <section className="pit-surface rounded-lg p-5">
            <SectionTitle
              label="Verified Playstyle & Draft Signals (GRID + VLM)"
              right={
                <span className="font-mono text-[10px] text-[#5A667C]">
                  {dossier.ontology_traits.length} TOTAL
                </span>
              }
            />

            <div className="divide-y divide-white/[0.06]">
              {dossier.ontology_traits.slice(0, 7).map((tr) => (
                <div key={tr.edge_id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-white">{tr.trait_label}</span>
                      <PolarityChip polarity={tr.polarity} />
                      <span className="font-mono text-[10px] text-[#5A667C]">{tr.source_kind}</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#8F9BB0] tabular-nums">
                      n={tr.sample_count}/{tr.total_analyzed} · {Math.round(tr.confidence * 100)}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#B5C0D0]">{tr.summary}</p>
                  {tr.counterplay_hint && (
                    <p className="mt-1 text-xs text-[#7DD3FC]">
                      <span className="font-mono text-[10px] font-semibold uppercase text-[#009EE3]">
                        Action:{" "}
                      </span>
                      {tr.counterplay_hint}
                    </p>
                  )}
                  {tr.evidence_clips.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tr.evidence_clips.map((clip) => (
                        <button
                          key={clip.evidence_id}
                          onClick={() =>
                            setActiveClip({ clip, title: `${tr.subject} — ${tr.trait_label}` })
                          }
                          className="inline-flex items-center gap-1.5 rounded border border-[#F5A524]/35 bg-[#F5A524]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#F5A524] hover:bg-[#F5A524]/20"
                        >
                          <Film className="h-3 w-3" />
                          Proof G{clip.game_number}
                          {clip.game_clock ? ` @ ${clip.game_clock}` : ` @ ${clip.timestamp_s}s`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT (38% -> 4 cols): 0–14m Early-Game Script + Phase-1 Draft Signatures */}
        <div className="space-y-5 lg:col-span-4">
          {/* Original Geometric Tactical Quadrant Map + Objective Splits */}
          <section className="pit-surface rounded-lg p-5">
            <SectionTitle
              label="Early-Game Script (00:00 – 14:00)"
              right={
                <span className="font-mono text-[10px] text-[#5A667C]">
                  n={macro.games_analyzed}g
                </span>
              }
            />

            {/* Minimalist Original Quadrant Diagram (zero Riot artwork) */}
            <div className="mb-4 flex items-center gap-4 rounded border border-white/[0.06] bg-[#090C12] p-3">
              <svg viewBox="0 0 120 120" className="h-24 w-24 shrink-0" aria-label="Early lane quadrant distribution">
                <rect x="2" y="2" width="116" height="116" rx="4" fill="#0B1018" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                <polygon
                  points="4,4 96,4 4,96"
                  fill="#009EE3"
                  fillOpacity={Math.max(0.12, Math.min(0.55, jg.top * 1.1))}
                />
                <polygon
                  points="96,4 116,4 116,24 24,116 4,116 4,96"
                  fill="#94A3B8"
                  fillOpacity={Math.max(0.06, Math.min(0.3, jg.mid * 0.7))}
                />
                <polygon
                  points="116,24 116,116 24,116"
                  fill="#E5484D"
                  fillOpacity={Math.max(0.12, Math.min(0.55, jg.bot * 1.1))}
                />
                <line x1="18" y1="18" x2="102" y2="102" stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" strokeWidth="1" />
                <text x="11" y="22" fill="#E8EDF5" fontSize="10" fontWeight="700" fontFamily="monospace">
                  T {Math.round(jg.top * 100)}%
                </text>
                <text x="45" y="63" fill="#CBD5E1" fontSize="9" fontWeight="600" fontFamily="monospace">
                  M {Math.round(jg.mid * 100)}%
                </text>
                <text x="72" y="106" fill="#E8EDF5" fontSize="10" fontWeight="700" fontFamily="monospace">
                  B {Math.round(jg.bot * 100)}%
                </text>
              </svg>

              <div className="min-w-0 space-y-1.5 text-xs">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#8F9BB0]">
                  Early JG Presence
                </div>
                <p className="text-xs leading-snug text-[#CBD5E1]">
                  {jg.top - jg.bot >= 0.06
                    ? `Paths Top-side (${Math.round(jg.top * 100)}% vs ${Math.round(jg.bot * 100)}%).`
                    : jg.bot - jg.top >= 0.06
                    ? `Paths Bot-side (${Math.round(jg.bot * 100)}% vs ${Math.round(jg.top * 100)}%).`
                    : `Balanced early pathing (${Math.round(jg.top * 100)}% Top / ${Math.round(jg.bot * 100)}% Bot).`}
                </p>
                <div className="font-mono text-[10px] text-[#5A667C] tabular-nums">
                  Kills@14m: <strong className="text-[#E8EDF5]">{macro.avg_early_kills_14}</strong> ·
                  Avg: <strong className="text-[#E8EDF5]">{macro.avg_duration_min}m</strong>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                { label: "First Void Grubs", val: macro.first_grubs_rate, tone: "blue" as const },
                { label: "First Dragon", val: macro.first_drake_rate, tone: "amber" as const },
                { label: "First Blood", val: macro.first_blood_rate, tone: "red" as const },
                { label: "First Tower", val: macro.first_tower_rate, tone: "emerald" as const },
              ].map((m) => (
                <div key={m.label}>
                  <div className="mb-1 flex justify-between text-xs tabular-nums">
                    <span className="text-[#B5C0D0]">{m.label}</span>
                    <span className="font-mono font-semibold text-white">
                      {Math.round(m.val * 100)}%
                    </span>
                  </div>
                  <TelemetryBar value={m.val} tone={m.tone} />
                </div>
              ))}
            </div>
          </section>

          {/* Phase-1 Draft Signatures */}
          <section className="pit-surface rounded-lg p-5">
            <SectionTitle label="Phase-1 Draft Signatures" />

            <div className="space-y-4">
              <div>
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  Blue B1 Openers
                </div>
                <div className="space-y-1.5">
                  {draft.b1_priority.slice(0, 4).map((b) => (
                    <div key={b.champion} className="flex items-center justify-between gap-2">
                      <ChampionSeal name={b.champion} size="xs" />
                      <span className="font-mono text-[11px] text-[#8F9BB0] tabular-nums">
                        {b.count}× ({Math.round(b.rate * 100)}%)
                      </span>
                    </div>
                  ))}
                  {draft.b1_priority.length === 0 && (
                    <span className="text-xs text-[#5A667C]">No B1 actions recorded.</span>
                  )}
                </div>
              </div>

              <div className="border-t border-white/[0.06] pt-3.5">
                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F87171]">
                  Most Banned Against Them
                </div>
                <div className="space-y-1.5">
                  {draft.top_bans_against.slice(0, 4).map((b) => (
                    <div key={b.champion} className="flex items-center justify-between gap-2">
                      <ChampionSeal name={b.champion} size="xs" banned />
                      <span className="font-mono text-[11px] text-[#8F9BB0] tabular-nums">
                        {b.count}× ({Math.round(b.rate * 100)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {draft.fearless_shifts.length > 0 && (
                <div className="border-t border-white/[0.06] pt-3.5">
                  <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5A524]">
                    <AlertTriangle className="h-3 w-3" />
                    Fearless G3–G5 Fallbacks
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.fearless_shifts.slice(0, 6).map((f) => (
                      <span
                        key={f.champion}
                        className="rounded border border-white/10 bg-[#090C12] px-2 py-1 font-mono text-[11px] text-[#E8EDF5] tabular-nums"
                      >
                        {f.champion}{" "}
                        <span className="text-[#F5A524]">G3+:{f.game_3_5_picks}×</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* SLIDE-OVER PLAYER DEPTH & EVIDENCE DRAWER (Progressive Disclosure) */}
      <AnimatePresence>
        {selectedPlayer && (
          <motion.div
            key="player-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSelectedPlayer(null)}
          >
            <motion.aside
              key="player-drawer-sheet"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col border-l border-white/12 bg-[#0E131D] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded border border-[#009EE3]/40 bg-[#009EE3]/10 text-[#009EE3]">
                    <PositionGlyph role={selectedPlayer.role} className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-display text-base font-bold text-white">
                      {selectedPlayer.player_name}
                    </div>
                    <div className="font-mono text-[11px] text-[#8F9BB0] tabular-nums">
                      {selectedPlayer.role} · {selectedPlayer.games_played} games ·{" "}
                      {selectedPlayer.unique_champions} unique champions
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedPlayer(null)}
                  className="rounded p-1.5 text-[#8F9BB0] hover:bg-white/10 hover:text-white"
                  aria-label="Close player drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div>
                  <SectionTitle label="Full Comfort Pool (Sorted by Frequency)" />
                  <div className="divide-y divide-white/[0.06] rounded border border-white/[0.07] bg-[#090C12]">
                    {selectedPlayer.top_champions.map((c) => (
                      <div
                        key={c.champion}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <ChampionSeal
                          name={c.champion}
                          archetypes={c.archetypes}
                          size="sm"
                          subtitle={c.archetypes
                            .slice(0, 2)
                            .map((a) =>
                              a
                                .split("_")
                                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                                .join(" ")
                            )
                            .join(" · ")}
                        />
                        <div className="text-right font-mono text-xs tabular-nums">
                          <div className="font-semibold text-white">
                            {c.wins}W–{c.games - c.wins}L ({Math.round(c.win_rate * 100)}%)
                          </div>
                          {c.fearless_late_games > 0 && (
                            <div className="text-[10px] text-[#F5A524]">
                              Fearless G3+: {c.fearless_late_games}×
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Player-Specific Ontology Traits */}
                <div>
                  <SectionTitle label="Player Playstyle Traits & Film Clips" />
                  {dossier.ontology_traits.filter(
                    (t) => t.subject.toLowerCase() === selectedPlayer.player_name.toLowerCase()
                  ).length === 0 ? (
                    <p className="text-xs text-[#5A667C]">
                      No player-specific VOD traits extracted yet. Analyze a match clip in{" "}
                      <button
                        onClick={() => {
                          setSelectedPlayer(null);
                          onGoToFilmOntology();
                        }}
                        className="text-[#009EE3] underline"
                      >
                        Film &amp; Ontology
                      </button>{" "}
                      to bind timestamped behavior clips directly to {selectedPlayer.player_name}.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {dossier.ontology_traits
                        .filter(
                          (t) => t.subject.toLowerCase() === selectedPlayer.player_name.toLowerCase()
                        )
                        .map((tr) => (
                          <div
                            key={tr.edge_id}
                            className="rounded border border-white/10 bg-[#090C12] p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white">{tr.trait_label}</span>
                              <PolarityChip polarity={tr.polarity} />
                            </div>
                            <p className="mt-1 text-[#B5C0D0]">{tr.summary}</p>
                            {tr.evidence_clips.map((clip) => (
                              <button
                                key={clip.evidence_id}
                                onClick={() =>
                                  setActiveClip({
                                    clip,
                                    title: `${selectedPlayer.player_name} — ${tr.trait_label}`,
                                  })
                                }
                                className="mt-2 inline-flex items-center gap-1.5 rounded border border-[#F5A524]/40 bg-[#F5A524]/10 px-2 py-0.5 font-mono text-[10px] text-[#F5A524]"
                              >
                                <Film className="h-3 w-3" /> Watch Clip @{clip.timestamp_s}s
                              </button>
                            ))}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <VodClipModal
        clip={activeClip?.clip ?? null}
        title={activeClip?.title}
        onClose={() => setActiveClip(null)}
      />

      <PrepSheetModal
        open={prepSheetOpen}
        onClose={() => setPrepSheetOpen(false)}
        ownTeamName={ownTeamName}
        dossier={dossier}
      />
    </div>
  );
}
