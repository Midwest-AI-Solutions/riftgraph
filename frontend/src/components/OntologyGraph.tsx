"use client";

import { useMemo, useState } from "react";
import { Background, Controls, Edge, MarkerType, Node, ReactFlow } from "@xyflow/react";
import { Film, Network, Sparkles } from "lucide-react";
import { EvidenceClip, OntologyGraphPayload } from "@/lib/api";
import { HextechSectionHeader } from "./HextechPrimitives";
import { VodClipModal } from "./VodClipModal";

interface OntologyGraphProps {
  graph: OntologyGraphPayload;
  category: string;
  polarity: string;
  onCategoryChange: (c: string) => void;
  onPolarityChange: (p: string) => void;
}

const NODE_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  TEAM: { bg: "#082032", border: "#C8AA6E", text: "#F0E6D2" },
  PLAYER: { bg: "#09182D", border: "#0AC8B9", text: "#F0E6D2" },
  CHAMPION: { bg: "#07101C", border: "#785A28", text: "#D6CEBE" },
  TRAIT: { bg: "#1C1308", border: "#C8AA6E", text: "#F0E6D2" },
  ARCHETYPE: { bg: "#062124", border: "#0AC8B9", text: "#7CF7EC" },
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
            ? ` · ${String(item.metadata.primary_role)}`
            : "";
        nodes.push({
          id: item.id,
          position: { x, y: startY + idx * gapY },
          data: { label: `${item.label}${roleTag}` },
          style: {
            background: pal.bg,
            border: `1.5px solid ${pal.border}`,
            color: pal.text,
            borderRadius: 2,
            padding: "8px 12px",
            fontSize: item.type === "TEAM" ? 13 : 11,
            fontWeight: item.type === "TEAM" || item.type === "PLAYER" ? 700 : 500,
            letterSpacing: item.type === "TEAM" ? "0.08em" : "0.03em",
            minWidth: item.type === "TEAM" ? 170 : 145,
            textAlign: "center",
            boxShadow: "0 6px 18px rgba(1,10,19,0.7)",
          },
        });
      });
    };

    placeColumn(byType.TEAM, 30, 120, 220);
    placeColumn(byType.PLAYER, 270, 88, 60);
    placeColumn([...byType.TRAIT, ...byType.ARCHETYPE], 560, 74, 30);
    placeColumn(byType.CHAMPION, 880, 56, 30);

    const edges: Edge[] = graph.edges.map((e) => {
      const stroke =
        e.source_kind === "HYBRID"
          ? "#F0E6D2"
          : e.source_kind === "VLM"
          ? "#C8AA6E"
          : e.polarity === "WEAKNESS"
          ? "#E84057"
          : e.polarity === "STRENGTH"
          ? "#0AC8B9"
          : "#785A28";
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.relation === "ROSTER_MEMBER" ? "" : `${e.source_kind} · n=${e.sample_count}`,
        animated: e.source_kind === "VLM" || e.source_kind === "HYBRID",
        style: {
          stroke,
          strokeWidth: e.id === selectedEdgeId ? 2.8 : 1.4,
          opacity: e.relation === "ROSTER_MEMBER" ? 0.42 : 0.9,
        },
        labelStyle: { fill: "#A09B8C", fontSize: 9, fontFamily: "monospace" },
        labelBgStyle: { fill: "#010A13", fillOpacity: 0.9 },
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [graph, selectedEdgeId]);

  const selectedEdge = graph.edges.find((e) => e.id === selectedEdgeId) ?? null;
  const nodeLabel = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  return (
    <div className="space-y-4">
      {/* Hextech Controls Bar */}
      <div className="hex-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Network className="h-4 w-4 text-[#0AC8B9]" />
          <span className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F0E6D2]">
            Playstyle &amp; Draft Ontology Graph
          </span>
          <span className="border border-[#785A28]/60 bg-[#010A13] px-2 py-0.5 font-mono text-[10px] text-[#C8AA6E]">
            {graph.nodes.length} NODES · {graph.edges.length} EDGES
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="border border-[#785A28]/70 bg-[#010A13] px-3 py-1.5 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
          >
            <option value="ALL">ALL CATEGORIES</option>
            <option value="LANING_WAVE_MGMT">LANING &amp; WAVE MGMT</option>
            <option value="JUNGLE_PATHING_TEMPO">JUNGLE PATHING &amp; TEMPO</option>
            <option value="OBJECTIVE_SETUP_POSTURE">OBJECTIVE SETUP</option>
            <option value="TEAMFIGHT_POSITIONING">TEAMFIGHT POSITIONING</option>
            <option value="VISION_FOG_DISCIPLINE">VISION &amp; FOG</option>
            <option value="CHAMPION_COMFORT_EXECUTION">CHAMPION COMFORT</option>
            <option value="DRAFT_WINCON_EXECUTION">DRAFT &amp; WIN-CON</option>
          </select>

          <select
            value={polarity}
            onChange={(e) => onPolarityChange(e.target.value)}
            className="border border-[#785A28]/70 bg-[#010A13] px-3 py-1.5 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
          >
            <option value="ALL">ALL POLARITIES</option>
            <option value="STRENGTH">STRENGTHS</option>
            <option value="WEAKNESS">WEAKNESSES</option>
            <option value="TENDENCY">TENDENCIES</option>
          </select>
        </div>
      </div>

      {/* Canvas + Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="hex-panel h-[580px] overflow-hidden lg:col-span-8">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            fitView
            onEdgeClick={(_, edge) => setSelectedEdgeId(edge.id)}
            onNodeClick={(_, node) => {
              const firstEdge = graph.edges.find(
                (e) =>
                  (e.source === node.id || e.target === node.id) &&
                  e.relation !== "ROSTER_MEMBER"
              );
              if (firstEdge) setSelectedEdgeId(firstEdge.id);
            }}
          >
            <Background color="#463714" gap={24} />
            <Controls />
          </ReactFlow>
        </div>

        <div className="hex-panel flex h-[580px] flex-col overflow-hidden p-4 lg:col-span-4">
          <HextechSectionHeader
            eyebrow="Provenance & Clips"
            title="Edge Inspector"
            right={<Sparkles className="h-4 w-4 text-[#C8AA6E]" />}
          />

          <div className="flex-1 space-y-4 overflow-y-auto pr-1">
            {selectedEdge ? (
              <>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#0AC8B9]">
                    {selectedEdge.relation}
                  </div>
                  <div className="mt-1 font-display text-sm font-bold tracking-wide text-[#F0E6D2]">
                    {nodeLabel(selectedEdge.source)} → {nodeLabel(selectedEdge.target)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="border border-[#785A28]/60 bg-[#010A13] px-2 py-0.5 font-mono text-[10px] text-[#C8AA6E]">
                      {selectedEdge.source_kind}
                    </span>
                    <span className="border border-[#785A28]/60 bg-[#010A13] px-2 py-0.5 font-mono text-[10px] text-[#F0E6D2]">
                      {selectedEdge.polarity}
                    </span>
                    <span className="border border-[#785A28]/60 bg-[#010A13] px-2 py-0.5 font-mono text-[10px] text-[#A09B8C] tabular-nums">
                      n={selectedEdge.sample_count}/{selectedEdge.total_analyzed}
                    </span>
                    <span className="border border-[#0AC8B9]/50 bg-[#0AC8B9]/10 px-2 py-0.5 font-mono text-[10px] text-[#7CF7EC] tabular-nums">
                      {Math.round(selectedEdge.confidence * 100)}% CONF
                    </span>
                  </div>
                </div>

                <div className="border border-[#785A28]/45 bg-[#040C17] p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#A09B8C]">
                    Evidence Summary
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#F0E6D2]">
                    {selectedEdge.summary}
                  </p>
                </div>

                {selectedEdge.counterplay_hint && (
                  <div className="border-l-2 border-[#0AC8B9] bg-[#041821] p-3">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0AC8B9]">
                      Coaching Counterplay
                    </div>
                    <p className="mt-1 text-xs text-[#D6CEBE]">{selectedEdge.counterplay_hint}</p>
                  </div>
                )}

                <div>
                  <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#C8AA6E]">
                    VOD Proof Clips ({selectedEdge.evidence_clips.length})
                  </div>
                  {selectedEdge.evidence_clips.length === 0 ? (
                    <p className="text-xs text-[#A09B8C]">
                      Derived from GRID telemetry. Run VOD Studio on a YouTube clip to bind video
                      proof to this trait.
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
                          className="hex-btn-gold w-full p-2.5 text-left"
                        >
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#F0E6D2]">
                            <Film className="h-3.5 w-3.5 text-[#C8AA6E]" />
                            SERIES {c.series_id} · G{c.game_number}
                            {c.game_clock ? ` @ ${c.game_clock}` : ` @ ${c.timestamp_s}s`}
                          </div>
                          <p className="mt-1 text-[11px] text-[#D6CEBE] line-clamp-2">
                            {c.observation}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-[#A09B8C]">
                Select any node or edge to inspect sample counts, counterplay, and YouTube proof
                clips.
              </p>
            )}

            <div className="border-t border-[#785A28]/40 pt-3">
              <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#A09B8C]">
                Signal Edges
              </div>
              <div className="space-y-1">
                {graph.edges
                  .filter((e) => e.relation !== "ROSTER_MEMBER")
                  .slice(0, 15)
                  .map((e) => (
                    <button
                      key={e.id}
                      onClick={() => setSelectedEdgeId(e.id)}
                      className={`w-full truncate border px-2.5 py-1.5 text-left text-xs transition ${
                        e.id === selectedEdgeId
                          ? "border-[#C8AA6E] bg-[#C8AA6E]/15 text-[#F0E6D2]"
                          : "border-transparent text-[#A09B8C] hover:border-[#785A28]/50 hover:text-[#F0E6D2]"
                      }`}
                    >
                      <span className="font-semibold">{nodeLabel(e.source)}</span> →{" "}
                      <span className="text-[#C8AA6E]">{nodeLabel(e.target)}</span>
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
