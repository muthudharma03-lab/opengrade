import { cacheLife } from "next/cache";

const API = process.env.API_URL ?? "http://127.0.0.1:8000";

export type Meta = { updated: string; seasons: number[]; current_season: number; current_week: number; source: string };
export type Wrapped<T> = { data: T; meta: Meta };

/** Server-side fetch, cached for an hour. Data refreshes nightly upstream. */
export async function api<T>(path: string): Promise<Wrapped<T>> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return res.json();
}

export type Team = {
  team: string; season: number; games: number; wins: number; losses: number; ties: number; ranks: Record<string, number>; [k: string]: unknown;
  off_adj: number; def_adj: number; st: number; team_eff: number;
  team_eff_rank: number; off_adj_rank: number; def_adj_rank: number; st_rank: number;
  off_adj_pass: number; off_adj_rush: number; def_adj_pass: number; def_adj_rush: number;
  off_epa: number; def_epa: number; off_sr: number; def_sr: number;
  off_pass_epa: number; off_rush_epa: number; def_pass_epa: number; def_rush_epa: number;
  proe: number; off_explosive: number; def_explosive: number;
  off_pts_drive: number; def_pts_drive: number; off_3rd: number; def_3rd: number;
  off_rz: number; def_rz: number; off_to: number; def_to: number;
  off_sack_hit: number; def_sack_hit: number; def_blitz: number | null; neutral_pace: number;
  summary?: string;
};

export type RatingRow = {
  player_id: string; name: string; team: string; position: string; season?: number;
  plays: number; raw_primary: number; rating: number; rating_lo: number; rating_hi: number;
  rank: number | null; qualified: boolean; [k: string]: unknown;
};

export type Model = {
  position: string; model_version: string; weights: Record<string, number>; labels: Record<string, string>;
  n_pairs: number; rating_predicts_next_eff: number; raw_predicts_next_eff: number;
  rating_year_to_year: number; raw_year_to_year: number; qualify_plays: number;
  tier_weights?: Record<"beginner" | "intermediate" | "advanced", number>; tier_floor?: number;
  tier_stats?: Record<"beginner" | "intermediate", StatDef[]>;
  rating_predicts_next_all?: number; advanced_only_predicts_next_all?: number; beginner_only_predicts_next_all?: number;
};

export type GlossaryItem = { key: string; name: string; short: string; long: string; good: string; source: string };

export type StatDef = { key: string; label: string; fmt: string; hib: boolean; glossary: string | null };
export type Tier = "beginner" | "intermediate" | "advanced";
export type StatRow = { season?: number; player_id?: string; name?: string; team: string; games: number; pct?: Record<string, number>; pool?: number; [k: string]: unknown };
export type PlayerStats = {
  group: string; group_label: string; tiers: Record<Tier, StatDef[]>; seasons: StatRow[];
  qualify: string; not_public: string | null;
};
export type Leaders = {
  group: string; group_label: string; season: number; tier: Tier; columns: StatDef[]; players: StatRow[];
  qualify: string; not_public: string | null; groups: { key: string; label: string }[]; tiers: Record<Tier, StatDef[]>; sort: string;
};

export type TeamStatDef = { label: string; off: string | null; def: string | null; fmt: string; o_hib: boolean | null; d_hib: boolean | null; glossary: string | null };
export type TeamTiers = Record<Tier, TeamStatDef[]>;
