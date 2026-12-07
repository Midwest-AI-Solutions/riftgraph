"use client";

import { useCallback, useEffect, useState } from "react";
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
          // Default opponent to first non-C9 LCS rival if available so scouting immediately shows an opponent
          const rival = t.teams.find((x) => x.team_id !== h.cloud9_team_id && x.region === "LCS") ?? t.teams[0];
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
    { id: "scouting", label: "Scouting Dossier", icon: <Target className="h-4 w-4" /> },
    { id: "ontology", label: "Ontology Graph", icon: <Network className="h-4 w-4" /> },
    { id: "fearless", label: "Bo5 Fearless Draft", icon: <Swords className="h-4 w-4" /> },
    { id: "vod", label: "VOD-to-Ontology Studio", icon: <Film className="h-4 w-4" /> },
    { id: "self", label: "Cloud9 Self-Scout", icon: <ShieldAlert className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070B14]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#00AEEF]/50 bg-[#00AEEF]/15 font-mono text-sm font-black text-[#00AEEF]">
              RG
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">RiftGraph</h1>
                <span className="rounded bg-[#00AEEF]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6CD4FF]">
                  CLOUD9 × JETBRAINS 2026
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                LoL Video-to-Ontology Macro Scouting &amp; Fearless Draft System
              </p>
            </div>
          </div>

          {/* Main Mode Switcher */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0E1525] p-1">
            {navTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? "bg-[#00AEEF] text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Live Telemetry Status Pill */}
          <div className="hidden items-center gap-3 text-[11px] font-mono text-slate-400 xl:flex">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0E1525] px-2.5 py-1">
              <Database className="h-3.5 w-3.5 text-[#00AEEF]" />
              {health?.db_stats.games ?? 0} GRID Games · {health?.db_stats.ontology_edges ?? 0} Edges
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0E1525] px-2.5 py-1">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              {health?.db_stats.evidence_clips ?? 0} VOD Clips
            </span>
          </div>
        </div>
      </header>

      {/* Main Layout: Left Team Selector Rail + Active Workspace */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        {/* Team Roster Rail */}
        {activeTab !== "fearless" && activeTab !== "self" && (
          <aside className="rounded-xl border border-slate-800 bg-[#0E1525] p-3.5 lg:col-span-3 xl:col-span-2 lg:h-[calc(100vh-110px)] lg:sticky lg:top-20 flex flex-col">
            <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pro Teams ({filteredTeams.length})
            </div>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="Filter team..."
                className="w-full rounded-lg border border-slate-700 bg-[#080D18] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00AEEF] focus:outline-none"
              />
            </div>
            <div className="mb-3 flex flex-wrap gap-1">
              {["ALL", "LCS", "LTA", "LEC", "LCK"].map((reg) => (
                <button
                  key={reg}
                  onClick={() => setRegion(reg)}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    region === reg
                      ? "bg-[#00AEEF] text-slate-950"
                      : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto pr-1">
              {filteredTeams.map((t) => (
                <button
                  key={t.team_id}
                  onClick={() => {
                    setSelectedTeamId(t.team_id);
                    setPatch("ALL");
                    setSide("ALL");
                  }}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                    selectedTeamId === t.team_id
                      ? "border-[#00AEEF]/70 bg-[#00AEEF]/15 text-white"
                      : "border-transparent bg-[#090E1A] text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-semibold">{t.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {t.region}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                    <span>
                      {t.wins}W-{t.games_played - t.wins}L ({Math.round(t.win_rate * 100)}%)
                    </span>
                    {t.vod_evidence_count > 0 && (
                      <span className="text-amber-300">{t.vod_evidence_count} VOD</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Active View Surface */}
        <main
          className={
            activeTab === "fearless" || activeTab === "self"
              ? "lg:col-span-12"
              : "lg:col-span-9 xl:col-span-10"
          }
        >
          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
              Backend connection error: {error}. Make sure FastAPI is running on{" "}
              <code className="font-mono">http://127.0.0.1:8000</code>.
            </div>
          )}

          {activeTab === "scouting" && dossier && (
            <ScoutingDossier
              dossier={dossier}
              patch={patch}
              side={side}
              onPatchChange={setPatch}
              onSideChange={setSide}
              onLaunchFearless={() => setActiveTab("fearless")}
              onOpenOntology={() => setActiveTab("ontology")}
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
        </main>
      </div>
    </div>
  );
}
