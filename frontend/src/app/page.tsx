"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  Activity,
  Database,
  Film,
  Network,
  Search,
  ShieldAlert,
  Swords,
  Target,
} from "lucide-react";
import {
  api,
  ChampionSummary,
  HealthResponse,
  OntologyGraphPayload,
  SelfScoutPayload,
  TeamDossier,
  TeamSummary,
} from "@/lib/api";
import { FearlessDraftRoom } from "@/components/FearlessDraftRoom";
import { HextechCrest } from "@/components/HextechPrimitives";
import { OntologyGraph } from "@/components/OntologyGraph";
import { ScoutingDossier } from "@/components/ScoutingDossier";
import { SelfScoutingView } from "@/components/SelfScoutingView";
import { VodStudio } from "@/components/VodStudio";

type TabId = "scouting" | "ontology" | "fearless" | "vod" | "self";

export default function RiftGraphPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [champions, setChampions] = useState<ChampionSummary[]>([]);
  const [region, setRegion] = useState("ALL");
  const [teamSearch, setTeamSearch] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState<string>("47351");
  const [activeTab, setActiveTab] = useState<TabId>("scouting");

  const [patch, setPatch] = useState("ALL");
  const [side, setSide] = useState("ALL");
  const [ontCategory, setOntCategory] = useState("ALL");
  const [ontPolarity, setOntPolarity] = useState("ALL");

  const [dossier, setDossier] = useState<TeamDossier | null>(null);
  const [graph, setGraph] = useState<OntologyGraphPayload | null>(null);
  const [selfScout, setSelfScout] = useState<SelfScoutPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const c9Id = health?.cloud9_team_id ?? "47351";

  useEffect(() => {
    Promise.all([api.health(), api.teams(), api.champions()])
      .then(([h, t, c]) => {
        setHealth(h);
        setTeams(t.teams);
        setChampions(c.champions);
        if (t.teams.length > 0) {
          const rival =
            t.teams.find((x) => x.team_id !== h.cloud9_team_id && x.region === "LCS") ?? t.teams[0];
          setSelectedTeamId(rival.team_id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const refreshSelectedTeam = useCallback(async () => {
    if (!selectedTeamId) return;
    try {
      const [d, g] = await Promise.all([
        api.dossier(selectedTeamId, patch, side),
        api.ontologyGraph(selectedTeamId, ontCategory, ontPolarity),
      ]);
      setDossier(d);
      setGraph(g);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [selectedTeamId, patch, side, ontCategory, ontPolarity]);

  useEffect(() => {
    refreshSelectedTeam();
  }, [refreshSelectedTeam]);

  useEffect(() => {
    if (!teams.some((t) => t.team_id === c9Id)) return;
    api
      .selfScout(c9Id)
      .then(setSelfScout)
      .catch(() => {});
  }, [teams, c9Id]);

  const filteredTeams = teams.filter((t) => {
    if (region !== "ALL" && t.region !== region) return false;
    if (teamSearch && !t.name.toLowerCase().includes(teamSearch.toLowerCase())) return false;
    return true;
  });

  const navTabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "scouting", label: "Scouting", icon: <Target className="h-3.5 w-3.5" /> },
    { id: "ontology", label: "Ontology", icon: <Network className="h-3.5 w-3.5" /> },
    { id: "fearless", label: "Fearless Draft", icon: <Swords className="h-3.5 w-3.5" /> },
    { id: "vod", label: "VOD Studio", icon: <Film className="h-3.5 w-3.5" /> },
    { id: "self", label: "C9 Self-Scout", icon: <ShieldAlert className="h-3.5 w-3.5" /> },
  ];

  const switchTab = (id: TabId) => {
    setActiveTab(id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-[100dvh] flex-col">
        {/* Fixed Hextech Grid Backdrop */}
        <div className="hextech-bg-grid pointer-events-none fixed inset-0 z-0" />

        {/* AUTHENTIC LEAGUE OF LEGENDS CLIENT TOP NAVIGATION BAR */}
        <header className="sticky top-0 z-30 border-b border-[#785A28]/70 bg-[#010A13]/95 backdrop-blur-md">
          {/* Top thin gold filigree accent line */}
          <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#C8AA6E] to-transparent opacity-70" />

          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
            {/* Brand Emblem */}
            <div className="flex items-center gap-3">
              <HextechCrest className="h-10 w-10 shrink-0" />
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-lg font-bold uppercase tracking-[0.18em] text-[#F0E6D2]">
                    RiftGraph
                  </h1>
                  <span className="border border-[#785A28]/80 bg-[#091428] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-[#C8AA6E]">
                    CLOUD9 × JETBRAINS
                  </span>
                </div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A09B8C]">
                  Hextech Scouting &amp; Fearless Draft Client
                </p>
              </div>
            </div>

            {/* League Client Tab Rail with Shared layoutId Brass Diamond Indicator */}
            <nav className="flex flex-wrap items-center gap-1">
              {navTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => switchTab(tab.id)}
                    className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 font-display text-xs font-bold uppercase tracking-[0.14em] transition-colors ${
                      isActive ? "text-[#F0E6D2]" : "text-[#A09B8C] hover:text-[#C8AA6E]"
                    }`}
                  >
                    <span className={isActive ? "text-[#0AC8B9]" : "text-[#785A28]"}>
                      {tab.icon}
                    </span>
                    {tab.label}
                    {isActive && (
                      <motion.span
                        layoutId="hextech-nav-indicator"
                        transition={{ type: "spring", duration: 0.32, bounce: 0.14 }}
                        className="absolute inset-x-1 -bottom-[11px] flex flex-col items-center"
                      >
                        <span className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#C8AA6E] to-transparent" />
                        <span className="-mt-[5px] h-2 w-2 rotate-45 border border-[#F0E6D2] bg-[#0AC8B9]" />
                      </motion.span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Telemetry Status Readout */}
            <div className="hidden items-center gap-3 font-mono text-[10px] text-[#A09B8C] xl:flex">
              <span className="inline-flex items-center gap-1.5 border border-[#785A28]/55 bg-[#06101D] px-2.5 py-1.5 tabular-nums">
                <Database className="h-3.5 w-3.5 text-[#0AC8B9]" />
                <strong className="text-[#F0E6D2]">{health?.db_stats.games ?? 0}</strong> GAMES ·{" "}
                <strong className="text-[#C8AA6E]">{health?.db_stats.ontology_edges ?? 0}</strong> EDGES
              </span>
              <span className="inline-flex items-center gap-1.5 border border-[#785A28]/55 bg-[#06101D] px-2.5 py-1.5 tabular-nums">
                <Activity className="h-3.5 w-3.5 text-[#C8AA6E]" />
                <strong className="text-[#F0E6D2]">{health?.db_stats.evidence_clips ?? 0}</strong> VOD CLIPS
              </span>
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <div className="relative z-10 mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
          {/* Engraved Pro Teams Rail */}
          {activeTab !== "fearless" && activeTab !== "self" && (
            <aside className="hex-panel flex flex-col p-3.5 lg:sticky lg:top-24 lg:col-span-3 lg:h-[calc(100dvh-118px)] xl:col-span-2">
              <div className="mb-2.5 flex items-center justify-between border-b border-[#785A28]/45 pb-2">
                <span className="font-display text-[11px] font-bold uppercase tracking-[0.16em] text-[#C8AA6E]">
                  Pro Teams
                </span>
                <span className="font-mono text-[10px] text-[#A09B8C] tabular-nums">
                  {filteredTeams.length}
                </span>
              </div>

              <div className="relative mb-2.5">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#785A28]" />
                <input
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="SEARCH TEAM..."
                  className="w-full border border-[#785A28]/60 bg-[#010A13] py-1.5 pl-8 pr-2.5 font-mono text-[11px] text-[#F0E6D2] placeholder:text-[#785A28] focus:border-[#C8AA6E] focus:outline-none"
                />
              </div>

              <div className="mb-3 flex flex-wrap gap-1">
                {["ALL", "LCS", "LTA", "LEC", "LCK"].map((reg) => (
                  <button
                    key={reg}
                    onClick={() => setRegion(reg)}
                    className={`border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                      region === reg
                        ? "border-[#C8AA6E] bg-[#C8AA6E]/20 text-[#F0E6D2]"
                        : "border-[#785A28]/40 bg-[#040C17] text-[#A09B8C] hover:border-[#C8AA6E]/60 hover:text-[#F0E6D2]"
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>

              <div className="flex-1 space-y-1 overflow-y-auto pr-1">
                {filteredTeams.map((t) => {
                  const selected = selectedTeamId === t.team_id;
                  return (
                    <button
                      key={t.team_id}
                      onClick={() => {
                        setSelectedTeamId(t.team_id);
                        setPatch("ALL");
                        setSide("ALL");
                      }}
                      className={`w-full border px-2.5 py-2 text-left transition ${
                        selected
                          ? "border-[#0AC8B9] bg-[#072233] text-[#F0E6D2] shadow-[inset_2px_0_0_#0AC8B9]"
                          : "border-transparent bg-[#040C17]/80 text-[#D6CEBE] hover:border-[#785A28]/65 hover:bg-[#09182D]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold tracking-wide">{t.name}</span>
                        <span className="shrink-0 font-mono text-[9px] text-[#C8AA6E]">
                          {t.region}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-[#A09B8C] tabular-nums">
                        <span>
                          {t.wins}W-{t.games_played - t.wins}L ({Math.round(t.win_rate * 100)}%)
                        </span>
                        {t.vod_evidence_count > 0 && (
                          <span className="text-[#0AC8B9]">{t.vod_evidence_count} VOD</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Animated Tab Surface */}
          <main
            className={
              activeTab === "fearless" || activeTab === "self"
                ? "lg:col-span-12"
                : "lg:col-span-9 xl:col-span-10"
            }
          >
            {error && (
              <div className="mb-4 border border-[#E84057] bg-[#2D0911] p-4 font-mono text-xs text-[#FF8C9C]">
                BACKEND CONNECTION ERROR: {error}. Verify FastAPI is running on{" "}
                <code>http://127.0.0.1:8000</code>.
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === "scouting" && dossier && (
                  <ScoutingDossier
                    dossier={dossier}
                    patch={patch}
                    side={side}
                    onPatchChange={setPatch}
                    onSideChange={setSide}
                    onLaunchFearless={() => switchTab("fearless")}
                    onOpenOntology={() => switchTab("ontology")}
                  />
                )}

                {activeTab === "ontology" && graph && (
                  <OntologyGraph
                    graph={graph}
                    category={ontCategory}
                    polarity={ontPolarity}
                    onCategoryChange={setOntCategory}
                    onPolarityChange={setOntPolarity}
                  />
                )}

                {activeTab === "fearless" && teams.length >= 2 && (
                  <FearlessDraftRoom
                    teams={teams}
                    champions={champions}
                    defaultBlueTeamId={c9Id}
                    defaultRedTeamId={selectedTeamId === c9Id ? teams[1].team_id : selectedTeamId}
                  />
                )}

                {activeTab === "vod" && dossier && (
                  <VodStudio
                    dossier={dossier}
                    geminiConfigured={health?.gemini_configured ?? false}
                    geminiModel={health?.gemini_clip_model ?? "gemini-2.5-flash"}
                    onOntologyUpdated={refreshSelectedTeam}
                  />
                )}

                {activeTab === "self" && selfScout && <SelfScoutingView data={selfScout} />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
