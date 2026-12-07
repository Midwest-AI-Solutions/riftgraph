"use client";

import { useMemo, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  MarkerType,
  Node,
  ReactFlow,
} from "@xyflow/react";
import { Film, Network, Sparkles } from "lucide-react";
import { EvidenceClip, OntologyGraphPayload } from "@/lib/api";
import { VodClipModal } from "./VodClipModal";

interface OntologyGraphProps {
  graph: OntologyGraphPayload;
  category: string;
  polarity: string;
  onCategoryChange: (c: string) => void;
  onPolarityChange: (p: string) => void;
}

const NODE_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  TEAM: { bg: "#082F49", border: "#00AEEF", text: "#E0F2FE" },
  PLAYER: { bg: "#111C33", border: "#38BDF8", text: "#F1F5F9" },
  CHAMPION: { bg: "#171C2E", border: "#64748B", text: "#CBD5E1" },
  TRAIT: { bg: "#1E1633", border: "#A78BFA", text: "#EDE9FE" },
  ARCHETYPE: { bg: "#112622", border: "#34D399", text: "#D1FAE5" },
};

export function OntologyGraph({
  graph,
  category,
  polarity,
  onCategoryChange,
  onPolarityChange,
}: OntologyGraphProps) {
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(
    graph.edges.find((e) => e.relation !== "ROSTER_MEMBER")?.id ?? null
  );
  const [activeClip, setActiveClip] = useState<{ clip: EvidenceClip; title: string } | null>(null);

  const { flowNodes, flowEdges } = useMemo(() => {
    // Deterministic layered column layout:
    // Col 0: TEAM | Col 1: PLAYERS | Col 2: TRAITS & ARCHETYPES | Col 3: CHAMPIONS
    const byType: Record<string, OntologyGraphPayload["nodes"]> = {
      TEAM: [],
      PLAYER: [],
      TRAIT: [],
      ARCHETYPE: [],
      CHAMPION: [],
    };
    for (const n of graph.nodes) {
      (byType[n.type] ??= []).push(n);
    }

    const nodes: Node[] = [];
    const placeColumn = (
      items: OntologyGraphPayload["nodes"],
      x: number,
      gapY: number,
      startY = 40
    ) => {
      items.forEach((item, idx) => {
        const pal = NODE_COLORS[item.type] ?? NODE_COLORS.CHAMPION;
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
            borderRadius: 10,
            padding: "8px 12px",
            fontSize: item.type === "TEAM" ? 13 : 11,
            fontWeight: item.type === "TEAM" || item.type === "PLAYER" ? 700 : 500,
            minWidth: item.type === "TEAM" ? 160 : 140,
            textAlign: "center",
          },
        });
      });
    };

    placeColumn(byType.TEAM, 30, 120, 220);
    placeColumn(byType.PLAYER, 260, 88, 60);
    placeColumn([...byType.TRAIT, ...byType.ARCHETYPE], 540, 74, 30);
    placeColumn(byType.CHAMPION, 860, 56, 30);

    const edges: Edge[] = graph.edges.map((e) => {
      const stroke =
        e.source_kind === "HYBRID"
          ? "#C084FC"
          : e.source_kind === "VLM"
          ? "#FBBF24"
          : e.polarity === "WEAKNESS"
          ? "#FB7185"
          : e.polarity === "STRENGTH"
          ? "#34D399"
          : "#38BDF8";
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.relation === "ROSTER_MEMBER" ? "" : `${e.source_kind} · n=${e.sample_count}`,
        animated: e.source_kind === "VLM" || e.source_kind === "HYBRID",
        style: {
          stroke,
          strokeWidth: e.id === selectedEdgeId ? 3 : 1.5,
          opacity: e.relation === "ROSTER_MEMBER" ? 0.45 : 0.88,
        },
        labelStyle: { fill: "#94A3B8", fontSize: 9, fontFamily: "monospace" },
        labelBgStyle: { fill: "#070B14", fillOpacity: 0.85 },
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [graph, selectedEdgeId]);

  const selectedEdge = graph.edges.find((e) => e.id === selectedEdgeId) ?? null;
  const nodeLabel = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0E1525] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-[#00AEEF]" />
          <span className="text-sm font-semibold text-white">
            Typed Playstyle &amp; Draft Ontology Explorer
          </span>
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            {graph.nodes.length} nodes · {graph.edges.length} edges
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0A101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#00AEEF] focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            <option value="LANING_WAVE_MGMT">Laning &amp; Wave Mgmt</option>
            <option value="JUNGLE_PATHING_TEMPO">Jungle Pathing &amp; Tempo</option>
            <option value="OBJECTIVE_SETUP_POSTURE">Objective Setup</option>
            <option value="TEAMFIGHT_POSITIONING">Teamfight Positioning</option>
            <option value="VISION_FOG_DISCIPLINE">Vision &amp; Fog</option>
            <option value="CHAMPION_COMFORT_EXECUTION">Champion Comfort</option>
            <option value="DRAFT_WINCON_EXECUTION">Draft &amp; Win-Con</option>
          </select>

          <select
            value={polarity}
            onChange={(e) => onPolarityChange(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0A101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#00AEEF] focus:outline-none"
          >
            <option value="ALL">All Polarities</option>
            <option value="STRENGTH">Strengths Only</option>
            <option value="WEAKNESS">Weaknesses Only</option>
            <option value="TENDENCY">Tendencies Only</option>
          </select>
        </div>
      </div>

      {/* Graph Canvas + Evidence Inspector Drawer */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-[580px] overflow-hidden rounded-xl border border-slate-800 bg-[#070B14] lg:col-span-8">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            fitView
            onEdgeClick={(_, edge) => setSelectedEdgeId(edge.id)}
            onNodeClick={(_, node) => {
              const firstEdge = graph.edges.find(
                (e) => (e.source === node.id || e.target === node.id) && e.relation !== "ROSTER_MEMBER"
              );
              if (firstEdge) setSelectedEdgeId(firstEdge.id);
            }}
          >
            <Background color="#1E293B" gap={22} />
            <Controls />
          </ReactFlow>
        </div>

        {/* Right Evidence Inspector */}
        <div className="flex h-[580px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E1525] lg:col-span-4">
          <div className="border-b border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00AEEF]">
              <Sparkles className="h-3.5 w-3.5" />
              Edge &amp; Evidence Inspector
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {selectedEdge ? (
              <>
                <div>
                  <div className="text-xs font-mono text-slate-400">{selectedEdge.relation}</div>
                  <div className="mt-1 text-sm font-bold text-white">
                    {nodeLabel(selectedEdge.source)} → {nodeLabel(selectedEdge.target)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                      {selectedEdge.source_kind}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                      {selectedEdge.polarity}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200 tabular-nums">
                      n={selectedEdge.sample_count}/{selectedEdge.total_analyzed}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-emerald-300 tabular-nums">
                      {Math.round(selectedEdge.confidence * 100)}% conf
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080D18] p-3">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">Summary</div>
                  <p className="mt-1 text-xs text-slate-200">{selectedEdge.summary}</p>
                </div>

                {selectedEdge.counterplay_hint && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3">
                    <div className="text-[11px] font-semibold uppercase text-emerald-400">
                      Coaching Counterplay
                    </div>
                    <p className="mt-1 text-xs text-emerald-100">{selectedEdge.counterplay_hint}</p>
                  </div>
                )}

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase text-slate-400">
                    VOD Proof Clips ({selectedEdge.evidence_clips.length})
                  </div>
                  {selectedEdge.evidence_clips.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Derived from deterministic GRID telemetry. Analyze a match in VOD Studio to attach
                      timestamped video clips to this trait.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedEdge.evidence_clips.map((c) => (
                        <button
                          key={c.evidence_id}
                          onClick={() =>
                            setActiveClip({
                              clip: c,
                              title: `${nodeLabel(selectedEdge.source)} → ${nodeLabel(selectedEdge.target)}`,
                            })
                          }
                          className="w-full rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-left transition hover:bg-amber-500/20"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                            <Film className="h-3.5 w-3.5" />
                            Series {c.series_id} · G{c.game_number}
                            {c.game_clock ? ` @ ${c.game_clock}` : ` @ ${c.timestamp_s}s`}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-300 line-clamp-2">{c.observation}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-400">
                Click any node or edge in the ontology graph to inspect sample sizes, counterplay, and
                linked YouTube proof clips.
              </p>
            )}

            {/* Quick Edge List */}
            <div className="border-t border-slate-800 pt-3">
              <div className="mb-2 text-[11px] font-semibold uppercase text-slate-400">
                All Signal Edges
              </div>
              <div className="space-y-1">
                {graph.edges
                  .filter((e) => e.relation !== "ROSTER_MEMBER")
                  .slice(0, 15)
                  .map((e) => (
                    <button
                      key={e.id}
                      onClick={() => setSelectedEdgeId(e.id)}
                      className={`w-full truncate rounded px-2.5 py-1.5 text-left text-xs transition ${
                        e.id === selectedEdgeId
                          ? "bg-[#00AEEF]/20 text-white"
                          : "text-slate-300 hover:bg-slate-800/70"
                      }`}
                    >
                      <span className="font-semibold">{nodeLabel(e.source)}</span> →{" "}
                      <span className="text-[#00AEEF]">{nodeLabel(e.target)}</span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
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
