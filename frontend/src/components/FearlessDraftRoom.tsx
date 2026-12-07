"use client";

import { useEffect, useMemo, useState } from "react";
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
  ChampionSummary,
  DraftEvaluation,
  FearlessDraftState,
  PriorGameDraft,
  TeamSummary,
} from "@/lib/api";
import { ChampionBadge } from "./ChampionBadge";

interface FearlessDraftRoomProps {
  teams: TeamSummary[];
  champions: ChampionSummary[];
  defaultBlueTeamId: string;
  defaultRedTeamId: string;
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
    if (action_type === "pick" && lockedAll.has(champName.toLowerCase())) return;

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
        setLastBotNote(
          `${res.action.slot_code} (${res.action.champion}): ${res.action.reason}`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCommitGameToNext = () => {
    if (gameNumber >= 5) return;
    const updatedPrior: PriorGameDraft[] = [
      ...priorGames.filter((g) => g.game_number !== gameNumber),
      {
        game_number: gameNumber,
        blue_picks: bluePicks,
        red_picks: redPicks,
      },
    ];
    setPriorGames(updatedPrior);
    setGameNumber((g) => Math.min(5, g + 1));
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
    setLastBotNote(`Locked ${bluePicks.length + redPicks.length} champions into Fearless Pool for Game ${gameNumber + 1}.`);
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
    ...(evaluation?.pool_squeeze_alerts.red ?? []).map((a) => ({ ...a, side: "RED", team: redTeamName })),
    ...(evaluation?.pool_squeeze_alerts.blue ?? []).map((a) => ({ ...a, side: "BLUE", team: blueTeamName })),
  ];

  return (
    <div className="space-y-5">
      {/* Series Header: Team Matchup, Game 1-5 Tabs, Hard/Soft Fearless Toggle */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0E1525] p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            <select
              value={blueTeamId}
              onChange={(e) => setBlueTeamId(e.target.value)}
              className="rounded-lg border border-sky-500/40 bg-[#0A1222] px-3 py-1.5 text-xs font-semibold text-sky-100 focus:outline-none"
            >
              {teams.map((t) => (
                <option key={t.team_id} value={t.team_id}>
                  BLUE: {t.name} ({t.region})
                </option>
              ))}
            </select>
          </div>
          <span className="text-xs font-bold text-slate-500">VS</span>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <select
              value={redTeamId}
              onChange={(e) => setRedTeamId(e.target.value)}
              className="rounded-lg border border-rose-500/40 bg-[#1B0D16] px-3 py-1.5 text-xs font-semibold text-rose-100 focus:outline-none"
            >
              {teams.map((t) => (
                <option key={t.team_id} value={t.team_id}>
                  RED: {t.name} ({t.region})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-700 bg-[#080D18] p-0.5">
            {[1, 2, 3, 4, 5].map((g) => (
              <button
                key={g}
                onClick={() => setGameNumber(g)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                  gameNumber === g
                    ? "bg-[#00AEEF] text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                G{g}
              </button>
            ))}
          </div>

          <button
            onClick={() => setFearlessMode((m) => (m === "hard" ? "soft" : "hard"))}
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200"
          >
            {fearlessMode === "hard" ? "Hard Fearless (Both Locked)" : "Soft Fearless (Self Locked)"}
          </button>

          <button
            onClick={handleAutoStep}
            disabled={busy || evaluation?.turn.complete}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00AEEF] px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-[#33C1F5] disabled:opacity-40"
          >
            <Bot className="h-3.5 w-3.5" />
            Auto-Step ({evaluation?.turn.slot_code ?? "..."})
          </button>

          <button
            onClick={handleCommitGameToNext}
            disabled={bluePicks.length === 0 && redPicks.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            Lock G{gameNumber} → G{Math.min(5, gameNumber + 1)} <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={handleResetGame}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
            title="Clear current game picks & bans"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={handleResetSeries}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-300"
          >
            Reset Bo5
          </button>
        </div>
      </div>

      {/* Fearless Lockout Strip */}
      <div className="rounded-xl border border-amber-500/25 bg-[#12121A] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <Lock className="h-3.5 w-3.5" />
            Fearless Series Lockout Pool (Games 1–{Math.max(1, gameNumber - 1)}):{" "}
            <span className="font-mono">{evaluation?.locked_champions.all.length ?? 0} locked</span>
          </div>
          {lastBotNote && <div className="text-[11px] text-[#6CD4FF]">{lastBotNote}</div>}
        </div>
        {(evaluation?.locked_champions.all.length ?? 0) > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {evaluation!.locked_champions.all.map((ch) => (
              <span
                key={ch}
                className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200 line-through"
              >
                {ch}
              </span>
            ))}
          </div>
        ) : (
          <div className="mt-1 text-[11px] text-slate-500">
            No champions locked yet. Draft Game 1 picks and click &ldquo;Lock G1 → G2&rdquo; to trigger
            Fearless lockouts and Pool-Squeeze detection.
          </div>
        )}
      </div>

      {/* Live Win-Rate Impact Meter + Waterfall */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold">
          <span className="text-sky-300 tabular-nums">
            {blueTeamName} (BLUE) — {bluePct}%
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {evaluation?.turn.complete
              ? "DRAFT COMPLETE"
              : `ON CLOCK: ${evaluation?.turn.side.toUpperCase()} ${evaluation?.turn.action_type.toUpperCase()} (${evaluation?.turn.slot_code})`}
          </span>
          <span className="text-rose-300 tabular-nums">
            {redPct}% — (RED) {redTeamName}
          </span>
        </div>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className="bg-gradient-to-r from-sky-500 to-[#00AEEF] transition-all duration-300"
            style={{ width: `${bluePct}%` }}
          />
          <div
            className="bg-gradient-to-l from-rose-500 to-rose-400 transition-all duration-300"
            style={{ width: `${redPct}%` }}
          />
        </div>
        {evaluation?.win_probability.waterfall && (
          <div className="mt-3 flex flex-wrap gap-2">
            {evaluation.win_probability.waterfall.map((w) => (
              <div
                key={w.factor}
                title={w.detail}
                className="rounded-md border border-slate-800 bg-[#080D18] px-2.5 py-1 text-[11px] tabular-nums"
              >
                <span className="text-slate-400">{w.factor}: </span>
                <span
                  className={`font-mono font-semibold ${
                    w.delta_pct > 0
                      ? "text-sky-300"
                      : w.delta_pct < 0
                      ? "text-rose-300"
                      : "text-slate-300"
                  }`}
                >
                  {w.delta_pct > 0 ? `+${w.delta_pct}%` : `${w.delta_pct}%`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main 12-Col Draft Board: Blue (3) | Champ Selector (5) | Red (3) -> wait 3/5/4 or 3/5/4 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Blue Side Column */}
        <div className="rounded-xl border border-sky-500/30 bg-[#0B1426] p-4 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              {blueTeamName}
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              Open: {evaluation?.open_roles.blue.join("/") || "None"}
            </span>
          </div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                onClick={() => blueBans[i] && setBlueBans((p) => p.filter((_, idx) => idx !== i))}
                className="cursor-pointer rounded border border-rose-500/30 bg-rose-950/20 px-2 py-1 text-[11px] text-rose-200"
                title="Click to undo ban"
              >
                {blueBans[i] ? `✕ ${blueBans[i]}` : `B-Ban ${i + 1}`}
              </div>
            ))}
          </div>
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                onClick={() => bluePicks[i] && setBluePicks((p) => p.filter((_, idx) => idx !== i))}
                className={`flex items-center justify-between rounded-lg border px-3 py-2 cursor-pointer ${
                  bluePicks[i]
                    ? "border-sky-500/40 bg-[#0F1E38]"
                    : "border-dashed border-slate-800 bg-[#080F1E]"
                }`}
                title={bluePicks[i] ? "Click to remove pick" : undefined}
              >
                {bluePicks[i] ? (
                  <ChampionBadge name={bluePicks[i]} size="sm" subtitle={`B${i + 1}`} />
                ) : (
                  <span className="text-xs text-slate-600">Blue Pick B{i + 1}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Center: Searchable Champion Grid + Live Recommendations */}
        <div className="space-y-4 lg:col-span-6">
          {/* Smart Recommendations Strip */}
          {evaluation && !evaluation.turn.complete && (
            <div className="rounded-xl border border-[#00AEEF]/35 bg-[#0E182B] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  {evaluation.turn.action_type === "ban" ? (
                    <ShieldBan className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[#00AEEF]" />
                  )}
                  Recommended {evaluation.turn.action_type === "ban" ? "Bans" : "Picks"} for{" "}
                  {evaluation.recommendations.for_team} ({evaluation.turn.slot_code})
                </div>
                <span className="font-mono text-[10px] text-slate-400">Click to apply</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(evaluation.turn.action_type === "ban"
                  ? evaluation.recommendations.recommended_bans
                  : evaluation.recommendations.recommended_picks
                )
                  .slice(0, 4)
                  .map((rec) => (
                    <button
                      key={rec.champion}
                      onClick={() => applyChampion(rec.champion)}
                      className="flex flex-col gap-1 rounded-lg border border-slate-700/80 bg-[#080E1B] p-2.5 text-left transition hover:border-[#00AEEF]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <ChampionBadge name={rec.champion} size="sm" />
                        <span className="font-mono text-[10px] text-emerald-300 tabular-nums">
                          {Math.round(rec.win_rate * 100)}% WR (n={rec.sample_games})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2">{rec.reason}</p>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Champion Picker */}
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  value={champSearch}
                  onChange={(e) => setChampSearch(e.target.value)}
                  placeholder="Search champion..."
                  className="w-full rounded-lg border border-slate-700 bg-[#080D18] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00AEEF] focus:outline-none"
                />
              </div>
              <div className="flex gap-1">
                {["ALL", "TOP", "JUNGLE", "MID", "BOT", "SUPPORT"].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRoleFilter(r)}
                    className={`rounded px-2 py-1 text-[10px] font-semibold ${
                      roleFilter === r
                        ? "bg-[#00AEEF] text-slate-950"
                        : "bg-slate-900 text-slate-400 hover:text-white"
                    }`}
                  >
                    {r === "SUPPORT" ? "SUP" : r === "JUNGLE" ? "JG" : r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid max-h-[270px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
              {filteredChampions.slice(0, 60).map((c) => {
                const isLocked = lockedAll.has(c.name.toLowerCase());
                const isUsed = currentUsed.has(c.name.toLowerCase());
                const disabled =
                  isUsed || (isLocked && evaluation?.turn.action_type === "pick") || evaluation?.turn.complete;
                return (
                  <button
                    key={c.name}
                    disabled={disabled}
                    onClick={() => applyChampion(c.name)}
                    className={`rounded-lg border px-2 py-1.5 text-left transition ${
                      disabled
                        ? "cursor-not-allowed border-slate-800/50 bg-[#080C15] opacity-40"
                        : "border-slate-800 bg-[#0A101E] hover:border-[#00AEEF]/70"
                    }`}
                  >
                    <ChampionBadge
                      name={c.name}
                      size="sm"
                      locked={isLocked}
                      subtitle={`${c.roles.slice(0, 2).join("/")} · ${c.games_played}g`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Red Side Column */}
        <div className="rounded-xl border border-rose-500/30 bg-[#180D16] p-4 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-400">
              {redTeamName}
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              Open: {evaluation?.open_roles.red.join("/") || "None"}
            </span>
          </div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                onClick={() => redBans[i] && setRedBans((p) => p.filter((_, idx) => idx !== i))}
                className="cursor-pointer rounded border border-rose-500/30 bg-rose-950/30 px-2 py-1 text-[11px] text-rose-200"
                title="Click to undo ban"
              >
                {redBans[i] ? `✕ ${redBans[i]}` : `R-Ban ${i + 1}`}
              </div>
            ))}
          </div>
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                onClick={() => redPicks[i] && setRedPicks((p) => p.filter((_, idx) => idx !== i))}
                className={`flex items-center justify-between rounded-lg border px-3 py-2 cursor-pointer ${
                  redPicks[i]
                    ? "border-rose-500/40 bg-[#2A1423]"
                    : "border-dashed border-slate-800 bg-[#120A12]"
                }`}
                title={redPicks[i] ? "Click to remove pick" : undefined}
              >
                {redPicks[i] ? (
                  <ChampionBadge name={redPicks[i]} size="sm" subtitle={`R${i + 1}`} />
                ) : (
                  <span className="text-xs text-slate-600">Red Pick R{i + 1}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom 2-Col Intelligence Row: Pool-Squeeze Alerts + How-to-Win Game Plan */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-amber-500/30 bg-[#0E1525] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Fearless Pool-Squeeze &amp; Archetype Collapse Alerts
          </div>
          {allAlerts.length === 0 ? (
            <p className="text-xs text-slate-400">
              No active comfort-pool collapse yet. Add bans or lock prior games into Game 2–5 to surface
              archetype pinch points.
            </p>
          ) : (
            <div className="space-y-2.5">
              {allAlerts.slice(0, 5).map((a, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-amber-500/25 bg-[#090E1A] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      [{a.side} · {a.team}] {a.headline}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        a.severity === "CRITICAL"
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-amber-500/20 text-amber-200"
                      }`}
                    >
                      {a.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{a.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Swords className="h-4 w-4 text-[#00AEEF]" />
            Live &ldquo;How to Win&rdquo; Brief vs. {evaluation?.how_to_win_brief.opponent_name ?? redTeamName}
          </div>
          <ul className="space-y-2 text-xs text-slate-300">
            {(evaluation?.how_to_win_brief.tactical_bullets ?? []).map((b, i) => (
              <li
                key={i}
                className="rounded-lg border border-slate-800/80 bg-[#090E1A] px-3 py-2"
              >
                {b}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
