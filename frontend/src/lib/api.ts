export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

const DDRAGON_OVERRIDES: Record<string, string> = {
  "Aurelion Sol": "AurelionSol",
  "Bel'Veth": "Belveth",
  "Cho'Gath": "Chogath",
  "Dr. Mundo": "DrMundo",
  "Jarvan IV": "JarvanIV",
  "K'Sante": "KSante",
  "Kai'Sa": "Kaisa",
  "Kha'Zix": "Khazix",
  "Kog'Maw": "KogMaw",
  LeBlanc: "Leblanc",
  "Lee Sin": "LeeSin",
  "Master Yi": "MasterYi",
  "Miss Fortune": "MissFortune",
  "Nunu & Willump": "Nunu",
  "Rek'Sai": "RekSai",
  "Renata Glasc": "Renata",
  "Tahm Kench": "TahmKench",
  "Twisted Fate": "TwistedFate",
  "Vel'Koz": "Velkoz",
  Wukong: "MonkeyKing",
  "Xin Zhao": "XinZhao",
};

export function championDdragonKey(name: string): string {
  return DDRAGON_OVERRIDES[name] ?? name.replace(/[^A-Za-z0-9]/g, "");
}

export function championIconUrl(name: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${championDdragonKey(name)}.png`;
}

export function championSplashUrl(name: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${championDdragonKey(name)}_0.jpg`;
}

export function championCenteredSplashUrl(name: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${championDdragonKey(name)}_0.jpg`;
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

export interface HealthResponse {
  status: string;
  cloud9_team_id: string;
  gemini_configured: boolean;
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

export const api = {
  health: () => apiFetch<HealthResponse>("/api/health"),
  teams: (region?: string, search?: string) => {
    const q = new URLSearchParams();
    if (region && region !== "ALL") q.set("region", region);
    if (search) q.set("search", search);
    const qs = q.toString();
    return apiFetch<{ teams: TeamSummary[] }>(`/api/teams${qs ? `?${qs}` : ""}`);
  },
  champions: () => apiFetch<{ champions: ChampionSummary[] }>("/api/champions"),
  dossier: (teamId: string, patch?: string, side?: string) => {
    const q = new URLSearchParams();
    if (patch && patch !== "ALL") q.set("patch", patch);
    if (side && side !== "ALL") q.set("side", side);
    const qs = q.toString();
    return apiFetch<TeamDossier>(`/api/teams/${teamId}/dossier${qs ? `?${qs}` : ""}`);
  },
  selfScout: (teamId: string) => apiFetch<SelfScoutPayload>(`/api/teams/${teamId}/self-scout`),
  ontologyGraph: (teamId: string, category?: string, polarity?: string) => {
    const q = new URLSearchParams();
    if (category && category !== "ALL") q.set("category", category);
    if (polarity && polarity !== "ALL") q.set("polarity", polarity);
    const qs = q.toString();
    return apiFetch<OntologyGraphPayload>(`/api/ontology/graph/${teamId}${qs ? `?${qs}` : ""}`);
  },
  evaluateDraft: (state: FearlessDraftState) =>
    apiFetch<DraftEvaluation>("/api/draft/evaluate", {
      method: "POST",
      body: JSON.stringify(state),
    }),
  simulateOpponent: (state: FearlessDraftState) =>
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
  }) =>
    apiFetch<{ job_id: string; status: string; youtube_url: string }>("/api/vod/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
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
