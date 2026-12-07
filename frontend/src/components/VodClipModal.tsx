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
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            key="vod-modal-dialog"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="pit-surface-raised w-full max-w-3xl overflow-hidden rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayCircle className="h-4 w-4 shrink-0 text-[#009EE3]" />
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-semibold text-white">
                    {title || "Timestamped Film Evidence"}
                  </div>
                  <div className="font-mono text-[11px] text-[#8F9BB0] tabular-nums">
                    Series {clip.series_id} · Game {clip.game_number}
                    {clip.game_clock ? ` · Clock ${clip.game_clock}` : ""} · @{clip.timestamp_s}s ·{" "}
                    {Math.round(clip.confidence * 100)}% conf
                  </div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="rounded p-1.5 text-[#8F9BB0] hover:bg-white/10 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="aspect-video w-full bg-black">
              {embedSrc ? (
                <iframe
                  src={embedSrc}
                  title="Match Film Proof Clip"
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-[#8F9BB0]">
                  No YouTube embed URL attached to this evidence item.
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 bg-[#090C12] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#E8EDF5]">{clip.observation}</p>
              {watchUrl && (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded bg-[#009EE3] px-3 py-1.5 text-xs font-semibold text-[#05111B] hover:bg-[#1EB2F3]"
                >
                  Open YouTube <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
