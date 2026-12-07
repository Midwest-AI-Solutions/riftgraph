"use client";

import { ExternalLink, PlayCircle, X } from "lucide-react";
import { EvidenceClip, extractYoutubeId } from "@/lib/api";

interface VodClipModalProps {
  clip: EvidenceClip | null;
  title?: string;
  onClose: () => void;
}

export function VodClipModal({ clip, title, onClose }: VodClipModalProps) {
  if (!clip) return null;
  const ytId = extractYoutubeId(clip.vod_url);
  const embedSrc = ytId
    ? `https://www.youtube.com/embed/${ytId}?start=${Math.max(0, clip.timestamp_s)}&autoplay=1&rel=0`
    : null;
  const watchUrl = ytId
    ? `https://www.youtube.com/watch?v=${ytId}&t=${Math.max(0, clip.timestamp_s)}s`
    : clip.vod_url;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700/80 bg-[#0E1525] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlayCircle className="h-5 w-5 shrink-0 text-[#00AEEF]" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">
                {title || "VOD Proof Clip"}
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                Series {clip.series_id} · Game {clip.game_number}
                {clip.game_clock ? ` · HUD ${clip.game_clock}` : ""} · VOD @ {clip.timestamp_s}s · Confidence{" "}
                {Math.round(clip.confidence * 100)}%
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          {embedSrc ? (
            <iframe
              src={embedSrc}
              title="LoL VOD Proof Clip"
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-slate-400">
              <span>No YouTube embed URL attached to this evidence item.</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-800 bg-[#0A101D] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-200">{clip.observation}</p>
          {watchUrl && (
            <a
              href={watchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#00AEEF]/40 bg-[#00AEEF]/10 px-3 py-1.5 text-xs font-medium text-[#00AEEF] hover:bg-[#00AEEF]/20"
            >
              Open on YouTube <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
