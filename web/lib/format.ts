export const f = {
  epa: (v: number | null | undefined) => (v == null ? "—" : (v >= 0 ? "+" : "") + v.toFixed(3)),
  pct: (v: number | null | undefined, d = 1) => (v == null ? "—" : (v * 100).toFixed(d) + "%"),
  signed: (v: number | null | undefined, d = 1) => (v == null ? "—" : (v >= 0 ? "+" : "") + v.toFixed(d)),
  int: (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString()),
  rating: (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toString()),
};

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Colour for a 0-100 percentile: blue high, white middle, red low. */
export const tone = (p: number) =>
  p >= 75 ? "var(--color-good)" : p >= 40 ? "var(--color-ink)" : p >= 20 ? "var(--color-warn)" : "var(--color-bad)";

/** Format a stat by the catalog's format code. */
export function fmtStat(v: unknown, fmt: string): string {
  if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "—";
  const n = Number(v);
  switch (fmt) {
    case "int": return Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1);
    case "d1": return n.toFixed(1);
    case "d2": return n.toFixed(2);
    case "pct": return (n * 100).toFixed(1) + "%";
    case "pct1": return (n >= 0 ? "+" : "") + n.toFixed(1);
    case "pctp": return (n >= 0 ? "+" : "") + (n * 100).toFixed(1);
    case "plus2": return (n >= 0 ? "+" : "") + n.toFixed(2);
    default: return String(v);
  }
}

export const TIERS = [
  { key: "beginner", label: "Beginner", blurb: "The box score: the numbers you hear on a broadcast." },
  { key: "intermediate", label: "Intermediate", blurb: "Rates and per-game numbers that account for volume." },
  { key: "advanced", label: "Advanced", blurb: "Efficiency and value stats that adjust for situation." },
] as const;

/** Plain-language qualifier, e.g. "att >= 150" -> "150+ pass attempts". */
export function qualifyText(q: string) {
  const m = q.match(/(\w+) >= (\d+)/);
  if (!m) return q;
  const names: Record<string, string> = { att: "pass attempts", car: "carries", tgt: "targets", off_snaps: "offensive snaps", def_snaps: "defensive snaps", games: "games" };
  return `${m[2]}+ ${names[m[1]] ?? m[1]}`;
}

/** Extra formats used by team tiers. */
export function fmtTeam(v: unknown, fmt: string): string {
  if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "—";
  const n = Number(v);
  switch (fmt) {
    case "plus1": return (n >= 0 ? "+" : "") + n.toFixed(1);
    case "plus3": return (n >= 0 ? "+" : "") + n.toFixed(3);
    case "pct2": return (n * 100).toFixed(2) + "%";
    case "secs": return n.toFixed(0) + "s";
    default: return fmtStat(v, fmt);
  }
}

/** Rank 1..n to a 0-100 score for tone(). */
export const rankPct = (rank: number, n = 32) => Math.round(((n - rank) / (n - 1)) * 100);
