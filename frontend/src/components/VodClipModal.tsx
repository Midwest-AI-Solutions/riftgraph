"use client";

import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, PlayCircle, X } from "lucide-react";
import { EvidenceClip, extractYoutubeId } from "@/lib/api";

interface VodClipModalProps {
  clip: EvidenceClip | null;
  title?: string;
  onClose: () => void;
}

export function VodClipModal({ clip, title, onClose }: VodClipModalProps) {
  const ytId = clip ? extractYoutubeId(clip.vod_url) : null;
  const embedSrc =
    clip && ytId
      ? `https://www.youtube.com/embed/${ytId}?start=${Math.max(0, clip.timestamp_s)}&autoplay=1&rel=0`
      : null;
  const watchUrl =
    clip && ytId
      ? `https://www.youtube.com/watch?v=${ytId}&t=${Math.max(0, clip.timestamp_s)}s`
      : clip?.vod_url ?? "";

  return (
    <AnimatePresence>
      {clip && (
        <motion.div
          key="vod-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/85 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            key="vod-modal-panel"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="hex-panel w-full max-w-3xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#785A28]/60 bg-[#06101D] px-5 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <PlayCircle className="h-5 w-5 shrink-0 text-[#0AC8B9]" />
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F0E6D2]">
                    {title || "VOD Proof Evidence"}
                  </div>
                  <div className="font-mono text-[11px] text-[#A09B8C] tabular-nums">
                    SERIES {clip.series_id} · GAME {clip.game_number}
                    {clip.game_clock ? ` · HUD ${clip.game_clock}` : ""} · VOD @{clip.timestamp_s}s ·{" "}
                    {Math.round(clip.confidence * 100)}% CONF
                  </div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="border border-[#785A28]/50 bg-[#091428] p-1.5 text-[#C8AA6E] transition hover:border-[#C8AA6E] hover:text-[#F0E6D2]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="aspect-video w-full bg-[#010A13]">
              {embedSrc ? (
                <iframe
                  src={embedSrc}
                  title="LoL VOD Proof Clip"
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-[#A09B8C]">
                  <span>No YouTube embed URL attached to this evidence record.</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-[#785A28]/60 bg-[#06101D] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#F0E6D2]">{clip.observation}</p>
              {watchUrl && (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hex-btn-primary inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 font-display text-[11px] font-bold uppercase tracking-[0.12em]"
                >
                  Open VOD <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
