import { type DemoSnapshot, evaluateDraftOffline } from "./clientDraftEngine";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

const FORCE_STATIC_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "static";
let _snapshotPromise: Promise<DemoSnapshot> | null = null;
let _usingStaticDemo = FORCE_STATIC_DEMO;

export function isStaticDemoMode(): boolean {
  return _usingStaticDemo;
}

async function loadDemoSnapshot(): Promise<DemoSnapshot> {
  if (!_snapshotPromise) {
    _snapshotPromise = fetch("/demo-snapshot.json", { cache: "force-cache" }).then((r) => {
      if (!r.ok) throw new Error(`Demo snapshot unavailable (${r.status})`);
      return r.json() as Promise<DemoSnapshot>;
    });
  }
  _usingStaticDemo = true;
  return _snapshotPromise;
}

export function extractYoutubeId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace(/^\//, "").split("/")[0] || null;
    }
    const v = u.searchParams.get("v");
    if (v) return v;
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length >= 2 && ["embed", "live", "shorts"].includes(parts[0])) {
      return parts[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function championMonogram(name: string): string {
  const parts = name.replace(/['&.]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "CH";
}

export interface HealthResponse {
  status: string;
  cloud9_team_id: string;
  gemini_configured: boolean;
  vlm_provider?: string;
  gemini_clip_model: string;
  db_stats: Record<string, number>;
}

export interface TeamSummary {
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
}

export interface ChampionSummary {
  character_id: string;
  name: string;
  games_played: number;
  roles: string[];
  archetypes: string[];
}

export interface EvidenceClip {
  evidence_id: string;
  series_id: string;
  game_id: string | null;
  game_number: number;
  vod_url: string;
  timestamp_s: number;
  game_clock: string;
  observation: string;
  source_type: string;
  confidence: number;
}

export interface OntologyTrait {
  edge_id: string;
  subject: string;
  subject_type: string;
  relation: string;
  trait_key: string;
  trait_label: string;
  category: string;
  polarity: "STRENGTH" | "WEAKNESS" | "TENDENCY";
  weight: number;
  sample_count: number;
  total_analyzed: number;
  confidence: number;
  summary: string;
  counterplay_hint: string;
  source_kind: "GRID" | "VLM" | "HYBRID";
  evidence_clips: EvidenceClip[];
}

export interface CounterStrategy {
  strategy_id: string;
  title: string;
  trigger_condition: string;
  action_text: string;
  expected_impact: string;
  priority_score: number;
  evidence_edge_ids: string[];
}

export interface RosterPool {
  player_id: string;
  player_name: string;
  role: string;
  games_played: number;
  unique_champions: number;
  top_champions: {
    champion: string;
    games: number;
    wins: number;
    win_rate: number;
    fearless_late_games: number;
    archetypes: string[];
  }[];
}

export interface SplitRecord {
  games: number;
  wins: number;
  win_rate: number;
}

export interface TeamDossier {
  team: {
    team_id: string;
    name: string;
    events: string;
    available_patches: string[];
  };
  record: {
    overall: SplitRecord;
    blue: SplitRecord;
    red: SplitRecord;
    games_1_2: SplitRecord;
    fearless_games_3_5: SplitRecord;
  };
  macro: {
    games_analyzed: number;
    first_blood_rate: number;
    first_grubs_rate: number;
    first_drake_rate: number;
    first_tower_rate: number;
    avg_kills: number;
    avg_deaths: number;
    avg_early_kills_14: number;
    avg_duration_min: number;
    jg_quadrant_bias: {
      top: number;
      mid: number;
      bot: number;
      samples: number;
    };
  };
  draft: {
    top_picks: {
      champion: string;
      games: number;
      wins: number;
      win_rate: number;
      pick_rate: number;
      roles: string[];
      archetypes: string[];
    }[];
    top_bans_by: { champion: string; count: number; rate: number }[];
    top_bans_against: { champion: string; count: number; rate: number }[];
    b1_priority: { champion: string; count: number; rate: number }[];
    fearless_shifts: {
      champion: string;
      game_1_2_picks: number;
      game_3_5_picks: number;
      game_3_5_rate: number;
      win_rate: number;
    }[];
  };
  roster_pools: RosterPool[];
  ontology_traits: OntologyTrait[];
  counter_strategies: CounterStrategy[];
  recent_games: {
    series_id: string;
    game_id: string;
    game_number: number;
    event: string;
    patch: string;
    started_at: string;
    opponent: string;
    side: string;
    won: boolean;
    duration_s: number;
    youtube_url: string | null;
    vod_offset_s: number;
    moments: {
      moment_id: string;
      moment_type: string;
      game_clock_start_s: number;
      game_clock_end_s: number;
      context_summary: string;
    }[];
  }[];
}

export interface OntologyGraphPayload {
  team_id: string;
  nodes: {
    id: string;
    type: string;
    canonical_key: string;
    label: string;
    metadata: Record<string, unknown>;
  }[];
  edges: {
    id: string;
    source: string;
    target: string;
    relation: string;
    category: string;
    polarity: string;
    weight: number;
    sample_count: number;
    total_analyzed: number;
    confidence: number;
    summary: string;
    counterplay_hint: string;
    source_kind: string;
    evidence_clips: EvidenceClip[];
  }[];
}

export interface PriorGameDraft {
  game_number: number;
  blue_picks: string[];
  red_picks: string[];
  winner_side?: "blue" | "red" | null;
}

export interface FearlessDraftState {
  blue_team_id: string;
  red_team_id: string;
  game_number: number;
  fearless_mode: "hard" | "soft";
  prior_games: PriorGameDraft[];
  blue_bans: string[];
  red_bans: string[];
  blue_picks: string[];
  red_picks: string[];
}

export interface PoolSqueezeAlert {
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  role: string;
  player_name: string;
  archetype: string | null;
  removed_champions: string[];
  remaining_comfort: string[];
  recommended_ban: string | null;
  headline: string;
  detail: string;
}

export interface DraftEvaluation {
  valid: boolean;
  validation_errors: string[];
  turn: {
    complete: boolean;
    turn_index: number;
    side: string;
    action_type: string;
    slot_code: string;
  };
  game_number: number;
  fearless_mode: string;
  locked_champions: { blue: string[]; red: string[]; all: string[] };
  open_roles: { blue: string[]; red: string[] };
  win_probability: {
    blue: number;
    red: number;
    waterfall: { factor: string; delta_pct: number; detail: string }[];
  };
  recommendations: {
    for_side: string;
    for_team: string;
    recommended_bans: {
      champion: string;
      score: number;
      target_role: string;
      target_player: string;
      sample_games: number;
      win_rate: number;
      is_pool_squeeze: boolean;
      reason: string;
    }[];
    recommended_picks: {
      champion: string;
      score: number;
      role: string;
      archetypes: string[];
      sample_games: number;
      win_rate: number;
      reason: string;
    }[];
    predicted_opponent_picks: {
      champion: string;
      probability: number;
      role: string;
      sample_games: number;
    }[];
  };
  pool_squeeze_alerts: {
    blue: PoolSqueezeAlert[];
    red: PoolSqueezeAlert[];
  };
  empirical_insights?: {
    lane_counters: {
      role: string;
      blue_champion: string;
      red_champion: string;
      blue_wins: number;
      games: number;
      blue_win_rate: number;
      delta_pct: number;
    }[];
    duo_synergies: {
      side: "blue" | "red";
      champions: [string, string];
      wins: number;
      games: number;
      win_rate: number;
      lift_pct: number;
    }[];
  };
  how_to_win_brief: {
    opponent_name: string;
    tactical_bullets: string[];
    top_ontology_traits: {
      subject: string;
      trait_label: string;
      polarity: string;
      source_kind: string;
      summary: string;
      evidence_clips: EvidenceClip[];
    }[];
  };
}

export interface SelfScoutPayload {
  team: TeamDossier["team"];
  record: TeamDossier["record"];
  leaks: {
    leak_type: string;
    severity: string;
    title: string;
    evidence: string;
    remediation: string;
    evidence_clips: EvidenceClip[];
  }[];
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

async function withStaticFallback<T>(
  liveCall: () => Promise<T>,
  staticCall: (snap: DemoSnapshot) => T
): Promise<T> {
  if (_usingStaticDemo) {
    const snap = await loadDemoSnapshot();
    return staticCall(snap);
  }
  try {
    return await liveCall();
  } catch (err) {
    try {
      const snap = await loadDemoSnapshot();
      return staticCall(snap);
    } catch {
      throw err;
    }
  }
}

export const api = {
  health: () =>
    withStaticFallback(
      () => apiFetch<HealthResponse>("/api/health"),
      (snap) => snap.health
    ),
  teams: (region?: string, search?: string) => {
    const q = new URLSearchParams();
    if (region && region !== "ALL") q.set("region", region);
    if (search) q.set("search", search);
    const qs = q.toString();
    return withStaticFallback(
      () => apiFetch<{ teams: TeamSummary[] }>(`/api/teams${qs ? `?${qs}` : ""}`),
      (snap) => ({
        teams: snap.teams.filter((t) => {
          if (region && region !== "ALL" && t.region !== region) return false;
          if (search && !t.name.toLowerCase().includes(search.toLowerCase())) return false;
          return true;
        }),
      })
    );
  },
  champions: () =>
    withStaticFallback(
      () => apiFetch<{ champions: ChampionSummary[] }>("/api/champions"),
      (snap) => ({ champions: snap.champions })
    ),
  dossier: (teamId: string, patch?: string, side?: string) => {
    const q = new URLSearchParams();
    if (patch && patch !== "ALL") q.set("patch", patch);
    if (side && side !== "ALL") q.set("side", side);
    const qs = q.toString();
    return withStaticFallback(
      () => apiFetch<TeamDossier>(`/api/teams/${teamId}/dossier${qs ? `?${qs}` : ""}`),
      (snap) => snap.dossiers[teamId] ?? Object.values(snap.dossiers)[0]
    );
  },
  selfScout: (teamId: string) =>
    withStaticFallback(
      () => apiFetch<SelfScoutPayload>(`/api/teams/${teamId}/self-scout`),
      (snap) =>
        (snap.self_scout[teamId] ?? Object.values(snap.self_scout)[0]) as SelfScoutPayload
    ),
  ontologyGraph: (teamId: string, category?: string, polarity?: string) => {
    const q = new URLSearchParams();
    if (category && category !== "ALL") q.set("category", category);
    if (polarity && polarity !== "ALL") q.set("polarity", polarity);
    const qs = q.toString();
    return withStaticFallback(
      () => apiFetch<OntologyGraphPayload>(`/api/ontology/graph/${teamId}${qs ? `?${qs}` : ""}`),
      (snap) => {
        const g = (snap.graphs[teamId] ?? Object.values(snap.graphs)[0]) as OntologyGraphPayload;
        const filteredEdges = g.edges.filter((e) => {
          if (category && category !== "ALL" && e.category !== category) return false;
          if (polarity && polarity !== "ALL" && e.polarity !== polarity) return false;
          return true;
        });
        return { ...g, edges: filteredEdges };
      }
    );
  },
  evaluateDraft: (state: FearlessDraftState) =>
    withStaticFallback(
      () =>
        apiFetch<DraftEvaluation>("/api/draft/evaluate", {
          method: "POST",
          body: JSON.stringify(state),
        }),
      (snap) => evaluateDraftOffline(snap, state)
    ),
  simulateOpponent: (state: FearlessDraftState) =>
    withStaticFallback(
      () =>
        apiFetch<{
          complete: boolean;
          action: {
            side: string;
            action_type: string;
            slot_code: string;
            champion: string | null;
            reason: string;
          } | null;
        }>("/api/draft/simulate-opponent", {
          method: "POST",
          body: JSON.stringify(state),
        }),
      (snap) => {
        const ev = evaluateDraftOffline(snap, state);
        if (ev.turn.complete) return { complete: true, action: null };
        const top =
          ev.turn.action_type === "ban"
            ? ev.recommendations.recommended_bans[0]
            : ev.recommendations.recommended_picks[0];
        return {
          complete: false,
          action: {
            side: ev.turn.side,
            action_type: ev.turn.action_type,
            slot_code: ev.turn.slot_code,
            champion: top?.champion ?? null,
            reason: top?.reason ?? "Best available roster comfort",
          },
        };
      }
    ),
  startVodAnalysis: (payload: {
    youtube_url: string;
    series_id?: string;
    game_id?: string;
    game_number?: number;
    team_id?: string;
    moment_type?: string;
    vod_start_s: number;
    vod_end_s: number;
    auto_calibrate_clock?: boolean;
    fps?: number;
    commit_to_ontology?: boolean;
    manual_context?: string;
  }) => {
    if (_usingStaticDemo) {
      return Promise.reject(
        new Error(
          "Live VLM VOD extraction requires the local FastAPI backend + Anthropic/Gemini API key. All 50 pre-analyzed LCS playoff proof clips are already clickable in this static hosted demo."
        )
      );
    }
    return apiFetch<{ job_id: string; status: string; youtube_url: string }>("/api/vod/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  vodJobStatus: (jobId: string) =>
    apiFetch<{
      job_id: string;
      status: string;
      youtube_url: string;
      progress_pct: number;
      status_message: string;
      result: Record<string, unknown>;
      updated_at: string;
    }>(`/api/vod/jobs/${jobId}`),
};
