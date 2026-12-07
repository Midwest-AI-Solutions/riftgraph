"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Crosshair,
  Film,
  Flame,
  ShieldAlert,
  Sparkles,
  Swords,
  TrendingUp,
} from "lucide-react";
import { EvidenceClip, TeamDossier } from "@/lib/api";
import { ChampionBadge } from "./ChampionBadge";
import { VodClipModal } from "./VodClipModal";

interface ScoutingDossierProps {
  dossier: TeamDossier;
  patch: string;
  side: string;
  onPatchChange: (p: string) => void;
  onSideChange: (s: string) => void;
  onLaunchFearless: () => void;
  onOpenOntology: () => void;
}

function PctBar({ value, color = "bg-[#00AEEF]" }: { value: number; color?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
      <div
        className={`h-full rounded-full ${color}`}
        style={{ width: `${Math.max(2, Math.min(100, Math.round(value * 100)))}%` }}
      />
    </div>
  );
}

function PolarityPill({ polarity }: { polarity: string }) {
  const cls =
    polarity === "STRENGTH"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
      : polarity === "WEAKNESS"
      ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
      : "border-sky-500/40 bg-sky-500/10 text-sky-300";
  return (
    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${cls}`}>
      {polarity}
    </span>
  );
}

function SourcePill({ source }: { source: string }) {
  const cls =
    source === "HYBRID"
      ? "border-violet-400/50 bg-violet-500/15 text-violet-200"
      : source === "VLM"
      ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
      : "border-slate-600 bg-slate-800/80 text-slate-300";
  return (
    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-mono font-medium ${cls}`}>
      {source}
    </span>
  );
}

export function ScoutingDossier({
  dossier,
  patch,
  side,
  onPatchChange,
  onSideChange,
  onLaunchFearless,
  onOpenOntology,
}: ScoutingDossierProps) {
  const [activeClip, setActiveClip] = useState<{ clip: EvidenceClip; title: string } | null>(null);
  const { record, macro, draft } = dossier;
  const jg = macro.jg_quadrant_bias;

  return (
    <div className="space-y-6">
      {/* Header Strip + Filters */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0E1525] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-white">{dossier.team.name}</h2>
            <span className="rounded-md border border-[#00AEEF]/30 bg-[#00AEEF]/10 px-2 py-0.5 font-mono text-xs text-[#00AEEF]">
              GRID ID {dossier.team.team_id}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400 line-clamp-1">{dossier.team.events}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={patch}
            onChange={(e) => onPatchChange(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0A101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#00AEEF] focus:outline-none"
          >
            <option value="ALL">All Patches</option>
            {dossier.team.available_patches.map((p) => (
              <option key={p} value={p}>
                Patch {p}
              </option>
            ))}
          </select>

          <select
            value={side}
            onChange={(e) => onSideChange(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0A101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#00AEEF] focus:outline-none"
          >
            <option value="ALL">Blue + Red Sides</option>
            <option value="blue">Blue Side Only</option>
            <option value="red">Red Side Only</option>
          </select>

          <button
            onClick={onOpenOntology}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141F36] px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-[#00AEEF]/60"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#00AEEF]" />
            Explore Ontology Graph
          </button>

          <button
            onClick={onLaunchFearless}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00AEEF] px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-[#33C1F5]"
          >
            <Swords className="h-3.5 w-3.5" />
            Open Fearless Draft vs. {dossier.team.name}
          </button>
        </div>
      </div>

      {/* KPI Row: Overall, Side Splits, Fearless Game 1-2 vs 3-5 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: "Overall Record", s: record.overall, accent: "text-white" },
          { label: "Blue Side", s: record.blue, accent: "text-sky-400" },
          { label: "Red Side", s: record.red, accent: "text-rose-400" },
          { label: "Games 1–2", s: record.games_1_2, accent: "text-emerald-300" },
          {
            label: "Fearless Games 3–5",
            s: record.fearless_games_3_5,
            accent:
              record.games_1_2.win_rate - record.fearless_games_3_5.win_rate >= 0.1
                ? "text-amber-400"
                : "text-violet-300",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-800/90 bg-[#0E1525] p-4"
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {item.label}
            </div>
            <div className={`mt-1.5 text-2xl font-bold tabular-nums ${item.accent}`}>
              {Math.round(item.s.win_rate * 100)}%
            </div>
            <div className="mt-1 text-xs text-slate-400 tabular-nums">
              {item.s.wins}W – {item.s.games - item.s.wins}L (n={item.s.games})
            </div>
          </div>
        ))}
      </div>

      {/* Main 12-Col Grid: Ontology Traits + Counter Strategies (7) | Macro & Jungle Map (5) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Playstyle Ontology Traits & Actionable Counter-Strategies */}
        <div className="space-y-5 lg:col-span-7">
          {/* How to Win Counter-Strategies */}
          {dossier.counter_strategies.length > 0 && (
            <div className="rounded-xl border border-[#00AEEF]/30 bg-gradient-to-br from-[#0E192E] to-[#0E1525] p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Crosshair className="h-4 w-4 text-[#00AEEF]" />
                  Data-Backed &ldquo;How to Win&rdquo; Counter-Strategies
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {dossier.counter_strategies.length} playbook items
                </span>
              </div>
              <div className="space-y-3">
                {dossier.counter_strategies.slice(0, 4).map((cs) => (
                  <div
                    key={cs.strategy_id}
                    className="rounded-lg border border-slate-800/90 bg-[#080D18]/80 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#6CD4FF]">{cs.title}</span>
                      <span className="rounded bg-[#00AEEF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#00AEEF]">
                        {cs.expected_impact || `Priority ${Math.round(cs.priority_score * 100)}`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{cs.trigger_condition}</p>
                    <p className="mt-1.5 text-xs font-medium text-slate-100">{cs.action_text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ontology Playstyle Traits with Clickable VOD Clips */}
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Flame className="h-4 w-4 text-amber-400" />
                Playstyle &amp; Draft Ontology Traits
              </div>
              <span className="text-[11px] text-slate-400">
                GRID telemetry + Gemini VLM evidence
              </span>
            </div>

            {dossier.ontology_traits.length === 0 ? (
              <p className="text-xs text-slate-400">
                No compiled traits yet for this filter. Run GRID ingest or analyze a VOD clip in VOD Studio.
              </p>
            ) : (
              <div className="space-y-3">
                {dossier.ontology_traits.slice(0, 10).map((tr) => (
                  <div
                    key={tr.edge_id}
                    className="rounded-lg border border-slate-800/90 bg-[#090E1A] p-3.5 transition hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-white">{tr.subject}</span>
                        <span className="text-xs text-slate-500">→</span>
                        <span className="text-xs font-semibold text-[#00AEEF]">
                          {tr.trait_label}
                        </span>
                        <PolarityPill polarity={tr.polarity} />
                        <SourcePill source={tr.source_kind} />
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        n={tr.sample_count}/{tr.total_analyzed} · {Math.round(tr.confidence * 100)}% conf
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-300">{tr.summary}</p>
                    {tr.counterplay_hint && (
                      <p className="mt-1.5 text-xs text-emerald-300/90">
                        <span className="font-semibold text-emerald-400">Counterplay: </span>
                        {tr.counterplay_hint}
                      </p>
                    )}

                    {tr.evidence_clips.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {tr.evidence_clips.map((clip) => (
                          <button
                            key={clip.evidence_id}
                            onClick={() =>
                              setActiveClip({
                                clip,
                                title: `${tr.subject} — ${tr.trait_label}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
                          >
                            <Film className="h-3.5 w-3.5" />
                            Watch Proof Clip (G{clip.game_number}
                            {clip.game_clock ? ` @ ${clip.game_clock}` : ` @ ${clip.timestamp_s}s`})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Early Macro & Jungle Quadrant Minimap + Draft Priorities */}
        <div className="space-y-5 lg:col-span-5">
          {/* Summoner's Rift Early Jungle Pathing & Objective Control */}
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <TrendingUp className="h-4 w-4 text-[#00AEEF]" />
                Early Macro &amp; Jungle Pathing (0–14m)
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                n={macro.games_analyzed} games
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Tactical SR Quadrant SVG Heatmap */}
              <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-[#080D18] p-3">
                <svg viewBox="0 0 200 200" className="h-40 w-40">
                  {/* Map Frame */}
                  <rect
                    x="6"
                    y="6"
                    width="188"
                    height="188"
                    rx="12"
                    fill="#0A1220"
                    stroke="#1E293B"
                    strokeWidth="2"
                  />
                  {/* Top-Side Jungle Zone */}
                  <polygon
                    points="12,12 160,12 12,160"
                    fill="#00AEEF"
                    fillOpacity={Math.max(0.12, Math.min(0.65, jg.top * 1.15))}
                  />
                  {/* Mid Diagonal River/Lane */}
                  <polygon
                    points="160,12 188,12 188,40 40,188 12,188 12,160"
                    fill="#8B5CF6"
                    fillOpacity={Math.max(0.12, Math.min(0.55, jg.mid * 0.95))}
                  />
                  {/* Bot-Side Jungle Zone */}
                  <polygon
                    points="188,40 188,188 40,188"
                    fill="#F59E0B"
                    fillOpacity={Math.max(0.12, Math.min(0.65, jg.bot * 1.15))}
                  />
                  {/* River line */}
                  <line
                    x1="36"
                    y1="36"
                    x2="164"
                    y2="164"
                    stroke="#38BDF8"
                    strokeOpacity="0.35"
                    strokeDasharray="4 4"
                    strokeWidth="2"
                  />
                  {/* Quadrant labels */}
                  <text x="26" y="42" fill="#E0F2FE" fontSize="11" fontWeight="700">
                    TOP {Math.round(jg.top * 100)}%
                  </text>
                  <text x="74" y="104" fill="#DDD6FE" fontSize="10" fontWeight="700">
                    MID {Math.round(jg.mid * 100)}%
                  </text>
                  <text x="112" y="172" fill="#FEF3C7" fontSize="11" fontWeight="700">
                    BOT {Math.round(jg.bot * 100)}%
                  </text>
                </svg>
                <div className="mt-1.5 text-[10px] text-slate-400">
                  Early JG Quadrant Share (n={jg.samples})
                </div>
              </div>

              {/* Objective Priority Bars */}
              <div className="flex flex-col justify-between space-y-2.5 text-xs">
                {[
                  { label: "First Void Grubs", val: macro.first_grubs_rate, color: "bg-violet-400" },
                  { label: "First Dragon", val: macro.first_drake_rate, color: "bg-amber-400" },
                  { label: "First Blood", val: macro.first_blood_rate, color: "bg-rose-400" },
                  { label: "First Tower", val: macro.first_tower_rate, color: "bg-[#00AEEF]" },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="mb-1 flex justify-between tabular-nums">
                      <span className="text-slate-300">{m.label}</span>
                      <span className="font-mono font-semibold text-white">
                        {Math.round(m.val * 100)}%
                      </span>
                    </div>
                    <PctBar value={m.val} color={m.color} />
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-400 tabular-nums">
                  <div className="rounded bg-[#080D18] px-2 py-1">
                    Kills@14m: <strong className="text-slate-100">{macro.avg_early_kills_14}</strong>
                  </div>
                  <div className="rounded bg-[#080D18] px-2 py-1">
                    Avg Dur: <strong className="text-slate-100">{macro.avg_duration_min}m</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* B1 Priority & Bans */}
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              Draft Priorities &amp; Ban Signatures
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Blue B1 Openers
                </div>
                <div className="space-y-2">
                  {draft.b1_priority.slice(0, 5).map((b) => (
                    <div key={b.champion} className="flex items-center justify-between gap-2">
                      <ChampionBadge name={b.champion} size="sm" />
                      <span className="font-mono text-xs text-slate-300 tabular-nums">
                        {b.count}× ({Math.round(b.rate * 100)}%)
                      </span>
                    </div>
                  ))}
                  {draft.b1_priority.length === 0 && (
                    <div className="text-xs text-slate-500">No B1 draft actions recorded.</div>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                  Most Banned Against Them
                </div>
                <div className="space-y-2">
                  {draft.top_bans_against.slice(0, 5).map((b) => (
                    <div key={b.champion} className="flex items-center justify-between gap-2">
                      <ChampionBadge name={b.champion} size="sm" banned />
                      <span className="font-mono text-xs text-slate-300 tabular-nums">
                        {b.count}× ({Math.round(b.rate * 100)}%)
                      </span>
                    </div>
                  ))}
                  {draft.top_bans_against.length === 0 && (
                    <div className="text-xs text-slate-500">No ban actions recorded.</div>
                  )}
                </div>
              </div>
            </div>

            {/* Fearless Game 3-5 Picks */}
            {draft.fearless_shifts.length > 0 && (
              <div className="mt-4 border-t border-slate-800 pt-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Fearless Game 3–5 Fallbacks
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {draft.fearless_shifts.slice(0, 6).map((f) => (
                    <div
                      key={f.champion}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#080D18] px-2.5 py-1.5"
                    >
                      <ChampionBadge
                        name={f.champion}
                        size="sm"
                        subtitle={`G3+: ${f.game_3_5_picks}× · ${Math.round(f.win_rate * 100)}% WR`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Roster Champion Pools (5 Role Columns) */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Active Roster Champion Pools &amp; Fearless Depth</h3>
          <span className="text-xs text-slate-400">Sorted by comfort frequency (GRID 2025–2026)</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {dossier.roster_pools.map((p) => (
            <div
              key={p.player_id}
              className="rounded-lg border border-slate-800/90 bg-[#090E1A] p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="rounded bg-[#00AEEF]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#00AEEF]">
                  {p.role}
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {p.unique_champions} champs
                </span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-white">{p.player_name}</div>
              <div className="text-[11px] text-slate-400 tabular-nums">{p.games_played} games</div>

              <div className="mt-3 space-y-2">
                {p.top_champions.slice(0, 5).map((c) => (
                  <div key={c.champion} className="flex items-center justify-between gap-2">
                    <ChampionBadge
                      name={c.champion}
                      size="sm"
                      subtitle={`${c.wins}W-${c.games - c.wins}L (${Math.round(c.win_rate * 100)}%)`}
                    />
                    {c.fearless_late_games > 0 && (
                      <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                        G3+:{c.fearless_late_games}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <VodClipModal
        clip={activeClip?.clip ?? null}
        title={activeClip?.title}
        onClose={() => setActiveClip(null)}
      />
    </div>
  );
}
