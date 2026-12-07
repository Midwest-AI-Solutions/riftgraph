"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Film, Loader2, Play, Sparkles, Wand2 } from "lucide-react";
import { api, TeamDossier } from "@/lib/api";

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
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [selectedGameId, setSelectedGameId] = useState(dossier.recent_games[0]?.game_id ?? "");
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
    if (selectedGame?.youtube_url && !youtubeUrl) {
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Form: Configure VOD Clip Window */}
      <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0E1525] p-5 lg:col-span-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Wand2 className="h-4 w-4 text-[#00AEEF]" />
            Live Gemini VLM → Playstyle Ontology Studio
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
              geminiConfigured
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-amber-500/15 text-amber-300"
            }`}
          >
            {geminiConfigured ? `READY · ${geminiModel}` : "ADD GEMINI_API_KEY"}
          </span>
        </div>

        <p className="text-xs text-slate-400">
          Instead of watching 40-minute full VODs, pick a GRID-detected high-leverage window below (or
          paste any public LoL Esports YouTube VOD URL). Gemini samples the targeted 45–60s clip at{" "}
          <span className="font-mono text-slate-200">1.5 FPS</span> with strict Pydantic output and
          compiles timestamped traits directly into <strong className="text-white">{dossier.team.name}</strong>&apos;s
          Playstyle Ontology.
        </p>

        <form onSubmit={handleRunAnalysis} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
              Public LoL Esports YouTube VOD URL
            </label>
            <input
              type="url"
              required
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-lg border border-slate-700 bg-[#080D18] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00AEEF] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
              Link to GRID Game Context (for exact Roster/Champion grounding)
            </label>
            <select
              value={selectedGameId}
              onChange={(e) => setSelectedGameId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080D18] px-3 py-2 text-xs text-slate-200 focus:border-[#00AEEF] focus:outline-none"
            >
              <option value="">No GRID match linked (standalone VOD)</option>
              {dossier.recent_games.map((g) => (
                <option key={g.game_id} value={g.game_id}>
                  {g.event} · G{g.game_number} vs {g.opponent} ({g.side.toUpperCase()},{" "}
                  {g.won ? "W" : "L"}) · {g.moments.length} moments
                </option>
              ))}
            </select>
          </div>

          {selectedGame && selectedGame.moments.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase text-slate-400">
                GRID-Detected High-Leverage Windows (click to load)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedGame.moments.map((m) => (
                  <button
                    type="button"
                    key={m.moment_id}
                    onClick={() => handleSelectMoment(m)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] transition ${
                      momentType === m.moment_type
                        ? "border-[#00AEEF] bg-[#00AEEF]/15 text-[#6CD4FF]"
                        : "border-slate-700 bg-[#080D18] text-slate-300 hover:border-slate-500"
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
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                Clip Start (VOD Seconds)
              </label>
              <input
                type="number"
                min={0}
                value={vodStartS}
                onChange={(e) => setVodStartS(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#080D18] px-3 py-1.5 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
                Clip End (VOD Seconds)
              </label>
              <input
                type="number"
                min={10}
                value={vodEndS}
                onChange={(e) => setVodEndS(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#080D18] px-3 py-1.5 font-mono text-xs text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={autoCalibrate}
              onChange={(e) => setAutoCalibrate(e.target.checked)}
              className="rounded border-slate-600 bg-slate-900 accent-[#00AEEF]"
            />
            Auto-calibrate broadcast HUD 00:00 clock offset with 1-shot Gemini probe
          </label>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-400">
              Extra Analyst Focus (optional)
            </label>
            <textarea
              rows={2}
              value={manualContext}
              onChange={(e) => setManualContext(e.target.value)}
              placeholder="e.g., Inspect jungle setup for 6:00 Void Grubs and support ward pathing..."
              className="w-full rounded-lg border border-slate-700 bg-[#080D18] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00AEEF] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={jobState?.status === "running" || jobState?.status === "queued"}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#00AEEF] px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-[#33C1F5] disabled:opacity-50"
          >
            {jobState?.status === "running" || jobState?.status === "queued" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Clip with Gemini VLM...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run Targeted VLM Extraction &amp; Update Ontology
              </>
            )}
          </button>
        </form>
      </div>

      {/* Right Panel: Live Job Progress & Extracted Structured Ontology Output */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5 lg:col-span-6">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
          <Sparkles className="h-4 w-4 text-amber-400" />
          Structured VLM Extraction Output
        </div>

        {!jobState ? (
          <div className="flex h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#080D18] p-6 text-center">
            <Film className="mb-2 h-8 w-8 text-slate-600" />
            <p className="text-xs font-medium text-slate-300">
              Waiting for a YouTube VOD clip job
            </p>
            <p className="mt-1 max-w-sm text-[11px] text-slate-500">
              When run, Gemini returns strict Pydantic JSON traits grounded to exact video seconds,
              merges them into SQLite ontology edges (upgrading matching GRID traits to HYBRID), and
              surfaces clickable proof clips across Scouting and Fearless Draft views.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#080D18] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase text-[#00AEEF]">{jobState.status}</span>
                <span className="font-mono text-slate-400">{jobState.progress_pct}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    jobState.status === "failed"
                      ? "bg-rose-500"
                      : jobState.status === "completed"
                      ? "bg-emerald-400"
                      : "bg-[#00AEEF]"
                  }`}
                  style={{ width: `${jobState.progress_pct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-300">{jobState.status_message}</p>
            </div>

            {analysis?.macro_summary && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Committed to Playstyle Ontology
                </div>
                <p className="mt-1.5 text-xs text-slate-200">{analysis.macro_summary}</p>
              </div>
            )}

            {analysis?.traits && analysis.traits.length > 0 && (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {analysis.traits.map((t, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-800 bg-[#090E1A] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {t.subject_name} → <span className="text-[#00AEEF]">{t.trait_key}</span>
                      </span>
                      <span className="font-mono text-[10px] text-amber-300">
                        @{t.exact_timestamp_s}s · {t.polarity}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-300">{t.observation}</p>
                    <p className="mt-1 text-emerald-300/90">Counterplay: {t.counterplay_hint}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
