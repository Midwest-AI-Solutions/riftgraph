"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Bot,
  ChevronDown,
  FileText,
  GitCompareArrows,
  Lock,
  RotateCcw,
  Search,
  ShieldBan,
  Sparkles,
  Swords,
  X,
} from "lucide-react";
import {
  api,
  championMonogram,
  ChampionSummary,
  DraftEvaluation,
  FearlessDraftState,
  PriorGameDraft,
  TeamDossier,
  TeamSummary,
} from "@/lib/api";
import { PrepSheetModal } from "./PrepSheetModal";
import { archetypeAccent, ChampionSeal, PositionGlyph } from "./TacticalPrimitives";

interface FearlessDraftStageProps {
  ownTeamName: string;
  opponentDossier: TeamDossier | null;
  teams: TeamSummary[];
  champions: ChampionSummary[];
  blueTeamId: string;
  redTeamId: string;
  onSwapSides: () => void;
}

function TacticalPickSlot({
  champion,
  champMeta,
  slotLabel,
  side,
  isActive,
  onUndo,
}: {
  champion?: string;
  champMeta?: ChampionSummary;
  slotLabel: string;
  side: "blue" | "red";
  isActive: boolean;
  onUndo: () => void;
}) {
  const accent = archetypeAccent(champMeta?.archetypes);
  const sideBar = side === "blue" ? "bg-[#009EE3]" : "bg-[#E5484D]";
  const activeRing = isActive
    ? side === "blue"
      ? "border-[#009EE3] bg-[#009EE3]/[0.07]"
      : "border-[#E5484D] bg-[#E5484D]/[0.07]"
    : champion
    ? "border-white/12 bg-[#111723]"
    : "border-white/[0.06] bg-[#0B0F17]";

  return (
    <div
      onClick={() => champion && onUndo()}
      title={champion ? `Click to undo ${champion}` : undefined}
      className={`relative flex h-[56px] items-center overflow-hidden rounded border transition-colors ${activeRing} ${
        champion ? "cursor-pointer hover:border-white/25" : ""
      }`}
    >
      {/* Side edge bar */}
      <div
        className={`h-full w-1 shrink-0 ${
          champion || isActive ? sideBar : "bg-white/[0.06]"
        } ${side === "red" ? "order-last" : ""}`}
      />

      <AnimatePresence mode="wait">
        {champion ? (
          <motion.div
            key={champion}
            initial={{ opacity: 0, x: side === "blue" ? -10 : 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.12 }}
            className={`relative flex flex-1 items-center justify-between gap-2 px-3 ${
              side === "red" ? "flex-row-reverse text-right" : ""
            }`}
          >
            {/* Subtle single-pass lock glint */}
            <div className="animate-lock-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />

            <div className={`flex items-center gap-2.5 min-w-0 ${side === "red" ? "flex-row-reverse" : ""}`}>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-bold ${accent.border} ${accent.bg} ${accent.color}`}
              >
                {championMonogram(champion)}
              </span>
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-semibold text-white">
                  {champion}
                </div>
                <div className="font-mono text-[10px] text-[#8F9BB0]">
                  {slotLabel} · {accent.shortLabel}
                  {champMeta?.roles[0] ? ` · ${champMeta.roles[0]}` : ""}
                </div>
              </div>
            </div>

            <X className="h-3.5 w-3.5 shrink-0 text-[#5A667C] opacity-0 transition group-hover:opacity-100" />
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`flex flex-1 items-center justify-between px-3 ${
              side === "red" ? "flex-row-reverse text-right" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-semibold text-[#5A667C]">{slotLabel}</span>
              <span
                className={`text-xs ${
                  isActive
                    ? side === "blue"
                      ? "font-semibold text-[#38BDF8]"
                      : "font-semibold text-[#F87171]"
                    : "text-[#5A667C]"
                }`}
              >
                {isActive ? "On the clock…" : "Open slot"}
              </span>
            </div>
            {isActive && (
              <span
                className={`h-2 w-2 rounded-full ${
                  side === "blue" ? "bg-[#009EE3]" : "bg-[#E5484D]"
                } motion-safe:animate-pulse`}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FearlessDraftStage({
  ownTeamName,
  opponentDossier,
  teams,
  champions,
  blueTeamId,
  redTeamId,
  onSwapSides,
}: FearlessDraftStageProps) {
  const [gameNumber, setGameNumber] = useState(1);
  const [fearlessMode, setFearlessMode] = useState<"hard" | "soft">("hard");
  const [priorGames, setPriorGames] = useState<PriorGameDraft[]>([]);
  const [blueBans, setBlueBans] = useState<string[]>([]);
  const [redBans, setRedBans] = useState<string[]>([]);
  const [bluePicks, setBluePicks] = useState<string[]>([]);
  const [redPicks, setRedPicks] = useState<string[]>([]);
  const [champSearch, setChampSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [evaluation, setEvaluation] = useState<DraftEvaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastActionNote, setLastActionNote] = useState<string | null>(null);
  const [showWaterfall, setShowWaterfall] = useState(false);
  const [intelTab, setIntelTab] = useState<"closed" | "squeeze" | "empirical" | "brief">("closed");
  const [prepSheetOpen, setPrepSheetOpen] = useState(false);

  const champMap = useMemo(() => {
    const m = new Map<string, ChampionSummary>();
    for (const c of champions) m.set(c.name, c);
    return m;
  }, [champions]);

  const draftState: FearlessDraftState = useMemo(
    () => ({
      blue_team_id: blueTeamId,
      red_team_id: redTeamId,
      game_number: gameNumber,
      fearless_mode: fearlessMode,
      prior_games: priorGames,
      blue_bans: blueBans,
      red_bans: redBans,
      blue_picks: bluePicks,
      red_picks: redPicks,
    }),
    [blueTeamId, redTeamId, gameNumber, fearlessMode, priorGames, blueBans, redBans, bluePicks, redPicks]
  );

  useEffect(() => {
    if (!blueTeamId || !redTeamId) return;
    let active = true;
    api
      .evaluateDraft(draftState)
      .then((res) => {
        if (active) setEvaluation(res);
      })
      .catch((err) => console.error("Draft evaluation failed", err));
    return () => {
      active = false;
    };
  }, [draftState, blueTeamId, redTeamId]);

  const lockedAll = useMemo(
    () => new Set((evaluation?.locked_champions.all ?? []).map((c) => c.toLowerCase())),
    [evaluation]
  );
  const currentUsed = useMemo(
    () => new Set([...blueBans, ...redBans, ...bluePicks, ...redPicks].map((c) => c.toLowerCase())),
    [blueBans, redBans, bluePicks, redPicks]
  );

  const turn = evaluation?.turn;

  const applyChampion = (champName: string) => {
    if (!turn || turn.complete) return;
    if (currentUsed.has(champName.toLowerCase())) return;
    if (lockedAll.has(champName.toLowerCase()) && (fearlessMode === "hard" || turn.action_type === "pick")) {
      return;
    }

    if (turn.side === "blue" && turn.action_type === "ban") setBlueBans((p) => [...p, champName]);
    else if (turn.side === "red" && turn.action_type === "ban") setRedBans((p) => [...p, champName]);
    else if (turn.side === "blue" && turn.action_type === "pick") setBluePicks((p) => [...p, champName]);
    else if (turn.side === "red" && turn.action_type === "pick") setRedPicks((p) => [...p, champName]);
  };

  const handleAutoStep = async () => {
    if (!turn || turn.complete) return;
    setBusy(true);
    try {
      const res = await api.simulateOpponent(draftState);
      if (res.action?.champion) {
        applyChampion(res.action.champion);
        setLastActionNote(`${res.action.slot_code} · ${res.action.champion} — ${res.action.reason}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCommitGameToNext = () => {
    if (gameNumber >= 5) return;
    const updatedPrior: PriorGameDraft[] = [
      ...priorGames.filter((g) => g.game_number !== gameNumber),
      { game_number: gameNumber, blue_picks: bluePicks, red_picks: redPicks },
    ];
    setPriorGames(updatedPrior);
    setGameNumber((g) => Math.min(5, g + 1));
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
    setLastActionNote(
      `Locked ${bluePicks.length + redPicks.length} picks into Fearless Vault for Game ${gameNumber + 1}.`
    );
  };

  const handleResetGame = () => {
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
    setLastActionNote(null);
  };

  const handleResetSeries = () => {
    setPriorGames([]);
    setGameNumber(1);
    handleResetGame();
  };

  const filteredChampions = useMemo(() => {
    return champions.filter((c) => {
      if (champSearch && !c.name.toLowerCase().includes(champSearch.toLowerCase())) return false;
      if (roleFilter !== "ALL" && !c.roles.includes(roleFilter)) return false;
      return true;
    });
  }, [champions, champSearch, roleFilter]);

  const blueTeamName = teams.find((t) => t.team_id === blueTeamId)?.name ?? "Blue Team";
  const redTeamName = teams.find((t) => t.team_id === redTeamId)?.name ?? "Red Team";
  const bluePct = Math.round((evaluation?.win_probability.blue ?? 0.5) * 100);
  const redPct = 100 - bluePct;

  const allAlerts = [
    ...(evaluation?.pool_squeeze_alerts.red ?? []).map((a) => ({
      ...a,
      side: "RED",
      team: redTeamName,
    })),
    ...(evaluation?.pool_squeeze_alerts.blue ?? []).map((a) => ({
      ...a,
      side: "BLUE",
      team: blueTeamName,
    })),
  ];

  return (
    <div className="space-y-3.5">
      {/* COMPACT TOP SERIES CONTROL & WIN-RATE BAR */}
      <section className="pit-surface rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Series Games G1-G5 + Swap Sides */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded border border-white/10 bg-[#090C12] p-0.5">
              {[1, 2, 3, 4, 5].map((g) => (
                <button
                  key={g}
                  onClick={() => setGameNumber(g)}
                  className={`relative rounded-xs px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition ${
                    gameNumber === g ? "text-[#05111B]" : "text-[#8F9BB0] hover:text-white"
                  }`}
                >
                  {gameNumber === g && (
                    <motion.span
                      layoutId="draft-game-tab"
                      transition={{ type: "spring", duration: 0.26, bounce: 0.12 }}
                      className="absolute inset-0 rounded-xs bg-[#009EE3]"
                    />
                  )}
                  <span className="relative z-10">G{g}</span>
                </button>
              ))}
            </div>

            <button
              onClick={onSwapSides}
              className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-mono text-[11px] text-[#CBD5E1] hover:bg-white/[0.08] hover:text-white"
              title="Swap Blue and Red side assignment"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-[#8F9BB0]" />
              Swap Sides
            </button>

            <button
              onClick={() => setFearlessMode((m) => (m === "hard" ? "soft" : "hard"))}
              className="rounded border border-[#F5A524]/35 bg-[#F5A524]/10 px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase text-[#F5A524] hover:bg-[#F5A524]/20"
            >
              {fearlessMode === "hard" ? "Hard Fearless" : "Soft Fearless"}
            </button>
          </div>

          {/* Right: Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleAutoStep}
              disabled={busy || turn?.complete}
              className="inline-flex items-center gap-1.5 rounded bg-[#009EE3] px-3 py-1.5 text-xs font-semibold text-[#05111B] transition hover:bg-[#1EB2F3] active:scale-[0.98] disabled:opacity-40"
            >
              <Bot className="h-3.5 w-3.5" />
              Auto-Step ({turn?.slot_code ?? "DONE"})
            </button>

            <button
              onClick={handleCommitGameToNext}
              disabled={bluePicks.length === 0 && redPicks.length === 0}
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1] disabled:opacity-35"
            >
              Lock G{gameNumber} → G{Math.min(5, gameNumber + 1)}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={handleResetGame}
              className="rounded border border-white/10 bg-[#090C12] p-1.5 text-[#8F9BB0] hover:text-white"
              title="Clear current game"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={handleResetSeries}
              className="rounded border border-white/10 bg-[#090C12] px-2.5 py-1.5 font-mono text-[10px] text-[#8F9BB0] hover:border-[#E5484D]/50 hover:text-[#F87171]"
            >
              Reset Bo5
            </button>

            {opponentDossier && (
              <button
                onClick={() => setPrepSheetOpen(true)}
                className="inline-flex items-center gap-1.5 rounded border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-[#E8EDF5] hover:border-[#009EE3]/60 hover:bg-white/[0.09]"
                title="Export Match-Day Prep Sheet with current draft board"
              >
                <FileText className="h-3.5 w-3.5 text-[#009EE3]" />
                Prep Sheet
              </button>
            )}
          </div>
        </div>

        {/* Win-Probability Tug-of-War + Collapsible Waterfall */}
        <div className="mt-3 border-t border-white/[0.06] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-[#38BDF8] tabular-nums">
              {blueTeamName} · {bluePct}%
            </span>

            <button
              onClick={() => setShowWaterfall((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-[#090C12] px-2.5 py-0.5 font-mono text-[10px] text-[#E8EDF5] hover:border-white/25"
            >
              <span>
                {turn?.complete
                  ? "DRAFT COMPLETE"
                  : `${turn?.side.toUpperCase()} ${turn?.action_type.toUpperCase()} (${turn?.slot_code})`}
              </span>
              <span className="text-[#5A667C]">·</span>
              <span className="text-[#8F9BB0]">Drivers</span>
              <ChevronDown
                className={`h-3 w-3 text-[#8F9BB0] transition-transform ${
                  showWaterfall ? "rotate-180" : ""
                }`}
              />
            </button>

            <span className="font-display font-semibold text-[#F87171] tabular-nums">
              {redPct}% · {redTeamName}
            </span>
          </div>

          <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <motion.div
              animate={{ width: `${bluePct}%` }}
              transition={{ type: "spring", duration: 0.42, bounce: 0.1 }}
              className="h-full bg-[#009EE3]"
            />
            <motion.div
              animate={{ width: `${redPct}%` }}
              transition={{ type: "spring", duration: 0.42, bounce: 0.1 }}
              className="h-full bg-[#E5484D]"
            />
            <div className="pointer-events-none absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-white/70" />
          </div>

          <AnimatePresence>
            {showWaterfall && evaluation?.win_probability.waterfall && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="mt-2.5 flex flex-wrap gap-2"
              >
                {evaluation.win_probability.waterfall.map((w) => (
                  <div
                    key={w.factor}
                    title={w.detail}
                    className="rounded border border-white/[0.08] bg-[#090C12] px-2.5 py-1 font-mono text-[10px] tabular-nums"
                  >
                    <span className="text-[#8F9BB0]">{w.factor}: </span>
                    <span
                      className={
                        w.delta_pct > 0
                          ? "font-semibold text-[#38BDF8]"
                          : w.delta_pct < 0
                          ? "font-semibold text-[#F87171]"
                          : "text-[#CBD5E1]"
                      }
                    >
                      {w.delta_pct > 0 ? `+${w.delta_pct}%` : `${w.delta_pct}%`}
                    </span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 3-COLUMN SINGLE-SCREEN DRAFT COCKPIT */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* BLUE SIDE (3 cols) */}
        <div className="pit-surface rounded-lg p-3.5 lg:col-span-3">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
              {blueTeamName}
            </span>
            <span className="font-mono text-[9px] text-[#5A667C]">
              OPEN: {evaluation?.open_roles.blue.join("/") || "FULL"}
            </span>
          </div>

          {/* Inline Ban Chips */}
          <div className="mb-2.5 grid grid-cols-5 gap-1">
            {[0, 1, 2, 3, 4].map((i) => {
              const ch = blueBans[i];
              const active = turn?.side === "blue" && turn?.action_type === "ban" && blueBans.length === i;
              return (
                <button
                  key={i}
                  onClick={() => ch && setBlueBans((p) => p.filter((_, idx) => idx !== i))}
                  title={ch ? `Undo ban: ${ch}` : `Blue Ban ${i + 1}`}
                  className={`truncate rounded border py-1 text-center font-mono text-[10px] transition ${
                    ch
                      ? "border-[#E5484D]/50 bg-[#E5484D]/12 text-[#F87171] line-through"
                      : active
                      ? "border-[#009EE3] bg-[#009EE3]/15 text-[#38BDF8]"
                      : "border-white/[0.06] bg-[#090C12] text-[#5A667C]"
                  }`}
                >
                  {ch ? championMonogram(ch) : `B${i + 1}`}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <TacticalPickSlot
                key={i}
                champion={bluePicks[i]}
                champMeta={bluePicks[i] ? champMap.get(bluePicks[i]) : undefined}
                slotLabel={`B${i + 1}`}
                side="blue"
                isActive={turn?.side === "blue" && turn?.action_type === "pick" && bluePicks.length === i}
                onUndo={() => setBluePicks((p) => p.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>
        </div>

        {/* CENTER DECISION ENGINE (6 cols) */}
        <div className="flex flex-col gap-3.5 lg:col-span-6">
          {/* Top 3 Large-Target Recommendations */}
          {evaluation && !turn?.complete && (
            <div className="pit-surface rounded-lg p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
                  {turn?.action_type === "ban" ? (
                    <ShieldBan className="h-3.5 w-3.5 text-[#E5484D]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#009EE3]" />
                  )}
                  Top {turn?.action_type === "ban" ? "Ban" : "Pick"} Calls ·{" "}
                  {evaluation.recommendations.for_team} ({turn?.slot_code})
                </div>
                {lastActionNote && (
                  <span
                    title={lastActionNote}
                    className="hidden truncate font-mono text-[10px] text-[#38BDF8] sm:inline max-w-[340px]"
                  >
                    {lastActionNote}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(turn?.action_type === "ban"
                  ? evaluation.recommendations.recommended_bans
                  : evaluation.recommendations.recommended_picks
                )
                  .slice(0, 3)
                  .map((rec) => {
                    const isSqueeze = "is_pool_squeeze" in rec && rec.is_pool_squeeze;
                    return (
                      <button
                        key={rec.champion}
                        onClick={() => applyChampion(rec.champion)}
                        className="group flex flex-col justify-between gap-1.5 rounded border border-white/10 bg-[#090C12] p-2.5 text-left transition hover:border-[#009EE3] hover:bg-[#0D1829] active:scale-[0.985]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <ChampionSeal
                            name={rec.champion}
                            archetypes={champMap.get(rec.champion)?.archetypes}
                            size="xs"
                          />
                          <span className="shrink-0 font-mono text-[10px] font-semibold text-[#4ADE80] tabular-nums">
                            {Math.round(rec.win_rate * 100)}%
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-[#8F9BB0] line-clamp-2 group-hover:text-[#CBD5E1]">
                          {isSqueeze && (
                            <span className="mr-1 rounded bg-[#F5A524]/15 px-1 font-mono text-[9px] font-bold text-[#F5A524]">
                              SQUEEZE
                            </span>
                          )}
                          {rec.reason}
                        </p>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Fast Typographic Role-Filtered Champion Matrix (zero Riot images) */}
          <div className="pit-surface flex flex-1 flex-col rounded-lg p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {["ALL", "TOP", "JUNGLE", "MID", "BOT", "SUPPORT"].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRoleFilter(r)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[10px] font-semibold transition ${
                      roleFilter === r
                        ? "bg-[#009EE3] text-[#05111B]"
                        : "bg-white/[0.04] text-[#8F9BB0] hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    {r !== "ALL" && <PositionGlyph role={r} className="h-3 w-3" />}
                    {r === "SUPPORT" ? "SUP" : r === "JUNGLE" ? "JG" : r}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 min-w-[150px] sm:max-w-[200px]">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#5A667C]" />
                <input
                  value={champSearch}
                  onChange={(e) => setChampSearch(e.target.value)}
                  placeholder="Filter champion..."
                  className="w-full rounded border border-white/10 bg-[#090C12] py-1 pl-8 pr-2.5 text-xs text-white placeholder:text-[#5A667C] focus:border-[#009EE3] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid max-h-[218px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
              {filteredChampions.slice(0, 64).map((c) => {
                const isLocked = lockedAll.has(c.name.toLowerCase());
                const isUsed = currentUsed.has(c.name.toLowerCase());
                const disabled =
                  isUsed ||
                  (isLocked && (fearlessMode === "hard" || turn?.action_type === "pick")) ||
                  turn?.complete;
                const accent = archetypeAccent(c.archetypes);
                return (
                  <button
                    key={c.name}
                    disabled={disabled}
                    onClick={() => applyChampion(c.name)}
                    className={`flex items-center justify-between gap-1.5 rounded border px-2 py-1.5 text-left transition ${
                      disabled
                        ? "cursor-not-allowed border-white/[0.04] bg-[#090C12]/60 opacity-35"
                        : "border-white/[0.07] bg-[#090C12] hover:border-[#009EE3]/70 hover:bg-[#111A2B] active:scale-[0.98]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-xs border font-mono text-[9px] font-bold ${accent.border} ${accent.bg} ${accent.color}`}
                      >
                        {isLocked ? <Lock className="h-2.5 w-2.5 text-[#F5A524]" /> : championMonogram(c.name)}
                      </span>
                      <span
                        className={`truncate text-xs font-medium ${
                          isLocked ? "line-through text-[#5A667C]" : "text-[#E8EDF5]"
                        }`}
                      >
                        {c.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[9px] text-[#5A667C] tabular-nums">
                      {c.games_played}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pinned Fearless Vault Strip */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2.5">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-[#F5A524]">
                <Lock className="h-3 w-3" />
                Vault ({evaluation?.locked_champions.all.length ?? 0}):
              </span>
              {(evaluation?.locked_champions.all.length ?? 0) === 0 ? (
                <span className="text-[11px] text-[#5A667C]">
                  Lock G1 → G2 to seal played champions here.
                </span>
              ) : (
                evaluation!.locked_champions.all.map((ch) => (
                  <span
                    key={ch}
                    className="rounded border border-[#F5A524]/30 bg-[#F5A524]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#F5A524] line-through"
                  >
                    {ch}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RED SIDE (3 cols) */}
        <div className="pit-surface rounded-lg p-3.5 lg:col-span-3">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-mono text-[9px] text-[#5A667C]">
              OPEN: {evaluation?.open_roles.red.join("/") || "FULL"}
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-[#F87171]">
              {redTeamName}
            </span>
          </div>

          <div className="mb-2.5 grid grid-cols-5 gap-1">
            {[0, 1, 2, 3, 4].map((i) => {
              const ch = redBans[i];
              const active = turn?.side === "red" && turn?.action_type === "ban" && redBans.length === i;
              return (
                <button
                  key={i}
                  onClick={() => ch && setRedBans((p) => p.filter((_, idx) => idx !== i))}
                  title={ch ? `Undo ban: ${ch}` : `Red Ban ${i + 1}`}
                  className={`truncate rounded border py-1 text-center font-mono text-[10px] transition ${
                    ch
                      ? "border-[#E5484D]/50 bg-[#E5484D]/12 text-[#F87171] line-through"
                      : active
                      ? "border-[#E5484D] bg-[#E5484D]/15 text-[#F87171]"
                      : "border-white/[0.06] bg-[#090C12] text-[#5A667C]"
                  }`}
                >
                  {ch ? championMonogram(ch) : `R${i + 1}`}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <TacticalPickSlot
                key={i}
                champion={redPicks[i]}
                champMeta={redPicks[i] ? champMap.get(redPicks[i]) : undefined}
                slotLabel={`R${i + 1}`}
                side="red"
                isActive={turn?.side === "red" && turn?.action_type === "pick" && redPicks.length === i}
                onUndo={() => setRedPicks((p) => p.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>
        </div>
      </div>

      {/* COLLAPSIBLE BOTTOM INTEL DRAWER (keeps Draft Cockpit single-screen) */}
      <section className="pit-surface rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIntelTab((t) => (t === "squeeze" ? "closed" : "squeeze"))}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                intelTab === "squeeze"
                  ? "bg-[#F5A524]/20 text-[#F5A524]"
                  : "bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.08]"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-[#F5A524]" />
              Pool-Squeeze Alerts
              <span className="rounded bg-[#F5A524]/20 px-1.5 font-mono text-[10px] font-bold text-[#F5A524] tabular-nums">
                {allAlerts.length}
              </span>
            </button>

            <button
              onClick={() => setIntelTab((t) => (t === "empirical" ? "closed" : "empirical"))}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                intelTab === "empirical"
                  ? "bg-[#22C55E]/20 text-[#4ADE80]"
                  : "bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.08]"
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5 text-[#4ADE80]" />
              Matchups &amp; Synergies
              <span className="rounded bg-[#22C55E]/20 px-1.5 font-mono text-[10px] font-bold text-[#4ADE80] tabular-nums">
                {(evaluation?.empirical_insights?.lane_counters.length ?? 0) +
                  (evaluation?.empirical_insights?.duo_synergies.length ?? 0)}
              </span>
            </button>

            <button
              onClick={() => setIntelTab((t) => (t === "brief" ? "closed" : "brief"))}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                intelTab === "brief"
                  ? "bg-[#009EE3]/20 text-[#38BDF8]"
                  : "bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.08]"
              }`}
            >
              <Swords className="h-3.5 w-3.5 text-[#009EE3]" />
              How-to-Win Script ({evaluation?.how_to_win_brief.tactical_bullets.length ?? 0})
            </button>
          </div>

          <span className="font-mono text-[10px] text-[#5A667C]">
            {intelTab === "closed" ? "Click to expand live draft intelligence" : "Expanded"}
          </span>
        </div>

        <AnimatePresence>
          {intelTab !== "closed" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="border-t border-white/[0.06] bg-[#0B0F17] px-4 py-3.5"
            >
              {intelTab === "squeeze" ? (
                allAlerts.length === 0 ? (
                  <p className="text-xs text-[#8F9BB0]">
                    No active comfort-pool collapse yet. Lock prior games or apply Phase-1 bans to
                    expose opponent archetype pinch points.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {allAlerts.slice(0, 6).map((a, idx) => (
                      <div
                        key={idx}
                        className="rounded border border-white/[0.07] bg-[#0E131D] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            <span
                              className={a.side === "RED" ? "text-[#F87171]" : "text-[#38BDF8]"}
                            >
                              [{a.team}]
                            </span>{" "}
                            {a.headline}
                          </span>
                          <span className="font-mono text-[9px] font-bold text-[#F5A524]">
                            {a.severity}
                          </span>
                        </div>
                        <p className="mt-1 text-[#8F9BB0]">{a.detail}</p>
                      </div>
                    ))}
                  </div>
                )
              ) : intelTab === "empirical" ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8F9BB0]">
                      Empirical Lane Head-to-Head (1,697 GRID Games)
                    </div>
                    {(evaluation?.empirical_insights?.lane_counters.length ?? 0) === 0 ? (
                      <p className="text-xs text-[#5A667C]">
                        Draft opposing lane champions (e.g., MID vs MID or TOP vs TOP) to evaluate empirical pro lane win-rate deltas.
                      </p>
                    ) : (
                      evaluation!.empirical_insights!.lane_counters.map((m, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded border border-white/[0.07] bg-[#0E131D] px-3 py-2 text-xs tabular-nums"
                        >
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-[#8F9BB0]">
                              {m.role}
                            </span>
                            <span className="font-semibold text-[#38BDF8]">{m.blue_champion}</span>
                            <span className="text-[#5A667C]">vs</span>
                            <span className="font-semibold text-[#F87171]">{m.red_champion}</span>
                          </div>
                          <div className="font-mono text-[11px]">
                            <span
                              className={
                                m.delta_pct > 0
                                  ? "font-semibold text-[#38BDF8]"
                                  : m.delta_pct < 0
                                  ? "font-semibold text-[#F87171]"
                                  : "text-[#CBD5E1]"
                              }
                            >
                              {Math.round(m.blue_win_rate * 100)}% Blue ({m.delta_pct > 0 ? `+${m.delta_pct}%` : `${m.delta_pct}%`})
                            </span>
                            <span className="ml-1.5 text-[#5A667C]">n={m.games}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8F9BB0]">
                      Empirical 2v2 Duo Synergies (Lift Over Baseline)
                    </div>
                    {(evaluation?.empirical_insights?.duo_synergies.length ?? 0) === 0 ? (
                      <p className="text-xs text-[#5A667C]">
                        Lock 2+ champions on the same side to score empirical Mid+JG, Bot+Sup, and Top+JG synergy lift.
                      </p>
                    ) : (
                      evaluation!.empirical_insights!.duo_synergies.map((s, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded border border-white/[0.07] bg-[#0E131D] px-3 py-2 text-xs tabular-nums"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                s.side === "blue"
                                  ? "bg-[#009EE3]/15 text-[#38BDF8]"
                                  : "bg-[#E5484D]/15 text-[#F87171]"
                              }`}
                            >
                              {s.side}
                            </span>
                            <span className="font-semibold text-white">
                              {s.champions[0]} + {s.champions[1]}
                            </span>
                          </div>
                          <div className="font-mono text-[11px]">
                            <span
                              className={
                                s.lift_pct >= 0
                                  ? "font-semibold text-[#4ADE80]"
                                  : "font-semibold text-[#F87171]"
                              }
                            >
                              {Math.round(s.win_rate * 100)}% WR ({s.lift_pct >= 0 ? `+${s.lift_pct}%` : `${s.lift_pct}%`} lift)
                            </span>
                            <span className="ml-1.5 text-[#5A667C]">n={s.games}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
                  {(evaluation?.how_to_win_brief.tactical_bullets ?? []).map((b, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="font-mono text-[#009EE3]">0{i + 1}</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {opponentDossier && (
        <PrepSheetModal
          open={prepSheetOpen}
          onClose={() => setPrepSheetOpen(false)}
          ownTeamName={ownTeamName}
          dossier={opponentDossier}
          draftEval={evaluation}
          blueBans={blueBans}
          redBans={redBans}
          bluePicks={bluePicks}
          redPicks={redPicks}
        />
      )}
    </div>
  );
}
