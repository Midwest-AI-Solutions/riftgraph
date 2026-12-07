"use client";

import { useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Crosshair,
  Film,
  Flame,
  Network,
  Swords,
} from "lucide-react";
import { championSplashUrl, EvidenceClip, TeamDossier } from "@/lib/api";
import { ChampionBadge } from "./ChampionBadge";
import {
  hextechContainerVariants,
  hextechItemVariants,
  HextechMeterBar,
  HextechSectionHeader,
  RoleGlyph,
} from "./HextechPrimitives";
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

function PolarityTag({ polarity }: { polarity: string }) {
  const cls =
    polarity === "STRENGTH"
      ? "border-[#0AC8B9]/60 bg-[#0AC8B9]/12 text-[#7CF7EC]"
      : polarity === "WEAKNESS"
      ? "border-[#E84057]/60 bg-[#E84057]/12 text-[#FF8C9C]"
      : "border-[#C8AA6E]/60 bg-[#C8AA6E]/12 text-[#F0E6D2]";
  return (
    <span className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.16em] ${cls}`}>
      {polarity}
    </span>
  );
}

function SourceTag({ source }: { source: string }) {
  const cls =
    source === "HYBRID"
      ? "border-[#C8AA6E] bg-[#C8AA6E]/20 text-[#F0E6D2]"
      : source === "VLM"
      ? "border-[#0AC8B9] bg-[#0AC8B9]/20 text-[#7CF7EC]"
      : "border-[#463714] bg-[#06101D] text-[#A09B8C]";
  return (
    <span className={`border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest ${cls}`}>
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

  // Use team's #1 signature champion splash art as the authentic LoL War-Room hero backdrop
  const heroChamp = draft.top_picks[0]?.champion ?? "Azir";
  const heroSplash = championSplashUrl(heroChamp);
  const fearlessDrop = record.games_1_2.win_rate - record.fearless_games_3_5.win_rate;

  return (
    <motion.div
      key={`${dossier.team.team_id}-${patch}-${side}`}
      variants={hextechContainerVariants}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* HERO DOSSIER BANNER WITH CHAMPION SPLASH ART */}
      <motion.section
        variants={hextechItemVariants}
        className="hex-panel relative overflow-hidden"
      >
        {/* Background Splash Art + Obsidian Vignette */}
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-[center_22%] opacity-35 transition-opacity duration-500"
          style={{ backgroundImage: `url(${heroSplash})` }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #010A13 18%, rgba(6,16,29,0.88) 54%, rgba(1,10,19,0.72) 100%)",
          }}
        />

        <div className="relative z-10 p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="border border-[#C8AA6E]/60 bg-[#010A13]/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C8AA6E]">
                  WAR ROOM DOSSIER · GRID #{dossier.team.team_id}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#0AC8B9]">
                  SIGNATURE PICK: {heroChamp.toUpperCase()}
                </span>
              </div>
              <h2 className="font-display text-3xl font-bold uppercase tracking-[0.1em] text-[#F0E6D2] sm:text-4xl">
                {dossier.team.name}
              </h2>
              <p className="max-w-2xl text-xs text-[#A09B8C] line-clamp-1">
                {dossier.team.events}
              </p>
            </div>

            {/* Tactical Filters + Primary Hextech CTAs */}
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={patch}
                onChange={(e) => onPatchChange(e.target.value)}
                className="border border-[#785A28]/70 bg-[#010A13]/90 px-3 py-2 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              >
                <option value="ALL">ALL PATCHES</option>
                {dossier.team.available_patches.map((p) => (
                  <option key={p} value={p}>
                    PATCH {p}
                  </option>
                ))}
              </select>

              <select
                value={side}
                onChange={(e) => onSideChange(e.target.value)}
                className="border border-[#785A28]/70 bg-[#010A13]/90 px-3 py-2 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              >
                <option value="ALL">BLUE + RED</option>
                <option value="blue">BLUE SIDE</option>
                <option value="red">RED SIDE</option>
              </select>

              <button
                onClick={onOpenOntology}
                className="hex-btn-gold inline-flex items-center gap-1.5 px-3.5 py-2 font-display text-[11px] font-bold uppercase tracking-[0.14em]"
              >
                <Network className="h-3.5 w-3.5 text-[#C8AA6E]" />
                Ontology Graph
              </button>

              <button
                onClick={onLaunchFearless}
                className="hex-btn-primary hex-chamfer-sm inline-flex items-center gap-2 px-4 py-2 font-display text-[11px] font-bold uppercase tracking-[0.14em]"
              >
                <Swords className="h-3.5 w-3.5 text-[#0AC8B9]" />
                Enter Fearless Draft
              </button>
            </div>
          </div>

          {/* INTEGRATED LEDGER STRIP (Anti-Card Overuse: unified horizontal telemetry bar) */}
          <div className="mt-6 grid grid-cols-2 divide-y divide-[#785A28]/35 border-t border-[#785A28]/55 pt-4 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            {[
              { label: "Overall Win Rate", s: record.overall, tone: "text-[#F0E6D2]" },
              { label: "Blue Side", s: record.blue, tone: "text-[#0AC8B9]" },
              { label: "Red Side", s: record.red, tone: "text-[#E84057]" },
              { label: "Games 1–2", s: record.games_1_2, tone: "text-[#C8AA6E]" },
              {
                label: "Fearless G3–G5",
                s: record.fearless_games_3_5,
                tone: fearlessDrop >= 0.1 ? "text-[#E84057]" : "text-[#0AC8B9]",
                badge: fearlessDrop >= 0.1 ? `-${Math.round(fearlessDrop * 100)}PP DROP` : undefined,
              },
            ].map((item) => (
              <div key={item.label} className="px-3 py-1 first:pl-0">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#A09B8C]">
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="border border-[#E84057]/60 bg-[#E84057]/15 px-1 text-[9px] text-[#FF8C9C]">
                      {item.badge}
                    </span>
                  )}
                </div>
                <div className={`mt-1 font-display text-2xl font-bold tabular-nums ${item.tone}`}>
                  {Math.round(item.s.win_rate * 100)}%
                </div>
                <div className="font-mono text-[11px] text-[#A09B8C] tabular-nums">
                  {item.s.wins}W–{item.s.games - item.s.wins}L (n={item.s.games})
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* ASYMMETRIC WAR ROOM GRID: Ontology & Counterplay (7) | SR Radar & Draft Intel (5) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7): Counter-Strategies + Ontology Playstyle Traits */}
        <div className="space-y-6 lg:col-span-7">
          {dossier.counter_strategies.length > 0 && (
            <motion.section variants={hextechItemVariants} className="hex-panel p-5">
              <HextechSectionHeader
                eyebrow="Tactical Exploitation"
                title="How To Win — Counter-Strategies"
                right={
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#C8AA6E]">
                    {dossier.counter_strategies.length} DIRECTIVES
                  </span>
                }
              />
              <div className="divide-y divide-[#785A28]/35">
                {dossier.counter_strategies.slice(0, 4).map((cs) => (
                  <div key={cs.strategy_id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Crosshair className="h-3.5 w-3.5 text-[#0AC8B9]" />
                        <span className="font-display text-xs font-bold uppercase tracking-[0.1em] text-[#F0E6D2]">
                          {cs.title}
                        </span>
                      </div>
                      <span className="border border-[#0AC8B9]/50 bg-[#0AC8B9]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7CF7EC]">
                        {cs.expected_impact || `PRIORITY ${Math.round(cs.priority_score * 100)}`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#A09B8C]">{cs.trigger_condition}</p>
                    <p className="mt-1.5 border-l-2 border-[#C8AA6E] pl-3 text-xs font-medium text-[#F0E6D2]">
                      {cs.action_text}
                    </p>
                  </div>
                ))}
              </div>
            </motion.section>
          )}

          {/* Ontology Playstyle Traits */}
          <motion.section variants={hextechItemVariants} className="hex-panel p-5">
            <HextechSectionHeader
              eyebrow="GRID + Gemini VLM Graph"
              title="Playstyle & Draft Ontology Ledger"
              right={
                <span className="flex items-center gap-1.5 font-mono text-[10px] text-[#A09B8C]">
                  <Flame className="h-3.5 w-3.5 text-[#C8AA6E]" />
                  {dossier.ontology_traits.length} SIGNALS
                </span>
              }
            />

            {dossier.ontology_traits.length === 0 ? (
              <p className="text-xs text-[#A09B8C]">
                No compiled traits yet for this filter. Analyze a match in VOD Studio to enrich this dossier.
              </p>
            ) : (
              <div className="divide-y divide-[#785A28]/30">
                {dossier.ontology_traits.slice(0, 10).map((tr) => (
                  <div
                    key={tr.edge_id}
                    className="py-3.5 transition-colors first:pt-0 last:pb-0 hover:bg-[#0D1C33]/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#F0E6D2]">{tr.subject}</span>
                        <span className="font-mono text-[10px] text-[#785A28]">→</span>
                        <span className="font-display text-xs font-bold uppercase tracking-[0.08em] text-[#C8AA6E]">
                          {tr.trait_label}
                        </span>
                        <PolarityTag polarity={tr.polarity} />
                        <SourceTag source={tr.source_kind} />
                      </div>
                      <span className="font-mono text-[10px] text-[#A09B8C] tabular-nums">
                        n={tr.sample_count}/{tr.total_analyzed} · {Math.round(tr.confidence * 100)}%
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-[#D6CEBE]">{tr.summary}</p>
                    {tr.counterplay_hint && (
                      <p className="mt-1.5 text-xs text-[#7CF7EC]/90">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0AC8B9]">
                          COUNTERPLAY:{" "}
                        </span>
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
                            className="hex-btn-gold inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] font-semibold"
                          >
                            <Film className="h-3 w-3 text-[#C8AA6E]" />
                            VOD PROOF G{clip.game_number}
                            {clip.game_clock ? ` @ ${clip.game_clock}` : ` @ ${clip.timestamp_s}s`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        </div>

        {/* RIGHT COLUMN (5): Summoner's Rift Hextech Radar + Draft Signatures */}
        <div className="space-y-6 lg:col-span-5">
          {/* Summoner's Rift Radar Minimap */}
          <motion.section variants={hextechItemVariants} className="hex-panel p-5">
            <HextechSectionHeader
              eyebrow="00:00 – 14:00 Telemetry"
              title="Summoner's Rift Early Pathing Radar"
              right={
                <span className="font-mono text-[10px] text-[#A09B8C]">
                  n={macro.games_analyzed} GAMES
                </span>
              }
            />

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="flex flex-col items-center justify-center border border-[#785A28]/50 bg-[#010A13] p-3">
                <svg viewBox="0 0 200 200" className="h-44 w-44">
                  <defs>
                    <radialGradient id="sr-vignette" cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor="#091C30" />
                      <stop offset="100%" stopColor="#010A13" />
                    </radialGradient>
                  </defs>
                  {/* SR Outer Brass Frame */}
                  <rect
                    x="4"
                    y="4"
                    width="192"
                    height="192"
                    fill="url(#sr-vignette)"
                    stroke="#785A28"
                    strokeWidth="1.5"
                  />
                  {/* Top-Side Quadrant Heat */}
                  <polygon
                    points="8,8 164,8 8,164"
                    fill="#0AC8B9"
                    fillOpacity={Math.max(0.12, Math.min(0.58, jg.top * 1.15))}
                  />
                  {/* Mid Diagonal Zone */}
                  <polygon
                    points="164,8 192,8 192,36 36,192 8,192 8,164"
                    fill="#C8AA6E"
                    fillOpacity={Math.max(0.08, Math.min(0.42, jg.mid * 0.85))}
                  />
                  {/* Bot-Side Quadrant Heat */}
                  <polygon
                    points="192,36 192,192 36,192"
                    fill="#E84057"
                    fillOpacity={Math.max(0.12, Math.min(0.58, jg.bot * 1.15))}
                  />
                  {/* Lanes + River Geometry */}
                  <path
                    d="M 18,182 L 18,18 L 182,18 M 18,182 L 182,182 L 182,18 M 18,182 L 182,18"
                    stroke="#C8AA6E"
                    strokeOpacity="0.28"
                    strokeWidth="1.2"
                    fill="none"
                  />
                  <line
                    x1="34"
                    y1="34"
                    x2="166"
                    y2="166"
                    stroke="#0AC8B9"
                    strokeOpacity="0.55"
                    strokeDasharray="3 4"
                    strokeWidth="1.5"
                  />
                  {/* Rotating Hextech Rune Compass */}
                  <g className="animate-radar-slow">
                    <circle
                      cx="100"
                      cy="100"
                      r="52"
                      fill="none"
                      stroke="#C8AA6E"
                      strokeOpacity="0.24"
                      strokeDasharray="6 6"
                      strokeWidth="1"
                    />
                    <line
                      x1="100"
                      y1="100"
                      x2="100"
                      y2="48"
                      stroke="#0AC8B9"
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                    />
                  </g>
                  {/* Pit Markers (Baron / Dragon) */}
                  <polygon points="62,56 67,62 62,68 57,62" fill="#C8AA6E" />
                  <polygon points="138,132 143,138 138,144 133,138" fill="#E84057" />

                  {/* Telemetry Labels */}
                  <text x="20" y="34" fill="#F0E6D2" fontSize="11" fontWeight="700" fontFamily="monospace">
                    TOP {Math.round(jg.top * 100)}%
                  </text>
                  <text x="72" y="104" fill="#C8AA6E" fontSize="10" fontWeight="700" fontFamily="monospace">
                    MID {Math.round(jg.mid * 100)}%
                  </text>
                  <text x="112" y="176" fill="#F0E6D2" fontSize="11" fontWeight="700" fontFamily="monospace">
                    BOT {Math.round(jg.bot * 100)}%
                  </text>
                </svg>
                <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[#A09B8C]">
                  JG QUADRANT SHARE (n={jg.samples})
                </div>
              </div>

              {/* Objective Priority Gauges */}
              <div className="flex flex-col justify-between space-y-3">
                {[
                  { label: "First Void Grubs", val: macro.first_grubs_rate, tone: "teal" as const },
                  { label: "First Dragon", val: macro.first_drake_rate, tone: "gold" as const },
                  { label: "First Blood", val: macro.first_blood_rate, tone: "crimson" as const },
                  { label: "First Tower", val: macro.first_tower_rate, tone: "teal" as const },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="mb-1 flex justify-between text-xs tabular-nums">
                      <span className="font-medium text-[#D6CEBE]">{m.label}</span>
                      <span className="font-mono font-bold text-[#F0E6D2]">
                        {Math.round(m.val * 100)}%
                      </span>
                    </div>
                    <HextechMeterBar value={m.val} tone={m.tone} />
                  </div>
                ))}

                <div className="grid grid-cols-2 gap-2 border-t border-[#785A28]/40 pt-2.5 font-mono text-[11px] text-[#A09B8C] tabular-nums">
                  <div>
                    KILLS@14M:{" "}
                    <strong className="text-[#F0E6D2]">{macro.avg_early_kills_14}</strong>
                  </div>
                  <div>
                    AVG TIME: <strong className="text-[#F0E6D2]">{macro.avg_duration_min}M</strong>
                  </div>
                </div>
              </div>
            </div>
          </motion.section>

          {/* Draft Signatures & Fearless G3-5 Fallbacks */}
          <motion.section variants={hextechItemVariants} className="hex-panel p-5">
            <HextechSectionHeader
              eyebrow="Champion Select Intelligence"
              title="Draft Signatures & Fearless Shifts"
            />

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#0AC8B9]">
                  Blue B1 Openers
                </div>
                <div className="space-y-2.5">
                  {draft.b1_priority.slice(0, 5).map((b) => (
                    <div key={b.champion} className="flex items-center justify-between gap-2">
                      <ChampionBadge name={b.champion} size="sm" />
                      <span className="font-mono text-[11px] text-[#C8AA6E] tabular-nums">
                        {b.count}× ({Math.round(b.rate * 100)}%)
                      </span>
                    </div>
                  ))}
                  {draft.b1_priority.length === 0 && (
                    <div className="text-xs text-[#A09B8C]">No B1 actions recorded.</div>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#E84057]">
                  Most Banned Against
                </div>
                <div className="space-y-2.5">
                  {draft.top_bans_against.slice(0, 5).map((b) => (
                    <div key={b.champion} className="flex items-center justify-between gap-2">
                      <ChampionBadge name={b.champion} size="sm" banned />
                      <span className="font-mono text-[11px] text-[#FF8C9C] tabular-nums">
                        {b.count}× ({Math.round(b.rate * 100)}%)
                      </span>
                    </div>
                  ))}
                  {draft.top_bans_against.length === 0 && (
                    <div className="text-xs text-[#A09B8C]">No ban actions recorded.</div>
                  )}
                </div>
              </div>
            </div>

            {draft.fearless_shifts.length > 0 && (
              <div className="mt-5 border-t border-[#785A28]/45 pt-4">
                <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8AA6E]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Fearless Game 3–5 Fallbacks
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {draft.fearless_shifts.slice(0, 6).map((f) => (
                    <div
                      key={f.champion}
                      className="border border-[#785A28]/45 bg-[#010A13]/80 px-2.5 py-2"
                    >
                      <ChampionBadge
                        name={f.champion}
                        size="sm"
                        subtitle={`G3+:${f.game_3_5_picks}× · ${Math.round(f.win_rate * 100)}%`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.section>
        </div>
      </div>

      {/* ACTIVE ROSTER CHAMPION POOLS (5 League Role Columns) */}
      <motion.section variants={hextechItemVariants} className="hex-panel p-5">
        <HextechSectionHeader
          eyebrow="Roster Mastery & Depth"
          title="Active 5-Man Fearless Champion Pools"
          right={
            <span className="font-mono text-[10px] text-[#A09B8C]">
              SORTED BY PRO COMFORT (2025–2026)
            </span>
          }
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {dossier.roster_pools.map((p) => (
            <div
              key={p.player_id}
              className="border border-[#785A28]/45 bg-[#040D19]/90 p-3.5 transition-colors hover:border-[#C8AA6E]/80"
            >
              <div className="flex items-center justify-between border-b border-[#785A28]/35 pb-2">
                <div className="flex items-center gap-1.5 text-[#C8AA6E]">
                  <RoleGlyph role={p.role} className="h-4 w-4" />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
                    {p.role}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#A09B8C] tabular-nums">
                  {p.unique_champions} CHAMPS
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between">
                <span className="font-display text-sm font-bold tracking-wider text-[#F0E6D2]">
                  {p.player_name}
                </span>
                <span className="font-mono text-[10px] text-[#A09B8C] tabular-nums">
                  {p.games_played}g
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {p.top_champions.slice(0, 5).map((c) => (
                  <div key={c.champion} className="flex items-center justify-between gap-1.5">
                    <ChampionBadge
                      name={c.champion}
                      size="sm"
                      subtitle={`${c.wins}W-${c.games - c.wins}L (${Math.round(c.win_rate * 100)}%)`}
                    />
                    {c.fearless_late_games > 0 && (
                      <span className="shrink-0 border border-[#C8AA6E]/50 bg-[#C8AA6E]/12 px-1 py-0.5 font-mono text-[9px] font-semibold text-[#C8AA6E]">
                        G3+:{c.fearless_late_games}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      <VodClipModal
        clip={activeClip?.clip ?? null}
        title={activeClip?.title}
        onClose={() => setActiveClip(null)}
      />
    </motion.div>
  );
}
