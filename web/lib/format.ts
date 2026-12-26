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

/** Colour for a 0-100 percentile: green high, amber middle, red low. */
export const tone = (p: number) =>
  p >= 75 ? "var(--color-accent)" : p >= 40 ? "var(--color-ink)" : p >= 20 ? "var(--color-warn)" : "var(--color-bad)";
