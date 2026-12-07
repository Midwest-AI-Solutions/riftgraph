"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search, X } from "lucide-react";
import { TeamSummary } from "@/lib/api";

interface OpponentPickerModalProps {
  open: boolean;
  teams: TeamSummary[];
  selectedTeamId: string;
  cloud9TeamId: string;
  onSelect: (teamId: string) => void;
  onClose: () => void;
}

export function OpponentPickerModal({
  open,
  teams,
  selectedTeamId,
  cloud9TeamId,
  onSelect,
  onClose,
}: OpponentPickerModalProps) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("ALL");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    return teams.filter((t) => {
      if (region !== "ALL" && t.region !== region) return false;
      if (query && !t.name.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [teams, region, query]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="opp-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[10vh] backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            key="opp-picker-dialog"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
            className="pit-surface-raised w-full max-w-lg overflow-hidden rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
              <Search className="h-4 w-4 text-[#8F9BB0]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Switch opponent team (LCS, LTA, LEC, LCK)..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-[#5A667C] focus:outline-none"
              />
              <button
                onClick={onClose}
                className="rounded p-1 text-[#8F9BB0] hover:bg-white/10 hover:text-white"
                aria-label="Close team switcher"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 border-b border-white/[0.06] bg-[#090C12] px-4 py-2">
              {["ALL", "LCS", "LTA", "LEC", "LCK"].map((reg) => (
                <button
                  key={reg}
                  onClick={() => setRegion(reg)}
                  className={`rounded px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
                    region === reg
                      ? "bg-[#009EE3] text-[#05111B]"
                      : "text-[#8F9BB0] hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  {reg}
                </button>
              ))}
              <span className="ml-auto font-mono text-[10px] text-[#5A667C] tabular-nums">
                {filtered.length} teams
              </span>
            </div>

            <div className="max-h-[360px] divide-y divide-white/[0.05] overflow-y-auto">
              {filtered.map((t) => {
                const isSelected = t.team_id === selectedTeamId;
                const isC9 = t.team_id === cloud9TeamId;
                return (
                  <button
                    key={t.team_id}
                    onClick={() => {
                      onSelect(t.team_id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition ${
                      isSelected
                        ? "bg-[#009EE3]/15 text-white"
                        : "hover:bg-white/[0.04] text-[#E8EDF5]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 shrink-0 rounded bg-white/[0.06] py-0.5 text-center font-mono text-[10px] font-semibold text-[#8F9BB0]">
                        {t.region}
                      </span>
                      <span className="truncate text-sm font-medium">{t.name}</span>
                      {isC9 && (
                        <span className="rounded bg-[#009EE3]/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#5BC8FA]">
                          OWN TEAM
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="text-[#8F9BB0]">
                        {t.wins}W–{t.games_played - t.wins}L
                      </span>
                      <span
                        className={`w-10 text-right font-semibold ${
                          t.win_rate >= 0.55
                            ? "text-[#22C55E]"
                            : t.win_rate <= 0.42
                            ? "text-[#E5484D]"
                            : "text-[#E8EDF5]"
                        }`}
                      >
                        {Math.round(t.win_rate * 100)}%
                      </span>
                    </div>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-[#5A667C]">
                  No teams match &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
