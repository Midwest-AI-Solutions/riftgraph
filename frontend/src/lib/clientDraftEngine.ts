/**
 * Client-side TypeScript Fearless Draft evaluator for static/hosted demo mode
 * (mirrors backend/draft/predictor.py using aggregate demo-snapshot.json when FastAPI is offline).
 */

import type {
  ChampionSummary,
  DraftEvaluation,
  FearlessDraftState,
  PoolSqueezeAlert,
  TeamDossier,
} from "./api";

export interface DemoSnapshot {
  snapshot_version: string;
  health: {
    status: string;
    cloud9_team_id: string;
    gemini_configured: boolean;
    vlm_provider?: string;
    gemini_clip_model: string;
    db_stats: Record<string, number>;
  };
  teams: {
    team_id: string;
    name: string;
    region: string;
    series_count: number;
    games_played: number;
    wins: number;
    win_rate: number;
    trait_count: number;
    vod_evidence_count: number;
    last_seen: string;
  }[];
  champions: ChampionSummary[];
  dossiers: Record<string, TeamDossier>;
  graphs: Record<string, unknown>;
  self_scout: Record<string, unknown>;
  empirical: {
    champ_base: Record<string, { games: number; wins: number; win_rate: number; smoothed_wr: number }>;
    lane_matchups: {
      role: string;
      champion: string;
      opponent: string;
      games: number;
      wins: number;
      win_rate: number;
      delta: number;
    }[];
    duo_synergies: {
      champions: [string, string];
      games: number;
      wins: number;
      win_rate: number;
      lift: number;
    }[];
  };
}

const PRO_SLOTS: [string, string, string][] = [
  ["blue", "ban", "BB1"],
  ["red", "ban", "RB1"],
  ["blue", "ban", "BB2"],
  ["red", "ban", "RB2"],
  ["blue", "ban", "BB3"],
  ["red", "ban", "RB3"],
  ["blue", "pick", "B1"],
  ["red", "pick", "R1"],
  ["red", "pick", "R2"],
  ["blue", "pick", "B2"],
  ["blue", "pick", "B3"],
  ["red", "pick", "R3"],
  ["red", "ban", "RB4"],
  ["blue", "ban", "BB4"],
  ["red", "ban", "RB5"],
  ["blue", "ban", "BB5"],
  ["red", "pick", "R4"],
  ["blue", "pick", "B4"],
  ["blue", "pick", "B5"],
  ["red", "pick", "R5"],
];

const ROLES = ["TOP", "JUNGLE", "MID", "BOT", "SUPPORT"];

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, x))));
}

function smoothed(wins: number, games: number, prior = 0.5, weight = 4): number {
  return (wins + prior * weight) / (games + weight);
}

export function evaluateDraftOffline(
  snapshot: DemoSnapshot,
  state: FearlessDraftState
): DraftEvaluation {
  const champIndex = new Map<string, ChampionSummary>();
  for (const c of snapshot.champions) champIndex.set(c.name, c);

  const blueDossier = snapshot.dossiers[state.blue_team_id] ?? Object.values(snapshot.dossiers)[0];
  const redDossier = snapshot.dossiers[state.red_team_id] ?? Object.values(snapshot.dossiers)[1] ?? blueDossier;

  // Lockouts
  const blueLocked = new Set<string>();
  const redLocked = new Set<string>();
  for (const pg of state.prior_games) {
    if (pg.game_number >= state.game_number) continue;
    if (state.fearless_mode === "hard") {
      for (const c of [...pg.blue_picks, ...pg.red_picks]) {
        blueLocked.add(c);
        redLocked.add(c);
      }
    } else {
      for (const c of pg.blue_picks) blueLocked.add(c);
      for (const c of pg.red_picks) redLocked.add(c);
    }
  }
  const allLocked = new Set([...blueLocked, ...redLocked]);

  // Turn state
  const counts: Record<string, number> = {
    "blue:ban": 0,
    "red:ban": 0,
    "blue:pick": 0,
    "red:pick": 0,
  };
  const targets: Record<string, number> = {
    "blue:ban": state.blue_bans.length,
    "red:ban": state.red_bans.length,
    "blue:pick": state.blue_picks.length,
    "red:pick": state.red_picks.length,
  };
  let turn = { complete: true, turn_index: 20, side: "done", action_type: "done", slot_code: "COMPLETE" };
  for (let idx = 0; idx < PRO_SLOTS.length; idx++) {
    const [side, action_type, slot_code] = PRO_SLOTS[idx];
    const key = `${side}:${action_type}`;
    counts[key] += 1;
    if (counts[key] > targets[key]) {
      turn = { complete: false, turn_index: idx, side, action_type, slot_code };
      break;
    }
  }

  const inferOpen = (picks: string[]) => {
    const used = new Set<string>();
    const sorted = [...picks].sort(
      (a, b) => (champIndex.get(a)?.roles.length ?? 1) - (champIndex.get(b)?.roles.length ?? 1)
    );
    for (const ch of sorted) {
      for (const r of champIndex.get(ch)?.roles ?? ["MID"]) {
        if (!used.has(r)) {
          used.add(r);
          break;
        }
      }
    }
    return ROLES.filter((r) => !used.has(r));
  };

  const assignRoles = (picks: string[]): Record<string, string> => {
    const out: Record<string, string> = {};
    const used = new Set<string>();
    const sorted = [...picks].sort(
      (a, b) => (champIndex.get(a)?.roles.length ?? 1) - (champIndex.get(b)?.roles.length ?? 1)
    );
    for (const ch of sorted) {
      for (const r of champIndex.get(ch)?.roles ?? ["MID"]) {
        if (!used.has(r)) {
          out[r] = ch;
          used.add(r);
          break;
        }
      }
    }
    return out;
  };

  const buildCmap = (d: TeamDossier) => {
    const m = new Map<
      string,
      { player_name: string; role: string; games: number; wins: number; win_rate: number; smoothed_wr: number }
    >();
    for (const p of d.roster_pools) {
      for (const c of p.top_champions) {
        if (!m.has(c.champion) || c.games > m.get(c.champion)!.games) {
          m.set(c.champion, {
            player_name: p.player_name,
            role: p.role,
            games: c.games,
            wins: c.wins,
            win_rate: c.win_rate,
            smoothed_wr: smoothed(c.wins, c.games, 0.5, 3),
          });
        }
      }
    }
    return m;
  };

  const blueCmap = buildCmap(blueDossier);
  const redCmap = buildCmap(redDossier);

  // Waterfall scoring
  const waterfall: { factor: string; delta_pct: number; detail: string }[] = [];
  let logit = 0.08;
  waterfall.push({ factor: "Blue-Side Pro Prior", delta_pct: 2.0, detail: "Historical Blue-side first-pick edge" });

  const bRec =
    state.game_number >= 3 && blueDossier.record.fearless_games_3_5.games >= 3
      ? blueDossier.record.fearless_games_3_5
      : blueDossier.record.overall;
  const rRec =
    state.game_number >= 3 && redDossier.record.fearless_games_3_5.games >= 3
      ? redDossier.record.fearless_games_3_5
      : redDossier.record.overall;
  const teamDelta = (smoothed(bRec.wins, bRec.games, 0.5, 6) - smoothed(rRec.wins, rRec.games, 0.5, 6)) * 1.4;
  logit += teamDelta;
  waterfall.push({
    factor: `Team Form (Game ${state.game_number})`,
    delta_pct: Math.round(teamDelta * 250) / 10,
    detail: `${blueDossier.team.name} vs ${redDossier.team.name}`,
  });

  // Comfort
  const pickStrength = (picks: string[], cmap: ReturnType<typeof buildCmap>) => {
    let s = 0;
    for (const ch of picks) {
      const ti = cmap.get(ch);
      const gi = snapshot.empirical.champ_base[ch];
      if (ti) s += (ti.smoothed_wr - 0.5) * 1.15 + Math.min(0.06, ti.games * 0.01);
      else if (gi) s += (gi.smoothed_wr - 0.5) * 0.65 - (state.game_number >= 3 ? 0.05 : 0.02);
    }
    return s;
  };
  if (state.blue_picks.length || state.red_picks.length) {
    const cDelta = pickStrength(state.blue_picks, blueCmap) - pickStrength(state.red_picks, redCmap);
    logit += cDelta;
    waterfall.push({
      factor: "Roster Champion Comfort",
      delta_pct: Math.round(cDelta * 250) / 10,
      detail: "Drafted roster comfort win rates",
    });
  }

  // Empirical Lane Counters & 2v2 Synergies
  const matchupLookup = new Map<string, (typeof snapshot.empirical.lane_matchups)[0]>();
  for (const m of snapshot.empirical.lane_matchups) {
    matchupLookup.set(`${m.role}|${m.champion}|${m.opponent}`, m);
  }
  const duoLookup = new Map<string, (typeof snapshot.empirical.duo_synergies)[0]>();
  for (const s of snapshot.empirical.duo_synergies) {
    duoLookup.set(s.champions.join("|"), s);
  }

  const bRoles = assignRoles(state.blue_picks);
  const rRoles = assignRoles(state.red_picks);
  const lane_counters: NonNullable<DraftEvaluation["empirical_insights"]>["lane_counters"] = [];
  let laneLogit = 0;
  for (const role of ROLES) {
    const bc = bRoles[role];
    const rc = rRoles[role];
    if (!bc || !rc) continue;
    const m = matchupLookup.get(`${role}|${bc}|${rc}`);
    if (m) {
      laneLogit += m.delta * 1.15;
      lane_counters.push({
        role,
        blue_champion: bc,
        red_champion: rc,
        blue_wins: m.wins,
        games: m.games,
        blue_win_rate: m.win_rate,
        delta_pct: Math.round(m.delta * 1000) / 10,
      });
    }
  }
  if (lane_counters.length > 0) {
    laneLogit = Math.max(-0.45, Math.min(0.45, laneLogit));
    logit += laneLogit;
    waterfall.push({
      factor: "Empirical Lane Counters",
      delta_pct: Math.round(laneLogit * 250) / 10,
      detail: `${lane_counters[0].role}: ${lane_counters[0].blue_champion} vs ${lane_counters[0].red_champion} (n=${lane_counters[0].games})`,
    });
  }

  const duo_synergies: NonNullable<DraftEvaluation["empirical_insights"]>["duo_synergies"] = [];
  const evalSyns = (picks: string[], side: "blue" | "red") => {
    let s = 0;
    for (let i = 0; i < picks.length; i++) {
      for (let j = i + 1; j < picks.length; j++) {
        const key = [picks[i], picks[j]].sort().join("|");
        const hit = duoLookup.get(key);
        if (hit) {
          s += hit.lift * 0.9;
          duo_synergies.push({
            side,
            champions: hit.champions,
            wins: hit.wins,
            games: hit.games,
            win_rate: hit.win_rate,
            lift_pct: Math.round(hit.lift * 1000) / 10,
          });
        }
      }
    }
    return s;
  };
  const synLogit = Math.max(-0.35, Math.min(0.35, evalSyns(state.blue_picks, "blue") - evalSyns(state.red_picks, "red")));
  if (duo_synergies.length > 0) {
    logit += synLogit;
    waterfall.push({
      factor: "Empirical 2v2 Synergies",
      delta_pct: Math.round(synLogit * 250) / 10,
      detail: `${duo_synergies[0].champions.join(" + ")} (n=${duo_synergies[0].games})`,
    });
  }

  const blueWinProb = Math.round(sigmoid(logit) * 1000) / 1000;
  const currentUsed = new Set([...state.blue_bans, ...state.red_bans, ...state.blue_picks, ...state.red_picks].map((c) => c.toLowerCase()));

  const detectSqueezes = (d: TeamDossier, locked: Set<string>): PoolSqueezeAlert[] => {
    const unavail = new Set([...[...locked].map((c) => c.toLowerCase()), ...currentUsed]);
    const alerts: PoolSqueezeAlert[] = [];
    for (const p of d.roster_pools) {
      const comfort = p.top_champions.filter((c) => c.games >= 2);
      const rem = comfort.filter((c) => !unavail.has(c.champion.toLowerCase()));
      const gone = comfort.filter((c) => unavail.has(c.champion.toLowerCase()));
      if (gone.length >= 1 && rem.length <= 2) {
        alerts.push({
          severity: rem.length <= 1 ? "CRITICAL" : "HIGH",
          role: p.role,
          player_name: p.player_name,
          archetype: null,
          removed_champions: gone.map((x) => x.champion),
          remaining_comfort: rem.map((x) => x.champion),
          recommended_ban: rem[0]?.champion ?? null,
          headline: `${p.player_name} (${p.role}) squeezed to ${rem.length} proven comfort pick(s)`,
          detail: `Unavailable: ${gone.map((x) => x.champion).join(", ")}.`,
        });
      }
    }
    return alerts.slice(0, 6);
  };

  const blueSqueezes = detectSqueezes(blueDossier, blueLocked);
  const redSqueezes = detectSqueezes(redDossier, redLocked);

  const activeSide = turn.complete ? "blue" : turn.side;
  const actingDossier = activeSide === "blue" ? blueDossier : redDossier;
  const oppDossier = activeSide === "blue" ? redDossier : blueDossier;
  const actingPicks = activeSide === "blue" ? state.blue_picks : state.red_picks;
  const oppPicks = activeSide === "blue" ? state.red_picks : state.blue_picks;
  const actingOpen = new Set(inferOpen(actingPicks));
  const oppOpen = new Set(inferOpen(oppPicks));
  const unavailAct = new Set([...[...(activeSide === "blue" ? blueLocked : redLocked)].map((c) => c.toLowerCase()), ...currentUsed]);
  const unavailOpp = new Set([...[...(activeSide === "blue" ? redLocked : blueLocked)].map((c) => c.toLowerCase()), ...currentUsed]);

  const oppCmap = activeSide === "blue" ? redCmap : blueCmap;
  const actCmap = activeSide === "blue" ? blueCmap : redCmap;
  const oppSqueezes = activeSide === "blue" ? redSqueezes : blueSqueezes;
  const squeezeBanSet = new Set(oppSqueezes.map((s) => s.recommended_ban).filter(Boolean));

  const recommended_bans = [...oppCmap.entries()]
    .filter(([ch]) => !unavailOpp.has(ch.toLowerCase()))
    .filter(([ch]) => {
      const roles = champIndex.get(ch)?.roles ?? [];
      return oppOpen.size === 0 || roles.some((r) => oppOpen.has(r));
    })
    .map(([ch, info]) => {
      const isSq = squeezeBanSet.has(ch);
      const score = info.games * 0.09 + (info.smoothed_wr - 0.45) * 0.8 + (isSq ? 0.3 : 0);
      return {
        champion: ch,
        score: Math.round(score * 1000) / 1000,
        target_role: info.role,
        target_player: info.player_name,
        sample_games: info.games,
        win_rate: info.win_rate,
        is_pool_squeeze: isSq,
        reason: `${info.player_name} comfort: ${info.wins}W-${info.games - info.wins}L (${Math.round(info.win_rate * 100)}% WR)${isSq ? " · POOL SQUEEZE" : ""}`,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const recommended_picks = [...new Set([...actCmap.keys(), ...snapshot.champions.slice(0, 35).map((c) => c.name)])]
    .filter((ch) => !unavailAct.has(ch.toLowerCase()))
    .filter((ch) => {
      const roles = champIndex.get(ch)?.roles ?? [];
      return actingOpen.size === 0 || roles.some((r) => actingOpen.has(r));
    })
    .map((ch) => {
      const ti = actCmap.get(ch);
      const gi = snapshot.empirical.champ_base[ch] ?? { games: 0, win_rate: 0.5, smoothed_wr: 0.5 };
      const roles = champIndex.get(ch)?.roles ?? ["MID"];
      let score = ti
        ? 0.35 + (ti.smoothed_wr - 0.45) * 1.1 + Math.min(0.25, ti.games * 0.04)
        : (gi.smoothed_wr - 0.45) * 0.6;
      const reasons: string[] = [
        ti
          ? `${ti.player_name} (${ti.wins}W-${ti.games - ti.wins}L)`
          : `Meta (${Math.round(gi.win_rate * 100)}% WR, n=${gi.games})`,
      ];
      for (const oppCh of oppPicks) {
        for (const r of roles) {
          const m = matchupLookup.get(`${r}|${ch}|${oppCh}`);
          if (m && m.delta >= 0.04) {
            score += Math.min(0.22, m.delta * 1.3);
            reasons.push(`Counters ${oppCh} (${Math.round(m.win_rate * 100)}%, n=${m.games})`);
            break;
          }
        }
      }
      for (const allyCh of actingPicks) {
        const syn = duoLookup.get([ch, allyCh].sort().join("|"));
        if (syn && syn.lift >= 0.04) {
          score += Math.min(0.18, syn.lift * 1.2);
          reasons.push(`Synergy w/ ${allyCh} (${Math.round(syn.win_rate * 100)}%, n=${syn.games})`);
          break;
        }
      }
      return {
        champion: ch,
        score: Math.round(score * 1000) / 1000,
        role: roles.find((r) => actingOpen.has(r)) ?? roles[0],
        archetypes: champIndex.get(ch)?.archetypes.slice(0, 2) ?? [],
        sample_games: ti ? ti.games : gi.games,
        win_rate: ti ? ti.win_rate : gi.win_rate,
        reason: reasons.join(" · "),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return {
    valid: true,
    validation_errors: [],
    turn,
    game_number: state.game_number,
    fearless_mode: state.fearless_mode,
    locked_champions: {
      blue: [...blueLocked].sort(),
      red: [...redLocked].sort(),
      all: [...allLocked].sort(),
    },
    open_roles: {
      blue: inferOpen(state.blue_picks),
      red: inferOpen(state.red_picks),
    },
    win_probability: {
      blue: blueWinProb,
      red: Math.round((1 - blueWinProb) * 1000) / 1000,
      waterfall,
    },
    recommendations: {
      for_side: activeSide,
      for_team: actingDossier.team.name,
      recommended_bans,
      recommended_picks,
      predicted_opponent_picks: [],
    },
    pool_squeeze_alerts: {
      blue: blueSqueezes,
      red: redSqueezes,
    },
    empirical_insights: {
      lane_counters,
      duo_synergies: duo_synergies.slice(0, 6),
    },
    how_to_win_brief: {
      opponent_name: oppDossier.team.name,
      tactical_bullets: oppDossier.counter_strategies
        .slice(0, 5)
        .map((cs) => `${cs.title}: ${cs.action_text}`),
      top_ontology_traits: oppDossier.ontology_traits.slice(0, 4).map((t) => ({
        subject: t.subject,
        trait_label: t.trait_label,
        polarity: t.polarity,
        source_kind: t.source_kind,
        summary: t.summary,
        evidence_clips: t.evidence_clips.slice(0, 2),
      })),
    },
  };
}
