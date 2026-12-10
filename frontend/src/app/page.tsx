"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  ChevronDown,
  ClipboardList,
  Film,
  ShieldAlert,
  Swords,
} from "lucide-react";
import {
  api,
  ChampionSummary,
  HealthResponse,
  isStaticDemoMode,
  OntologyGraphPayload,
  SelfScoutPayload,
  TeamDossier,
  TeamSummary,
} from "@/lib/api";
import { FearlessDraftStage } from "@/components/FearlessDraftStage";
import { FilmOntologyStage } from "@/components/FilmOntologyStage";
import { OpponentPickerModal } from "@/components/OpponentPickerModal";
import { PrepBriefStage } from "@/components/PrepBriefStage";
import { RiftGraphMark } from "@/components/TacticalPrimitives";

type StageId = "prep" | "draft" | "film";

export default function RiftGraphWorkspace() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [champions, setChampions] = useState<ChampionSummary[]>([]);

  // Core Matchup Context: Cloud9 Kia vs Selected Opponent
  const [opponentId, setOpponentId] = useState<string>("340");
  const [c9OnBlue, setC9OnBlue] = useState<boolean>(true);
  const [selfScoutMode, setSelfScoutMode] = useState<boolean>(false);
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);

  const [stage, setStage] = useState<StageId>("prep");
  const [patch, setPatch] = useState("ALL");
  const [side, setSide] = useState("ALL");
  const [ontCategory, setOntCategory] = useState("ALL");
  const [ontPolarity, setOntPolarity] = useState("ALL");

  const [dossier, setDossier] = useState<TeamDossier | null>(null);
  const [graph, setGraph] = useState<OntologyGraphPayload | null>(null);
  const [selfScout, setSelfScout] = useState<SelfScoutPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const c9Id = health?.cloud9_team_id ?? "47351";
  const activeTargetTeamId = selfScoutMode ? c9Id : opponentId;

  // Global Cmd+K / Ctrl+K shortcut for instant opponent switching
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPickerOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    Promise.all([api.health(), api.teams(), api.champions()])
      .then(([h, t, c]) => {
        setHealth(h);
        setTeams(t.teams);
        setChampions(c.champions);
        const rival =
          t.teams.find((x) => x.team_id !== h.cloud9_team_id && x.region === "LCS") ??
          t.teams.find((x) => x.team_id !== h.cloud9_team_id) ??
          t.teams[0];
        if (rival) setOpponentId(rival.team_id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const refreshTargetData = useCallback(async () => {
    if (!activeTargetTeamId) return;
    try {
      const [d, g] = await Promise.all([
        api.dossier(activeTargetTeamId, patch, side),
        api.ontologyGraph(activeTargetTeamId, ontCategory, ontPolarity),
      ]);
      setDossier(d);
      setGraph(g);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [activeTargetTeamId, patch, side, ontCategory, ontPolarity]);

  useEffect(() => {
    refreshTargetData();
  }, [refreshTargetData]);

  useEffect(() => {
    if (!teams.some((t) => t.team_id === c9Id)) return;
    api
      .selfScout(c9Id)
      .then(setSelfScout)
      .catch(() => {});
  }, [teams, c9Id]);

  const opponentTeam = teams.find((t) => t.team_id === opponentId);
  const c9Team = teams.find((t) => t.team_id === c9Id);

  const stages: { id: StageId; step: string; label: string; icon: React.ReactNode }[] = [
    { id: "prep", step: "01", label: "Prep Brief", icon: <ClipboardList className="h-3.5 w-3.5" /> },
    { id: "draft", step: "02", label: "Fearless Draft", icon: <Swords className="h-3.5 w-3.5" /> },
    { id: "film", step: "03", label: "Film & Ontology", icon: <Film className="h-3.5 w-3.5" /> },
  ];

  const switchStage = (next: StageId) => {
    setStage(next);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-[100dvh] flex-col">
        <div className="telemetry-backdrop pointer-events-none fixed inset-0 z-0" />

        {/* SLIM MATCHUP COMMAND BAR (Replaces permanent sidebar + 5 fragmented tabs) */}
        <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090C12]/95 backdrop-blur-md print:hidden">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            {/* Left: Brand + Matchup Context Switcher */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <RiftGraphMark className="h-7 w-7 shrink-0" />
                <span className="font-display text-sm font-bold tracking-tight text-white">
                  RiftGraph
                </span>
              </div>

              <span className="h-4 w-[1px] bg-white/12" />

              {/* Matchup Context Pill */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="hidden font-semibold text-[#38BDF8] sm:inline">
                  {c9Team?.name ?? "Cloud9 Kia"}
                </span>
                <span className="hidden font-mono text-[10px] text-[#5A667C] sm:inline">VS</span>
                <button
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-2 rounded border border-white/14 bg-[#111723] px-2.5 py-1 font-medium text-white transition hover:border-[#009EE3]/70 hover:bg-[#151F30]"
                >
                  <span className="max-w-[140px] truncate">
                    {opponentTeam?.name ?? "Select Opponent"}
                  </span>
                  {opponentTeam && (
                    <span className="rounded bg-white/[0.07] px-1 font-mono text-[9px] text-[#8F9BB0]">
                      {opponentTeam.region}
                    </span>
                  )}
                  <ChevronDown className="h-3.5 w-3.5 text-[#8F9BB0]" />
                  <kbd className="hidden rounded border border-white/10 bg-[#090C12] px-1 font-mono text-[9px] text-[#5A667C] md:inline">
                    ⌘K
                  </kbd>
                </button>
              </div>
            </div>

            {/* Center: 3 Sequential Coaching Stages */}
            <nav className="flex items-center gap-1">
              {stages.map((st) => {
                const active = stage === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => switchStage(st.id)}
                    className={`relative inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                      active ? "text-white" : "text-[#8F9BB0] hover:text-white"
                    }`}
                  >
                    <span className="font-mono text-[10px] text-[#5A667C]">{st.step}</span>
                    {st.icon}
                    <span>{st.label}</span>
                    {active && (
                      <motion.span
                        layoutId="stage-underline"
                        transition={{ type: "spring", duration: 0.28, bounce: 0.12 }}
                        className="absolute inset-x-2 -bottom-[11px] h-[2px] bg-[#009EE3]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right: Context Filters + Self-Scout Toggle */}
            <div className="flex items-center gap-2">
              {stage === "prep" && dossier && (
                <>
                  <select
                    value={patch}
                    onChange={(e) => setPatch(e.target.value)}
                    className="hidden h-7 shrink-0 whitespace-nowrap rounded border border-white/10 bg-[#111723] px-2 font-mono text-[11px] leading-none text-[#CBD5E1] focus:border-[#009EE3] focus:outline-none md:inline-block"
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
                    onChange={(e) => setSide(e.target.value)}
                    className="hidden h-7 shrink-0 whitespace-nowrap rounded border border-white/10 bg-[#111723] px-2 font-mono text-[11px] leading-none text-[#CBD5E1] focus:border-[#009EE3] focus:outline-none lg:inline-block"
                  >
                    <option value="ALL">All Sides</option>
                    <option value="blue">Blue</option>
                    <option value="red">Red</option>
                  </select>
                </>
              )}

              <button
                onClick={() => {
                  setSelfScoutMode((v) => !v);
                  setPatch("ALL");
                  setSide("ALL");
                }}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition ${
                  selfScoutMode
                    ? "border-[#F5A524]/60 bg-[#F5A524]/15 text-[#F5A524]"
                    : "border-white/10 bg-white/[0.04] text-[#8F9BB0] hover:text-white"
                }`}
                title="Toggle between Opponent Scouting and Cloud9 Kia Self-Scouting"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Self-Scout C9</span>
              </button>

              {isStaticDemoMode() && (
                <span
                  title="Running in license-safe aggregate-only static demo mode"
                  className="hidden rounded border border-[#22C55E]/35 bg-[#22C55E]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4ADE80] lg:inline"
                >
                  STATIC DEMO
                </span>
              )}

              <span className="hidden font-mono text-[10px] text-[#5A667C] tabular-nums 2xl:inline">
                {health?.db_stats.games ?? 0}g · {health?.db_stats.ontology_edges ?? 0} edges
              </span>
            </div>
          </div>
        </header>

        {/* FULL-WIDTH FOCUSED STAGE CANVAS (zero wasted sidebar width; no z-index so z-40/z-50 drawers overlay header) */}
        <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
          {error && (
            <div className="mb-4 rounded border border-[#E5484D]/50 bg-[#E5484D]/10 px-4 py-3 text-xs text-[#F87171]">
              Backend connection error: {error}. Verify FastAPI is running on{" "}
              <code className="font-mono">http://127.0.0.1:8000</code>.
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={`${stage}-${selfScoutMode ? "self" : "opp"}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {stage === "prep" && dossier && (
                <PrepBriefStage
                  ownTeamName={c9Team?.name ?? "Cloud9 Kia"}
                  dossier={dossier}
                  selfScoutMode={selfScoutMode}
                  selfScoutData={selfScout}
                  onGoToDraft={() => switchStage("draft")}
                  onGoToFilmOntology={() => switchStage("film")}
                />
              )}

              {stage === "draft" && teams.length >= 2 && (
                <FearlessDraftStage
                  ownTeamName={c9Team?.name ?? "Cloud9 Kia"}
                  opponentDossier={dossier}
                  teams={teams}
                  champions={champions}
                  blueTeamId={c9OnBlue ? c9Id : opponentId}
                  redTeamId={c9OnBlue ? opponentId : c9Id}
                  onSwapSides={() => setC9OnBlue((b) => !b)}
                />
              )}

              {stage === "film" && dossier && graph && (
                <FilmOntologyStage
                  dossier={dossier}
                  graph={graph}
                  category={ontCategory}
                  polarity={ontPolarity}
                  onCategoryChange={setOntCategory}
                  onPolarityChange={setOntPolarity}
                  geminiConfigured={health?.gemini_configured ?? false}
                  geminiModel={health?.gemini_clip_model ?? "gemini-2.5-flash"}
                  onOntologyUpdated={refreshTargetData}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Fast Cmd+K Opponent Switcher Modal */}
        <OpponentPickerModal
          open={pickerOpen}
          teams={teams}
          selectedTeamId={opponentId}
          cloud9TeamId={c9Id}
          onSelect={(tid) => {
            if (tid === c9Id) {
              setSelfScoutMode(true);
            } else {
              setSelfScoutMode(false);
              setOpponentId(tid);
            }
            setPatch("ALL");
            setSide("ALL");
          }}
          onClose={() => setPickerOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
