"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Film, Loader2, Play, Sparkles, Wand2 } from "lucide-react";
import { api, TeamDossier } from "@/lib/api";
import {
  hextechContainerVariants,
  hextechItemVariants,
  HextechSectionHeader,
} from "./HextechPrimitives";

interface VodStudioProps {
  dossier: TeamDossier;
  geminiConfigured: boolean;
  geminiModel: string;
  onOntologyUpdated: () => void;
}

interface ExtractedTrait {
  subject_type: string;
  subject_name: string;
  champion?: string | null;
  category: string;
  trait_key: string;
  polarity: string;
  severity_score: number;
  observation: string;
  exact_timestamp_s: number;
  game_clock?: string;
  counterplay_hint: string;
}

export function VodStudio({
  dossier,
  geminiConfigured,
  geminiModel,
  onOntologyUpdated,
}: VodStudioProps) {
  const [youtubeUrl, setYoutubeUrl] = useState(
    dossier.recent_games.find((g) => g.youtube_url)?.youtube_url ?? ""
  );
  const [selectedGameId, setSelectedGameId] = useState(
    dossier.recent_games.find((g) => g.youtube_url)?.game_id ?? dossier.recent_games[0]?.game_id ?? ""
  );
  const [momentType, setMomentType] = useState("first_grubs_setup");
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

  const selectedGame = dossier.recent_games.find((g) => g.game_id === selectedGameId);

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

  const handleSelectMoment = (m: TeamDossier["recent_games"][0]["moments"][0]) => {
    const offset = selectedGame?.vod_offset_s ?? 0;
    setMomentType(m.moment_type);
    setVodStartS(offset + m.game_clock_start_s);
    setVodEndS(offset + m.game_clock_end_s);
    setManualContext(m.context_summary);
    if (selectedGame?.youtube_url) {
      setYoutubeUrl(selectedGame.youtube_url);
    }
  };

  const handleRunAnalysis = async (e: React.FormEvent) => {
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
        status_message: "Queued for Gemini VLM clip analysis...",
        result: {},
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const analysis = (jobState?.result?.analysis ?? null) as {
    macro_summary?: string;
    traits?: ExtractedTrait[];
  } | null;

  return (
    <motion.div
      variants={hextechContainerVariants}
      initial="hidden"
      animate="show"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      {/* Left Form: VOD Clip Studio */}
      <motion.div variants={hextechItemVariants} className="hex-panel p-5 lg:col-span-6">
        <HextechSectionHeader
          eyebrow="Targeted Multimodal Extraction"
          title="Gemini VLM → Playstyle Ontology"
          right={
            <span
              className={`shrink-0 whitespace-nowrap border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                geminiConfigured
                  ? "border-[#0AC8B9] bg-[#0AC8B9]/15 text-[#7CF7EC]"
                  : "border-[#C8AA6E] bg-[#C8AA6E]/15 text-[#F0E6D2]"
              }`}
            >
              {geminiConfigured ? `READY · ${geminiModel}` : "ADD GEMINI_API_KEY"}
            </span>
          }
        />

        <p className="mb-4 text-xs leading-relaxed text-[#A09B8C]">
          Pick a GRID-flagged 45–60s high-leverage window below or paste any public LoL Esports
          YouTube VOD URL. Gemini analyzes strictly that window at{" "}
          <span className="font-mono text-[#F0E6D2]">1.5 FPS</span> with Pydantic schema enforcement
          and binds timestamped proof directly into{" "}
          <strong className="text-[#C8AA6E]">{dossier.team.name}</strong>&apos;s ontology.
        </p>

        <form onSubmit={handleRunAnalysis} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C8AA6E]">
              Public LoL Esports YouTube VOD URL
            </label>
            <input
              type="url"
              required
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full border border-[#785A28]/70 bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] placeholder:text-[#785A28] focus:border-[#0AC8B9] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C8AA6E]">
              GRID Match Context (Roster &amp; Champion Grounding)
            </label>
            <select
              value={selectedGameId}
              onChange={(e) => {
                const gid = e.target.value;
                setSelectedGameId(gid);
                const g = dossier.recent_games.find((x) => x.game_id === gid);
                if (g?.youtube_url) setYoutubeUrl(g.youtube_url);
              }}
              className="w-full border border-[#785A28]/70 bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] focus:border-[#0AC8B9] focus:outline-none"
            >
              <option value="">Standalone VOD (No GRID Match Linked)</option>
              {dossier.recent_games.map((g) => (
                <option key={g.game_id} value={g.game_id}>
                  {g.youtube_url ? "[VOD LINKED] " : ""}
                  {g.event} · G{g.game_number} vs {g.opponent} ({g.side.toUpperCase()},{" "}
                  {g.won ? "W" : "L"}) · {g.moments.length} moments
                </option>
              ))}
            </select>
          </div>

          {selectedGame && selectedGame.moments.length > 0 && (
            <div>
              <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#0AC8B9]">
                GRID-Detected High-Leverage Windows
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedGame.moments.map((m) => (
                  <button
                    type="button"
                    key={m.moment_id}
                    onClick={() => handleSelectMoment(m)}
                    className={`border px-2.5 py-1 font-mono text-[10px] uppercase transition ${
                      momentType === m.moment_type
                        ? "border-[#0AC8B9] bg-[#0AC8B9]/15 text-[#7CF7EC]"
                        : "border-[#785A28]/55 bg-[#040C17] text-[#A09B8C] hover:border-[#C8AA6E] hover:text-[#F0E6D2]"
                    }`}
                  >
                    {m.moment_type} ({Math.floor(m.game_clock_start_s / 60)}:
                    {String(m.game_clock_start_s % 60).padStart(2, "0")})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#A09B8C]">
                Clip Start (VOD Sec)
              </label>
              <input
                type="number"
                min={0}
                value={vodStartS}
                onChange={(e) => setVodStartS(Number(e.target.value))}
                className="w-full border border-[#785A28]/70 bg-[#010A13] px-3 py-1.5 font-mono text-xs text-[#F0E6D2]"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#A09B8C]">
                Clip End (VOD Sec)
              </label>
              <input
                type="number"
                min={10}
                value={vodEndS}
                onChange={(e) => setVodEndS(Number(e.target.value))}
                className="w-full border border-[#785A28]/70 bg-[#010A13] px-3 py-1.5 font-mono text-xs text-[#F0E6D2]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#D6CEBE]">
            <input
              type="checkbox"
              checked={autoCalibrate}
              onChange={(e) => setAutoCalibrate(e.target.checked)}
              className="accent-[#0AC8B9]"
            />
            Auto-calibrate broadcast HUD 00:00 clock offset via 1-shot Gemini probe
          </label>

          <div className="space-y-1">
            <label className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#A09B8C]">
              Analyst Focus (Optional)
            </label>
            <textarea
              rows={2}
              value={manualContext}
              onChange={(e) => setManualContext(e.target.value)}
              placeholder="Inspect jungle pathing into 6:00 Void Grubs and support ward timing..."
              className="w-full border border-[#785A28]/70 bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2] placeholder:text-[#785A28] focus:border-[#0AC8B9] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="border border-[#E84057] bg-[#2D0911] px-3 py-2 text-xs text-[#FF8C9C]">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={jobState?.status === "running" || jobState?.status === "queued"}
            className="hex-btn-primary hex-chamfer-sm inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 font-display text-xs font-bold uppercase tracking-[0.14em] disabled:opacity-50"
          >
            {jobState?.status === "running" || jobState?.status === "queued" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#0AC8B9]" />
                Extracting Traits with Gemini VLM...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 text-[#0AC8B9]" />
                Analyze Clip &amp; Compile Ontology
              </>
            )}
          </button>
        </form>
      </motion.div>

      {/* Right Output Panel */}
      <motion.div variants={hextechItemVariants} className="hex-panel p-5 lg:col-span-6">
        <HextechSectionHeader
          eyebrow="Structured Pydantic Output"
          title="Extracted Playstyle & Evidence Feed"
          right={<Wand2 className="h-4 w-4 text-[#C8AA6E]" />}
        />

        {!jobState ? (
          <div className="flex h-[390px] flex-col items-center justify-center border border-dashed border-[#785A28]/55 bg-[#040C17] p-6 text-center">
            <Film className="mb-3 h-9 w-9 text-[#785A28]" />
            <div className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#C8AA6E]">
              Awaiting Broadcast Clip
            </div>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#A09B8C]">
              When executed, Gemini returns schema-validated traits anchored to exact YouTube
              timestamps, upgrades matching GRID edges to{" "}
              <span className="font-mono text-[#F0E6D2]">HYBRID</span>, and unlocks clickable proof
              clips across the Scouting Dossier and Fearless Draft Room.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="border border-[#785A28]/60 bg-[#040C17] p-3.5">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold uppercase text-[#0AC8B9]">{jobState.status}</span>
                <span className="text-[#C8AA6E] tabular-nums">{jobState.progress_pct}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden border border-[#785A28]/50 bg-[#010A13]">
                <div
                  className={`h-full transition-all ${
                    jobState.status === "failed"
                      ? "bg-[#E84057]"
                      : jobState.status === "completed"
                      ? "bg-[#0AC8B9]"
                      : "bg-[#C8AA6E]"
                  }`}
                  style={{ width: `${jobState.progress_pct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[#D6CEBE]">{jobState.status_message}</p>
            </div>

            {analysis?.macro_summary && (
              <div className="border-l-2 border-[#0AC8B9] bg-[#041821] p-3.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0AC8B9]">
                  <CheckCircle2 className="h-4 w-4" />
                  Committed to Playstyle Ontology
                </div>
                <p className="mt-1.5 text-xs text-[#F0E6D2]">{analysis.macro_summary}</p>
              </div>
            )}

            {analysis?.traits && analysis.traits.length > 0 && (
              <div className="max-h-[340px] divide-y divide-[#785A28]/35 overflow-y-auto pr-1">
                {analysis.traits.map((t, idx) => (
                  <div key={idx} className="py-3 text-xs first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#F0E6D2]">
                        {t.subject_name} →{" "}
                        <span className="font-mono text-[#C8AA6E]">{t.trait_key}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#0AC8B9]">
                        @{t.exact_timestamp_s}s · {t.polarity}
                      </span>
                    </div>
                    <p className="mt-1 text-[#D6CEBE]">{t.observation}</p>
                    <p className="mt-1 text-[#7CF7EC]">
                      <Sparkles className="mr-1 inline h-3 w-3" />
                      {t.counterplay_hint}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
