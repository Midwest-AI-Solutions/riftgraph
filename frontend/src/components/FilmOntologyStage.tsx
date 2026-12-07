"use client";

import { useEffect, useMemo, useState } from "react";
import { Background, Controls, Edge, MarkerType, Node, ReactFlow } from "@xyflow/react";
import { CheckCircle2, Film, Loader2, Network, Play, Sparkles } from "lucide-react";
import {
  api,
  EvidenceClip,
  OntologyGraphPayload,
  TeamDossier,
} from "@/lib/api";
import { SectionTitle } from "./TacticalPrimitives";
import { VodClipModal } from "./VodClipModal";

interface FilmOntologyStageProps {
  dossier: TeamDossier;
  graph: OntologyGraphPayload;
  category: string;
  polarity: string;
  onCategoryChange: (c: string) => void;
  onPolarityChange: (p: string) => void;
  geminiConfigured: boolean;
  geminiModel: string;
  onOntologyUpdated: () => void;
}

const NODE_STYLE: Record<string, { bg: string; border: string; text: string }> = {
  TEAM: { bg: "#0E1D30", border: "#009EE3", text: "#FFFFFF" },
  PLAYER: { bg: "#111723", border: "#64748B", text: "#E8EDF5" },
  CHAMPION: { bg: "#0B0F17", border: "rgba(255,255,255,0.16)", text: "#CBD5E1" },
  TRAIT: { bg: "#1A1510", border: "#F5A524", text: "#FDE68A" },
  ARCHETYPE: { bg: "#0D1C18", border: "#22C55E", text: "#86EFAC" },
};

export function FilmOntologyStage({
  dossier,
  graph,
  category,
  polarity,
  onCategoryChange,
  onPolarityChange,
  geminiConfigured,
  geminiModel,
  onOntologyUpdated,
}: FilmOntologyStageProps) {
  const defaultGame =
    dossier.recent_games.find((g) => g.youtube_url) ?? dossier.recent_games[0];
  const [selectedGameId, setSelectedGameId] = useState(defaultGame?.game_id ?? "");
  const [youtubeUrl, setYoutubeUrl] = useState(defaultGame?.youtube_url ?? "");
  const [momentType, setMomentType] = useState(
    defaultGame?.moments[0]?.moment_type ?? "first_grubs_setup"
  );
  const [vodStartS, setVodStartS] = useState(600);
  const [vodEndS, setVodEndS] = useState(650);
  const [autoCalibrate, setAutoCalibrate] = useState(false);
  const [manualContext, setManualContext] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobState, setJobState] = useState<{
    status: string;
    progress_pct: number;
    status_message: string;
    result: Record<string, unknown>;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(
    graph.edges.find((e) => e.relation !== "ROSTER_MEMBER")?.id ?? null
  );
  const [activeClip, setActiveClip] = useState<{ clip: EvidenceClip; title: string } | null>(null);

  // Sync default game when switching teams
  useEffect(() => {
    const g = dossier.recent_games.find((x) => x.youtube_url) ?? dossier.recent_games[0];
    setSelectedGameId(g?.game_id ?? "");
    setYoutubeUrl(g?.youtube_url ?? "");
  }, [dossier.team.team_id, dossier.recent_games]);

  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(async () => {
      try {
        const st = await api.vodJobStatus(jobId);
        setJobState(st);
        if (st.status === "completed" || st.status === "failed") {
          clearInterval(timer);
          if (st.status === "completed") onOntologyUpdated();
        }
      } catch (err) {
        console.error(err);
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [jobId, onOntologyUpdated]);

  const selectedGame = dossier.recent_games.find((g) => g.game_id === selectedGameId);

  const handleSelectMoment = (m: TeamDossier["recent_games"][0]["moments"][0]) => {
    const offset = selectedGame?.vod_offset_s ?? 0;
    setMomentType(m.moment_type);
    setVodStartS(offset + m.game_clock_start_s);
    setVodEndS(offset + m.game_clock_end_s);
    setManualContext(m.context_summary);
    if (selectedGame?.youtube_url) setYoutubeUrl(selectedGame.youtube_url);
  };

  const handleRunExtraction = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setJobState(null);
    try {
      const started = await api.startVodAnalysis({
        youtube_url: youtubeUrl,
        series_id: selectedGame?.series_id ?? "live_vod",
        game_id: selectedGame?.game_id,
        game_number: selectedGame?.game_number ?? 1,
        team_id: dossier.team.team_id,
        moment_type: momentType,
        vod_start_s: vodStartS,
        vod_end_s: vodEndS,
        auto_calibrate_clock: autoCalibrate,
        fps: 1.5,
        commit_to_ontology: true,
        manual_context: manualContext,
      });
      setJobId(started.job_id);
      setJobState({
        status: "queued",
        progress_pct: 5,
        status_message: "Queued for targeted Gemini VLM extraction...",
        result: {},
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const { flowNodes, flowEdges } = useMemo(() => {
    const byType: Record<string, OntologyGraphPayload["nodes"]> = {
      TEAM: [],
      PLAYER: [],
      TRAIT: [],
      ARCHETYPE: [],
      CHAMPION: [],
    };
    for (const n of graph.nodes) (byType[n.type] ??= []).push(n);

    const nodes: Node[] = [];
    const placeCol = (
      items: OntologyGraphPayload["nodes"],
      x: number,
      gapY: number,
      startY = 30
    ) => {
      items.forEach((item, idx) => {
        const pal = NODE_STYLE[item.type] ?? NODE_STYLE.CHAMPION;
        const roleTag =
          item.type === "PLAYER" && item.metadata?.primary_role
            ? ` (${String(item.metadata.primary_role)})`
            : "";
        nodes.push({
          id: item.id,
          position: { x, y: startY + idx * gapY },
          data: { label: `${item.label}${roleTag}` },
          style: {
            background: pal.bg,
            border: `1.5px solid ${pal.border}`,
            color: pal.text,
            borderRadius: 6,
            padding: "7px 11px",
            fontSize: item.type === "TEAM" ? 13 : 11,
            fontWeight: item.type === "TEAM" || item.type === "PLAYER" ? 600 : 500,
            minWidth: item.type === "TEAM" ? 160 : 138,
            textAlign: "center",
          },
        });
      });
    };

    placeCol(byType.TEAM, 20, 120, 200);
    placeCol(byType.PLAYER, 240, 82, 50);
    placeCol([...byType.TRAIT, ...byType.ARCHETYPE], 500, 68, 25);
    placeCol(byType.CHAMPION, 790, 52, 25);

    const edges: Edge[] = graph.edges.map((e) => {
      const stroke =
        e.source_kind === "HYBRID" || e.source_kind === "VLM"
          ? "#F5A524"
          : e.polarity === "WEAKNESS"
          ? "#E5484D"
          : e.polarity === "STRENGTH"
          ? "#009EE3"
          : "#475569";
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.relation === "ROSTER_MEMBER" ? "" : `${e.source_kind} · n=${e.sample_count}`,
        animated: e.source_kind === "VLM" || e.source_kind === "HYBRID",
        style: {
          stroke,
          strokeWidth: e.id === selectedEdgeId ? 2.8 : 1.3,
          opacity: e.relation === "ROSTER_MEMBER" ? 0.35 : 0.88,
        },
        labelStyle: { fill: "#8F9BB0", fontSize: 9, fontFamily: "monospace" },
        labelBgStyle: { fill: "#090C12", fillOpacity: 0.9 },
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 13, height: 13 },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [graph, selectedEdgeId]);

  const selectedEdge = graph.edges.find((e) => e.id === selectedEdgeId) ?? null;
  const nodeLabel = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT (4 cols): Film Clip Queue & Gemini VLM Extractor */}
      <section className="pit-surface flex flex-col rounded-lg p-4 lg:col-span-4">
        <SectionTitle
          label="Film → Ontology Extractor"
          right={
            <span
              className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                geminiConfigured
                  ? "bg-[#22C55E]/15 text-[#4ADE80]"
                  : "bg-[#F5A524]/15 text-[#F5A524]"
              }`}
            >
              {geminiConfigured ? geminiModel : "SET GEMINI_API_KEY"}
            </span>
          }
        />

        <p className="mb-3.5 text-xs leading-relaxed text-[#8F9BB0]">
          Select a GRID-flagged 45s match window and run Gemini VLM at{" "}
          <span className="font-mono text-white">1.5 FPS</span>. Extracted habits merge live into{" "}
          <strong className="text-white">{dossier.team.name}</strong>&apos;s ontology graph on the right.
        </p>

        <form onSubmit={handleRunExtraction} className="space-y-3">
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#8F9BB0]">
              GRID Match (Roster Grounding)
            </label>
            <select
              value={selectedGameId}
              onChange={(e) => {
                const gid = e.target.value;
                setSelectedGameId(gid);
                const g = dossier.recent_games.find((x) => x.game_id === gid);
                if (g?.youtube_url) setYoutubeUrl(g.youtube_url);
              }}
              className="w-full rounded border border-white/10 bg-[#090C12] px-2.5 py-1.5 text-xs text-white focus:border-[#009EE3] focus:outline-none"
            >
              <option value="">Standalone clip (no GRID match)</option>
              {dossier.recent_games.map((g) => (
                <option key={g.game_id} value={g.game_id}>
                  {g.youtube_url ? "[VOD] " : ""}
                  {g.event} · G{g.game_number} vs {g.opponent} ({g.won ? "W" : "L"})
                </option>
              ))}
            </select>
          </div>

          {selectedGame && selectedGame.moments.length > 0 && (
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase text-[#8F9BB0]">
                Detected High-Leverage Windows
              </div>
              <div className="flex flex-wrap gap-1">
                {selectedGame.moments.map((m) => (
                  <button
                    type="button"
                    key={m.moment_id}
                    onClick={() => handleSelectMoment(m)}
                    className={`rounded border px-2 py-1 font-mono text-[10px] transition ${
                      momentType === m.moment_type
                        ? "border-[#009EE3] bg-[#009EE3]/15 text-[#38BDF8]"
                        : "border-white/10 bg-[#090C12] text-[#8F9BB0] hover:text-white"
                    }`}
                  >
                    {m.moment_type
                      .split("_")
                      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                      .join(" ")}{" "}
                    ({Math.floor(m.game_clock_start_s / 60)}:
                    {String(m.game_clock_start_s % 60).padStart(2, "0")})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#8F9BB0]">
              Public YouTube Match VOD URL
            </label>
            <input
              type="url"
              required
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded border border-white/10 bg-[#090C12] px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-[#5A667C] focus:border-[#009EE3] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#8F9BB0]">
                Start (sec)
              </label>
              <input
                type="number"
                min={0}
                value={vodStartS}
                onChange={(e) => setVodStartS(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-[#090C12] px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#8F9BB0]">
                End (sec)
              </label>
              <input
                type="number"
                min={10}
                value={vodEndS}
                onChange={(e) => setVodEndS(Number(e.target.value))}
                className="w-full rounded border border-white/10 bg-[#090C12] px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#B5C0D0]">
            <input
              type="checkbox"
              checked={autoCalibrate}
              onChange={(e) => setAutoCalibrate(e.target.checked)}
              className="accent-[#009EE3]"
            />
            Auto-calibrate game clock via Gemini probe
          </label>

          {errorMsg && (
            <div className="rounded border border-[#E5484D]/50 bg-[#E5484D]/10 px-3 py-2 text-xs text-[#F87171]">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={jobState?.status === "running" || jobState?.status === "queued"}
            className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#009EE3] px-3.5 py-2 text-xs font-semibold text-[#05111B] transition hover:bg-[#1EB2F3] active:scale-[0.985] disabled:opacity-50"
          >
            {jobState?.status === "running" || jobState?.status === "queued" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Extracting Clip Traits...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Extract Traits &amp; Update Graph
              </>
            )}
          </button>
        </form>

        {/* Live Job Output */}
        {jobState && (
          <div className="mt-4 rounded border border-white/10 bg-[#090C12] p-3 text-xs">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="font-semibold uppercase text-[#38BDF8]">{jobState.status}</span>
              <span className="text-[#8F9BB0] tabular-nums">{jobState.progress_pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all ${
                  jobState.status === "failed"
                    ? "bg-[#E5484D]"
                    : jobState.status === "completed"
                    ? "bg-[#22C55E]"
                    : "bg-[#009EE3]"
                }`}
                style={{ width: `${jobState.progress_pct}%` }}
              />
            </div>
            <p className="mt-2 text-[#CBD5E1]">{jobState.status_message}</p>
            {jobState.status === "completed" && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#4ADE80]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Live graph refreshed with new evidence clips.
              </div>
            )}
          </div>
        )}
      </section>

      {/* RIGHT (8 cols): Live Interactive Playstyle Ontology Graph + Provenance Bar */}
      <section className="pit-surface flex flex-col overflow-hidden rounded-lg lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Network className="h-4 w-4 text-[#009EE3]" />
            <span className="font-display text-sm font-semibold text-white">
              Live Playstyle Ontology — {dossier.team.name}
            </span>
            <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#8F9BB0] tabular-nums">
              {graph.nodes.length} nodes · {graph.edges.length} edges
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="rounded border border-white/10 bg-[#090C12] px-2.5 py-1 text-xs text-[#E8EDF5] focus:border-[#009EE3] focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              <option value="LANING_WAVE_MGMT">Laning &amp; Wave</option>
              <option value="JUNGLE_PATHING_TEMPO">Jungle Tempo</option>
              <option value="OBJECTIVE_SETUP_POSTURE">Objective Setup</option>
              <option value="TEAMFIGHT_POSITIONING">Teamfight</option>
              <option value="VISION_FOG_DISCIPLINE">Vision &amp; Fog</option>
              <option value="CHAMPION_COMFORT_EXECUTION">Champion Comfort</option>
              <option value="DRAFT_WINCON_EXECUTION">Draft &amp; Win-Con</option>
            </select>

            <select
              value={polarity}
              onChange={(e) => onPolarityChange(e.target.value)}
              className="rounded border border-white/10 bg-[#090C12] px-2.5 py-1 text-xs text-[#E8EDF5] focus:border-[#009EE3] focus:outline-none"
            >
              <option value="ALL">All Polarities</option>
              <option value="WEAKNESS">Weaknesses</option>
              <option value="STRENGTH">Strengths</option>
              <option value="TENDENCY">Tendencies</option>
            </select>
          </div>
        </div>

        <div className="h-[430px] w-full bg-[#090C12]">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            onEdgeClick={(_, edge) => setSelectedEdgeId(edge.id)}
            onNodeClick={(_, node) => {
              const first = graph.edges.find(
                (e) =>
                  (e.source === node.id || e.target === node.id) &&
                  e.relation !== "ROSTER_MEMBER"
              );
              if (first) setSelectedEdgeId(first.id);
            }}
          >
            <Background color="rgba(255,255,255,0.06)" gap={24} />
            <Controls />
          </ReactFlow>
        </div>

        {/* Selected Edge Provenance Footer */}
        <div className="border-t border-white/[0.08] bg-[#0B0F17] px-4 py-3.5">
          {selectedEdge ? (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#009EE3]" />
                  <span className="text-xs font-semibold text-white">
                    {nodeLabel(selectedEdge.source)} → {nodeLabel(selectedEdge.target)}
                  </span>
                  <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-[#CBD5E1]">
                    {selectedEdge.source_kind} · {selectedEdge.polarity} · n=
                    {selectedEdge.sample_count}/{selectedEdge.total_analyzed}
                  </span>
                </div>
                <p className="text-xs text-[#B5C0D0]">{selectedEdge.summary}</p>
                {selectedEdge.counterplay_hint && (
                  <p className="text-xs text-[#7DD3FC]">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#009EE3]">
                      Counterplay:{" "}
                    </span>
                    {selectedEdge.counterplay_hint}
                  </p>
                )}
              </div>

              {selectedEdge.evidence_clips.length > 0 && (
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {selectedEdge.evidence_clips.map((c) => (
                    <button
                      key={c.evidence_id}
                      onClick={() =>
                        setActiveClip({
                          clip: c,
                          title: `${nodeLabel(selectedEdge.source)} → ${nodeLabel(selectedEdge.target)}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded border border-[#F5A524]/40 bg-[#F5A524]/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#F5A524] hover:bg-[#F5A524]/20"
                    >
                      <Film className="h-3 w-3" />
                      Watch G{c.game_number} @{c.timestamp_s}s
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#5A667C]">
              Click any node or edge in the graph above to inspect sample sizes, counterplay, and
              linked video proof clips.
            </p>
          )}
        </div>
      </section>

      <VodClipModal
        clip={activeClip?.clip ?? null}
        title={activeClip?.title}
        onClose={() => setActiveClip(null)}
      />
    </div>
  );
}
