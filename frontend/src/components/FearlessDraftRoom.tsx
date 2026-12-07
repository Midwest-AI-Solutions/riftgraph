"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Lock,
  RotateCcw,
  Search,
  ShieldBan,
  Sparkles,
  Swords,
} from "lucide-react";
import {
  api,
  championIconUrl,
  championSplashUrl,
  ChampionSummary,
  DraftEvaluation,
  FearlessDraftState,
  PriorGameDraft,
  TeamSummary,
} from "@/lib/api";
import { ChampionBadge } from "./ChampionBadge";
import { HextechSectionHeader, RoleGlyph } from "./HextechPrimitives";

interface FearlessDraftRoomProps {
  teams: TeamSummary[];
  champions: ChampionSummary[];
  defaultBlueTeamId: string;
  defaultRedTeamId: string;
}

function BroadcastPickSlot({
  champion,
  slotLabel,
  side,
  isActive,
  onUndo,
}: {
  champion?: string;
  slotLabel: string;
  side: "blue" | "red";
  isActive: boolean;
  onUndo: () => void;
}) {
  const accentBorder =
    side === "blue"
      ? isActive
        ? "border-[#0AC8B9] shadow-[0_0_20px_-6px_rgba(10,200,185,0.75)]"
        : champion
        ? "border-[#0AC8B9]/70"
        : "border-[#785A28]/45"
      : isActive
      ? "border-[#E84057] shadow-[0_0_20px_-6px_rgba(232,64,87,0.75)]"
      : champion
      ? "border-[#E84057]/70"
      : "border-[#785A28]/45";

  return (
    <div
      onClick={() => champion && onUndo()}
      title={champion ? "Click to undo pick" : undefined}
      className={`relative h-[66px] overflow-hidden border transition-colors ${accentBorder} ${
        champion ? "cursor-pointer" : ""
      } bg-[#040C17]`}
    >
      <AnimatePresence mode="wait">
        {champion ? (
          <motion.div
            key={champion}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", duration: 0.34, bounce: 0.14 }}
            className="relative flex h-full w-full items-center"
          >
            {/* Full horizontal Riot Champion Splash Backdrop */}
            <div
              className="pointer-events-none absolute inset-0 bg-cover bg-[center_20%]"
              style={{ backgroundImage: `url(${championSplashUrl(champion)})` }}
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  side === "blue"
                    ? "linear-gradient(90deg, rgba(1,10,19,0.92) 0%, rgba(4,20,36,0.58) 55%, rgba(1,10,19,0.25) 100%)"
                    : "linear-gradient(270deg, rgba(1,10,19,0.92) 0%, rgba(36,6,14,0.58) 55%, rgba(1,10,19,0.25) 100%)",
              }}
            />
            {/* Lock-in metallic glint sweep */}
            <div className="animate-hex-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#F0E6D2]/40 to-transparent" />

            <div
              className={`relative z-10 flex w-full items-center justify-between px-3.5 ${
                side === "red" ? "flex-row-reverse text-right" : ""
              }`}
            >
              <div>
                <div
                  className={`font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${
                    side === "blue" ? "text-[#0AC8B9]" : "text-[#FF8C9C]"
                  }`}
                >
                  {slotLabel} · LOCKED
                </div>
                <div className="font-display text-sm font-bold uppercase tracking-[0.1em] text-[#F0E6D2] drop-shadow">
                  {champion}
                </div>
              </div>
              <div
                className={`h-2 w-2 rotate-45 ${
                  side === "blue" ? "bg-[#0AC8B9]" : "bg-[#E84057]"
                }`}
              />
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`flex h-full w-full items-center justify-between px-3.5 ${
              side === "red" ? "flex-row-reverse text-right" : ""
            }`}
          >
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#785A28]">
                {slotLabel}
              </div>
              <div
                className={`font-display text-xs uppercase tracking-[0.12em] ${
                  isActive
                    ? side === "blue"
                      ? "text-[#0AC8B9] animate-hex-pulse"
                      : "text-[#FF8C9C] animate-hex-pulse"
                    : "text-[#A09B8C]/45"
                }`}
              >
                {isActive ? "Selecting..." : "Awaiting Pick"}
              </div>
            </div>
            {isActive && (
              <span
                className={`h-2.5 w-2.5 rotate-45 border ${
                  side === "blue"
                    ? "border-[#0AC8B9] bg-[#0AC8B9]/30"
                    : "border-[#E84057] bg-[#E84057]/30"
                } animate-hex-pulse`}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BroadcastBanBox({
  champion,
  label,
  isActive,
  onUndo,
}: {
  champion?: string;
  label: string;
  isActive: boolean;
  onUndo: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => champion && onUndo()}
      title={champion ? `Undo ban: ${champion}` : label}
      className={`relative h-10 w-10 overflow-hidden border transition ${
        champion
          ? "border-[#E84057]/80 bg-[#1B080D]"
          : isActive
          ? "border-[#C8AA6E] bg-[#16120B] animate-hex-pulse"
          : "border-[#785A28]/45 bg-[#040B14]"
      }`}
    >
      {champion ? (
        <motion.div
          key={champion}
          initial={{ scale: 1.15, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="relative h-full w-full"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={championIconUrl(champion)}
            alt={champion}
            className="h-full w-full object-cover grayscale opacity-75"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#3A0A12]/45">
            <span className="h-[2px] w-[145%] rotate-45 bg-[#E84057] shadow-[0_0_6px_#E84057]" />
          </div>
        </motion.div>
      ) : (
        <span className="font-mono text-[9px] text-[#785A28]">{label}</span>
      )}
    </button>
  );
}

export function FearlessDraftRoom({
  teams,
  champions,
  defaultBlueTeamId,
  defaultRedTeamId,
}: FearlessDraftRoomProps) {
  const [blueTeamId, setBlueTeamId] = useState(defaultBlueTeamId);
  const [redTeamId, setRedTeamId] = useState(defaultRedTeamId);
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
  const [lastBotNote, setLastBotNote] = useState<string | null>(null);

  useEffect(() => {
    setBlueTeamId(defaultBlueTeamId);
    setRedTeamId(defaultRedTeamId);
  }, [defaultBlueTeamId, defaultRedTeamId]);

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

  const applyChampion = (champName: string) => {
    if (!evaluation || evaluation.turn.complete) return;
    const { side, action_type } = evaluation.turn;
    if (currentUsed.has(champName.toLowerCase())) return;
    if (lockedAll.has(champName.toLowerCase()) && (fearlessMode === "hard" || action_type === "pick")) return;

    if (side === "blue" && action_type === "ban") setBlueBans((p) => [...p, champName]);
    else if (side === "red" && action_type === "ban") setRedBans((p) => [...p, champName]);
    else if (side === "blue" && action_type === "pick") setBluePicks((p) => [...p, champName]);
    else if (side === "red" && action_type === "pick") setRedPicks((p) => [...p, champName]);
  };

  const handleAutoStep = async () => {
    if (!evaluation || evaluation.turn.complete) return;
    setBusy(true);
    try {
      const res = await api.simulateOpponent(draftState);
      if (res.action?.champion) {
        applyChampion(res.action.champion);
        setLastBotNote(`${res.action.slot_code} (${res.action.champion}): ${res.action.reason}`);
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
    setLastBotNote(
      `Sealed ${bluePicks.length + redPicks.length} champions into the Fearless Vault for Game ${gameNumber + 1}.`
    );
  };

  const handleResetGame = () => {
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
    setLastBotNote(null);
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

  const turn = evaluation?.turn;

  return (
    <div className="space-y-5">
      {/* BROADCAST SERIES BAR */}
      <div className="hex-panel p-4">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between">
          {/* Team Selectors */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rotate-45 bg-[#0AC8B9]" />
              <select
                value={blueTeamId}
                onChange={(e) => setBlueTeamId(e.target.value)}
                className="border border-[#0AC8B9]/55 bg-[#041422] px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider text-[#F0E6D2] focus:border-[#0AC8B9] focus:outline-none"
              >
                {teams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    BLUE · {t.name} ({t.region})
                  </option>
                ))}
              </select>
            </div>
            <span className="font-display text-xs font-bold tracking-[0.2em] text-[#C8AA6E]">VS</span>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rotate-45 bg-[#E84057]" />
              <select
                value={redTeamId}
                onChange={(e) => setRedTeamId(e.target.value)}
                className="border border-[#E84057]/55 bg-[#1B0910] px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider text-[#F0E6D2] focus:border-[#E84057] focus:outline-none"
              >
                {teams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    RED · {t.name} ({t.region})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Series Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex border border-[#785A28]/60 bg-[#010A13] p-0.5">
              {[1, 2, 3, 4, 5].map((g) => (
                <button
                  key={g}
                  onClick={() => setGameNumber(g)}
                  className={`relative px-2.5 py-1 font-mono text-xs font-bold tabular-nums transition ${
                    gameNumber === g ? "text-[#010A13]" : "text-[#A09B8C] hover:text-[#F0E6D2]"
                  }`}
                >
                  {gameNumber === g && (
                    <motion.span
                      layoutId="fearless-game-pill"
                      transition={{ type: "spring", duration: 0.28, bounce: 0.14 }}
                      className="absolute inset-0 bg-[#C8AA6E]"
                    />
                  )}
                  <span className="relative z-10">G{g}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setFearlessMode((m) => (m === "hard" ? "soft" : "hard"))}
              className="border border-[#C8AA6E]/60 bg-[#241B0A]/70 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#C8AA6E] hover:bg-[#3A2B10]"
            >
              {fearlessMode === "hard" ? "Hard Fearless" : "Soft Fearless"}
            </button>

            <button
              onClick={handleAutoStep}
              disabled={busy || turn?.complete}
              className="hex-btn-primary hex-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-1.5 font-display text-[11px] font-bold uppercase tracking-[0.12em] disabled:opacity-40"
            >
              <Bot className="h-3.5 w-3.5 text-[#0AC8B9]" />
              Auto-Step ({turn?.slot_code ?? "..."})
            </button>

            <button
              onClick={handleCommitGameToNext}
              disabled={bluePicks.length === 0 && redPicks.length === 0}
              className="hex-btn-gold inline-flex items-center gap-1 px-3 py-1.5 font-display text-[11px] font-bold uppercase tracking-[0.1em] disabled:opacity-35"
            >
              Lock G{gameNumber} → G{Math.min(5, gameNumber + 1)}{" "}
              <ArrowRight className="h-3.5 w-3.5 text-[#C8AA6E]" />
            </button>

            <button
              onClick={handleResetGame}
              className="border border-[#785A28]/50 bg-[#06101D] p-1.5 text-[#A09B8C] hover:border-[#C8AA6E] hover:text-[#F0E6D2]"
              title="Reset current game"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={handleResetSeries}
              className="border border-[#785A28]/50 bg-[#06101D] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#A09B8C] hover:border-[#E84057] hover:text-[#FF8C9C]"
            >
              Reset Bo5
            </button>
          </div>
        </div>

        {/* LIVE WIN-PROBABILITY BROADCAST TUG-OF-WAR */}
        <div className="mt-4 border-t border-[#785A28]/45 pt-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-[0.12em] text-[#0AC8B9] tabular-nums">
              {blueTeamName} · {bluePct}%
            </span>
            <span className="border border-[#C8AA6E]/55 bg-[#010A13] px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F0E6D2]">
              {turn?.complete
                ? "CHAMPION SELECT LOCKED"
                : `ON CLOCK: ${turn?.side.toUpperCase()} ${turn?.action_type.toUpperCase()} (${turn?.slot_code})`}
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-[0.12em] text-[#E84057] tabular-nums">
              {redPct}% · {redTeamName}
            </span>
          </div>

          <div className="relative flex h-3 w-full overflow-hidden border border-[#785A28]/60 bg-[#010A13]">
            <motion.div
              animate={{ width: `${bluePct}%` }}
              transition={{ type: "spring", duration: 0.45, bounce: 0.1 }}
              className="h-full bg-gradient-to-r from-[#035E6B] via-[#0AC8B9] to-[#6FF5E9]"
            />
            <motion.div
              animate={{ width: `${redPct}%` }}
              transition={{ type: "spring", duration: 0.45, bounce: 0.1 }}
              className="h-full bg-gradient-to-l from-[#7A1C29] via-[#E84057] to-[#FF7B8E]"
            />
            <div className="pointer-events-none absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-[#F0E6D2]/75" />
          </div>

          {evaluation?.win_probability.waterfall && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {evaluation.win_probability.waterfall.map((w) => (
                <div
                  key={w.factor}
                  title={w.detail}
                  className="border border-[#785A28]/45 bg-[#010A13]/85 px-2.5 py-1 font-mono text-[10px] tabular-nums"
                >
                  <span className="text-[#A09B8C]">{w.factor}: </span>
                  <span
                    className={`font-bold ${
                      w.delta_pct > 0
                        ? "text-[#0AC8B9]"
                        : w.delta_pct < 0
                        ? "text-[#FF8C9C]"
                        : "text-[#C8AA6E]"
                    }`}
                  >
                    {w.delta_pct > 0 ? `+${w.delta_pct}%` : `${w.delta_pct}%`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* FEARLESS SERIES VAULT (LOCKED CHAMPIONS) */}
      <div className="border border-[#785A28]/60 bg-[#0B0F17]/95 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8AA6E]">
            <Lock className="h-3.5 w-3.5" />
            Fearless Vault · Games 1–{Math.max(1, gameNumber - 1)} Locked:{" "}
            <span className="text-[#F0E6D2]">{evaluation?.locked_champions.all.length ?? 0}</span>
          </div>
          {lastBotNote && <div className="font-mono text-[11px] text-[#0AC8B9]">{lastBotNote}</div>}
        </div>
        {(evaluation?.locked_champions.all.length ?? 0) > 0 ? (
          <motion.div layout className="mt-2.5 flex flex-wrap gap-1.5">
            <AnimatePresence>
              {evaluation!.locked_champions.all.map((ch) => (
                <motion.span
                  key={ch}
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  className="inline-flex items-center gap-1.5 border border-[#785A28]/70 bg-[#1B1408] px-2 py-0.5 font-mono text-[11px] text-[#C8AA6E] line-through"
                >
                  <Lock className="h-2.5 w-2.5" />
                  {ch}
                </motion.span>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="mt-1 text-xs text-[#A09B8C]/75">
            Draft Game 1 picks and click <span className="text-[#C8AA6E]">Lock G1 → G2</span> to
            seal champions into the Fearless Vault and trigger Pool-Squeeze detection.
          </div>
        )}
      </div>

      {/* MAIN 12-COL BROADCAST CHAMPION SELECT BOARD */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* BLUE SIDE (3) */}
        <div className="hex-panel p-3.5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between border-b border-[#0AC8B9]/40 pb-2">
            <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#0AC8B9]">
              {blueTeamName}
            </span>
            <span className="font-mono text-[9px] uppercase text-[#A09B8C]">
              OPEN: {evaluation?.open_roles.blue.join("/") || "FULL"}
            </span>
          </div>

          <div className="mb-3 flex justify-between gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <BroadcastBanBox
                key={i}
                champion={blueBans[i]}
                label={`BB${i + 1}`}
                isActive={turn?.side === "blue" && turn?.action_type === "ban" && blueBans.length === i}
                onUndo={() => setBlueBans((p) => p.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>

          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <BroadcastPickSlot
                key={i}
                champion={bluePicks[i]}
                slotLabel={`B${i + 1}`}
                side="blue"
                isActive={turn?.side === "blue" && turn?.action_type === "pick" && bluePicks.length === i}
                onUndo={() => setBluePicks((p) => p.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>
        </div>

        {/* CENTER: COACH RECOMMENDATIONS + LOL PORTRAIT GRID (6) */}
        <div className="space-y-4 lg:col-span-6">
          {evaluation && !turn?.complete && (
            <div className="hex-panel p-4">
              <div className="mb-3 flex items-center justify-between border-b border-[#785A28]/45 pb-2">
                <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.12em] text-[#F0E6D2]">
                  {turn?.action_type === "ban" ? (
                    <ShieldBan className="h-4 w-4 text-[#E84057]" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[#0AC8B9]" />
                  )}
                  Recommended {turn?.action_type === "ban" ? "Bans" : "Picks"} ·{" "}
                  {evaluation.recommendations.for_team} ({turn?.slot_code})
                </div>
                <span className="font-mono text-[10px] uppercase text-[#C8AA6E]">Click to Lock</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(turn?.action_type === "ban"
                  ? evaluation.recommendations.recommended_bans
                  : evaluation.recommendations.recommended_picks
                )
                  .slice(0, 4)
                  .map((rec) => (
                    <button
                      key={rec.champion}
                      onClick={() => applyChampion(rec.champion)}
                      className="group flex flex-col gap-1 border border-[#785A28]/55 bg-[#040D19] p-2.5 text-left transition hover:border-[#0AC8B9] hover:bg-[#081A2E] active:scale-[0.985]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <ChampionBadge name={rec.champion} size="sm" />
                        <span className="font-mono text-[10px] font-bold text-[#0AC8B9] tabular-nums">
                          {Math.round(rec.win_rate * 100)}% (n={rec.sample_games})
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A09B8C] line-clamp-2 group-hover:text-[#F0E6D2]">
                        {rec.reason}
                      </p>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Authentic League Champion Select Portrait Grid */}
          <div className="hex-panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {["ALL", "TOP", "JUNGLE", "MID", "BOT", "SUPPORT"].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRoleFilter(r)}
                    className={`inline-flex items-center gap-1 border px-2 py-1 font-mono text-[10px] font-bold uppercase transition ${
                      roleFilter === r
                        ? "border-[#C8AA6E] bg-[#C8AA6E]/20 text-[#F0E6D2]"
                        : "border-[#785A28]/40 bg-[#040C17] text-[#A09B8C] hover:border-[#C8AA6E]/60 hover:text-[#F0E6D2]"
                    }`}
                  >
                    {r !== "ALL" && <RoleGlyph role={r} className="h-3 w-3" />}
                    {r === "SUPPORT" ? "SUP" : r === "JUNGLE" ? "JG" : r}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[160px] flex-1 sm:max-w-[210px]">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#785A28]" />
                <input
                  value={champSearch}
                  onChange={(e) => setChampSearch(e.target.value)}
                  placeholder="SEARCH CHAMPION..."
                  className="w-full border border-[#785A28]/60 bg-[#010A13] py-1.5 pl-8 pr-3 font-mono text-[11px] text-[#F0E6D2] placeholder:text-[#785A28] focus:border-[#C8AA6E] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid max-h-[280px] grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
              {filteredChampions.slice(0, 72).map((c) => {
                const isLocked = lockedAll.has(c.name.toLowerCase());
                const isUsed = currentUsed.has(c.name.toLowerCase());
                const disabled =
                  isUsed ||
                  (isLocked && (fearlessMode === "hard" || turn?.action_type === "pick")) ||
                  turn?.complete;
                return (
                  <button
                    key={c.name}
                    disabled={disabled}
                    onClick={() => applyChampion(c.name)}
                    className={`group flex flex-col items-center gap-1 border p-1.5 transition ${
                      disabled
                        ? "cursor-not-allowed border-[#463714]/40 bg-[#030811] opacity-35 grayscale"
                        : "border-[#785A28]/45 bg-[#040D19] hover:border-[#C8AA6E] hover:bg-[#0B1D36] active:scale-[0.96]"
                    }`}
                  >
                    <div className="relative h-11 w-11 overflow-hidden border border-[#785A28]/70 bg-[#010A13] group-hover:border-[#0AC8B9]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={championIconUrl(c.name)}
                        alt={c.name}
                        className="h-full w-full scale-[1.08] object-cover transition-transform duration-150 group-hover:scale-[1.15]"
                      />
                      {isLocked && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#010A13]/65">
                          <Lock className="h-4 w-4 text-[#C8AA6E]" />
                        </div>
                      )}
                    </div>
                    <span className="w-full truncate text-center text-[10px] font-medium text-[#D6CEBE] group-hover:text-[#F0E6D2]">
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RED SIDE (3) */}
        <div className="hex-panel p-3.5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between border-b border-[#E84057]/40 pb-2">
            <span className="font-mono text-[9px] uppercase text-[#A09B8C]">
              OPEN: {evaluation?.open_roles.red.join("/") || "FULL"}
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#E84057]">
              {redTeamName}
            </span>
          </div>

          <div className="mb-3 flex justify-between gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <BroadcastBanBox
                key={i}
                champion={redBans[i]}
                label={`RB${i + 1}`}
                isActive={turn?.side === "red" && turn?.action_type === "ban" && redBans.length === i}
                onUndo={() => setRedBans((p) => p.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>

          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <BroadcastPickSlot
                key={i}
                champion={redPicks[i]}
                slotLabel={`R${i + 1}`}
                side="red"
                isActive={turn?.side === "red" && turn?.action_type === "pick" && redPicks.length === i}
                onUndo={() => setRedPicks((p) => p.filter((_, idx) => idx !== i))}
              />
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM WAR-ROOM INTELLIGENCE: POOL-SQUEEZE ALERTS + HOW-TO-WIN BRIEF */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="hex-panel p-5">
          <HextechSectionHeader
            eyebrow="Multi-Hop Ontology Detection"
            title="Fearless Pool-Squeeze & Archetype Collapse"
            right={<AlertTriangle className="h-4 w-4 text-[#C8AA6E]" />}
          />
          {allAlerts.length === 0 ? (
            <p className="text-xs text-[#A09B8C]">
              No active comfort-pool collapse yet. Lock Game 1 picks or apply Phase-1 bans to expose
              opponent archetype pinch points.
            </p>
          ) : (
            <div className="divide-y divide-[#785A28]/35">
              {allAlerts.slice(0, 5).map((a, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F0E6D2]">
                      <span
                        className={
                          a.side === "RED" ? "text-[#FF8C9C]" : "text-[#0AC8B9]"
                        }
                      >
                        [{a.side} · {a.team}]
                      </span>{" "}
                      {a.headline}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        a.severity === "CRITICAL"
                          ? "border-[#E84057] bg-[#E84057]/15 text-[#FF8C9C]"
                          : "border-[#C8AA6E] bg-[#C8AA6E]/15 text-[#F0E6D2]"
                      }`}
                    >
                      {a.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#A09B8C]">{a.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hex-panel p-5">
          <HextechSectionHeader
            eyebrow="00:00 – 14:00 Execution Script"
            title={`How To Win vs. ${evaluation?.how_to_win_brief.opponent_name ?? redTeamName}`}
            right={<Swords className="h-4 w-4 text-[#0AC8B9]" />}
          />
          <ul className="divide-y divide-[#785A28]/30 text-xs text-[#D6CEBE]">
            {(evaluation?.how_to_win_brief.tactical_bullets ?? []).map((b, i) => (
              <li key={i} className="py-2.5 first:pt-0 last:pb-0">
                <span className="mr-2 font-mono text-[#C8AA6E]">0{i + 1}</span>
                {b}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
