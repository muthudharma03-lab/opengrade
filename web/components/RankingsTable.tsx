"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { GlossaryItem, Model, RatingRow, StatDef } from "@/lib/api";
import { fmtStat, tone } from "@/lib/format";
import { SortTh, useSort } from "./SortTable";
import { Tip } from "./Tip";

type TierKey = "beginner" | "intermediate" | "advanced";
const TIER_KEYS: TierKey[] = ["beginner", "intermediate", "advanced"];
const TIER_LABEL: Record<TierKey, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
type Part = { key: string; col: string; label: string; glossary?: string | null; raw?: (p: RatingRow) => string };

function corr(a: number[], b: number[]) {
  const ok = a.map((v, i) => Number.isFinite(v) && Number.isFinite(b[i]));
  const x = a.filter((_, i) => ok[i]), y = b.filter((_, i) => ok[i]);
  const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2; }
  return num / Math.sqrt(dx * dy || 1);
}
const r1 = (v: number) => Math.round(v * 10) / 10;

export default function RankingsTable({ players, model, season, glossary }:
  { players: RatingRow[]; model: Model; season: number; glossary: Record<string, GlossaryItem> }) {
  // The parts inside each level. Beginner/intermediate use per-stat percentiles (p_*),
  // advanced uses the efficiency model's component percentiles (c_*).
  const parts: Record<TierKey, Part[]> = useMemo(() => {
    const fromStats = (defs: StatDef[] = []): Part[] => defs.map((d) => ({
      key: d.key, col: `p_${d.key}`, label: d.label, glossary: d.glossary,
      raw: (p: RatingRow) => fmtStat(p[`v_${d.key}`], d.fmt),
    }));
    return {
      beginner: fromStats(model.tier_stats?.beginner),
      intermediate: fromStats(model.tier_stats?.intermediate),
      advanced: Object.keys(model.weights).map((k) => ({
        key: k, col: `c_${k}`, label: model.labels[k],
        raw: (p: RatingRow) => `${Number(p[`raw_${k}`]).toFixed(3)} on ${Math.round(p[`n_${k}`] as number)} plays`,
      })),
    };
  }, [model]);

  const defaultTier = Object.fromEntries(TIER_KEYS.map((t) => [t, r1((model.tier_weights?.[t] ?? 1 / 3) * 10)])) as Record<TierKey, number>;
  const defaultParts = () => Object.fromEntries(TIER_KEYS.map((t) => [t, Object.fromEntries(parts[t].map((p) => [p.key,
    t === "advanced" ? r1((model.weights[p.key] ?? 0) * 10) : 5]))])) as Record<TierKey, Record<string, number>>;

  const [custom, setCustom] = useState(false);
  const [tw, setTw] = useState(defaultTier);
  const [pw, setPw] = useState(defaultParts);
  const [open, setOpen] = useState<TierKey | null>(null);
  const [view, setView] = useState<"levels" | TierKey>("levels");
  const [showCorr, setShowCorr] = useState(false);

  const scored = useMemo(() => players.map((p) => {
    const lvl = {} as Record<TierKey, number>;
    for (const t of TIER_KEYS) {
      let num = 0, den = 0;
      for (const part of parts[t]) {
        const v = p[part.col] as number | null, w = pw[t][part.key] ?? 0;
        if (v != null && Number.isFinite(v) && w > 0) { num += w * v; den += w; }
      }
      lvl[t] = den ? num / den : (p[`c_${t}`] as number);
    }
    const tot = TIER_KEYS.reduce((s, t) => s + tw[t], 0) || 1;
    const mine = TIER_KEYS.reduce((s, t) => s + tw[t] * lvl[t], 0) / tot;
    return { ...p, score: custom ? mine : p.rating, my_beginner: lvl.beginner, my_intermediate: lvl.intermediate, my_advanced: lvl.advanced };
  }), [players, parts, pw, tw, custom]);

  const s = useSort(scored, (r, k) => r[k as keyof typeof r] as number | string, { key: "score", desc: true });
  const levelCol = (t: TierKey) => (custom ? `my_${t}` : `c_${t}`);

  const corrKeys: { key: string; label: string }[] = [
    ...TIER_KEYS.map((t) => ({ key: `c_${t}`, label: TIER_LABEL[t] })),
    ...parts.advanced.map((p) => ({ key: p.col, label: p.key.replace("_", " ") })),
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button onClick={() => setCustom(!custom)}
          className={`px-3 py-1 rounded text-sm border ${custom ? "border-accent text-accent" : "border-line text-ink-2 hover:text-ink"}`}>
          {custom ? "Using your weights" : "Build your own"}
        </button>
        {custom && <button onClick={() => { setTw(defaultTier); setPw(defaultParts()); }} className="px-3 py-1 rounded text-sm border border-line text-ink-2">Reset to learned weights</button>}
        <button onClick={() => setShowCorr(!showCorr)} className="px-3 py-1 rounded text-sm border border-line text-ink-2 hover:text-ink">Which metrics overlap?</button>
        <label className="ml-auto text-sm text-ink-2 flex items-center gap-2">Columns
          <select value={view} onChange={(e) => setView(e.target.value as typeof view)} className="bg-bg border border-line rounded px-2 py-1 text-ink">
            <option value="levels">The three levels</option>
            <option value="beginner">Beginner stats</option>
            <option value="intermediate">Intermediate stats</option>
            <option value="advanced">Advanced parts</option>
          </select>
        </label>
      </div>

      {custom && (
        <div className="mb-4 p-3 rounded border border-line bg-bg space-y-2">
          {TIER_KEYS.map((t) => (
            <div key={t} className="rounded border border-line/60">
              <div className="grid grid-cols-[130px_1fr_40px_auto] items-center gap-3 px-3 py-2">
                <span className="font-display font-semibold uppercase tracking-wide">{TIER_LABEL[t]}</span>
                <input type="range" min={0} max={10} step={0.5} value={tw[t]} aria-label={`${TIER_LABEL[t]} weight`}
                  onChange={(e) => setTw({ ...tw, [t]: Number(e.target.value) })} className="accent-[var(--color-accent)]" />
                <output className="num text-right">{tw[t]}</output>
                <button onClick={() => setOpen(open === t ? null : t)} className="text-xs text-accent whitespace-nowrap">
                  {open === t ? "Hide stats ▲" : `Fine-tune ${parts[t].length} stats ▼`}
                </button>
              </div>
              {open === t && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-1.5 px-3 pb-3">
                  {parts[t].map((p) => (
                    <label key={p.key} className="grid grid-cols-[1fr_110px_32px] items-center gap-2 text-sm">
                      <span className="truncate text-ink-2" title={p.label}>{p.label}</span>
                      <input type="range" min={0} max={10} step={0.5} value={pw[t][p.key] ?? 0}
                        onChange={(e) => setPw({ ...pw, [t]: { ...pw[t], [p.key]: Number(e.target.value) } })} className="accent-[var(--color-accent)]" />
                      <output className="num text-right">{pw[t][p.key] ?? 0}</output>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
          <p className="text-xs text-ink-3">
            Your score is a weighted average of the three level scores. Each level score is a weighted average of its stat percentiles,
            with lower-is-better stats (like interceptions) already flipped. Zero leaves something out. The starting weights are the ones the model learned.
          </p>
        </div>
      )}

      {showCorr && (
        <div className="mb-4 overflow-x-auto">
          <table className="text-xs num">
            <thead><tr><th></th>{corrKeys.map((k) => <th key={k.key} className="px-2 text-ink-3 font-normal">{k.label}</th>)}</tr></thead>
            <tbody>{corrKeys.map((a) => (
              <tr key={a.key}><td className="pr-2 text-ink-3">{a.label}</td>{corrKeys.map((b) => {
                const r = corr(players.map((p) => p[a.key] as number), players.map((p) => p[b.key] as number));
                return <td key={b.key} className="px-2 py-1 text-center" style={{ background: `color-mix(in srgb, var(--color-good) ${Math.abs(r) * 45}%, transparent)` }}>{r.toFixed(2)}</td>;
              })}</tr>
            ))}</tbody>
          </table>
          <p className="text-xs text-ink-3 mt-1">Correlation among these players. High numbers mean two things mostly measure the same thing, so weighting both counts it twice.</p>
        </div>
      )}

      <div className="overflow-x-auto max-h-[70vh]">
        <table className="data">
          <thead>
            <tr>
              <th className="l">#</th>
              <SortTh k="name" s={s} l desc={false}>Player</SortTh>
              <SortTh k="team" s={s} l desc={false}>Team</SortTh>
              <SortTh k="score" s={s}>{custom ? "Your score" : <Tip g={glossary.rating}>Rating</Tip>}</SortTh>
              <SortTh k="rating_lo" s={s} l title="Sorts by the low end of the range">80% range</SortTh>
              {view === "levels"
                ? TIER_KEYS.map((t) => (
                  <SortTh key={t} k={levelCol(t)} s={s} title={`${TIER_LABEL[t]} level percentile${custom ? " (your weights)" : ` (weight ${((model.tier_weights?.[t] ?? 0) * 100).toFixed(0)}%)`}`}>{TIER_LABEL[t]}</SortTh>
                ))
                : parts[view].map((p) => (
                  <SortTh key={p.key} k={p.col} s={s} title={p.label}><Tip g={p.glossary ? glossary[p.glossary] : undefined}>{view === "advanced" ? p.key.replace("_", " ") : p.label}</Tip></SortTh>
                ))}
              <SortTh k="plays" s={s}>Plays</SortTh>
            </tr>
          </thead>
          <tbody>
            {s.sorted.map((p, i) => (
              <tr key={p.player_id}>
                <td className="l text-ink-3">{i + 1}</td>
                <td className="l"><Link href={`/players/${p.player_id}?season=${season}`} className="hover:text-accent font-medium">{p.name}</Link></td>
                <td className="l text-ink-3">{p.team}</td>
                <td className="num font-semibold" style={{ color: tone(p.score) }}>{Math.round(p.score)}</td>
                <td className="l">
                  <svg width={90} height={10}><rect y={4} width={90} height={2} fill="var(--color-line)" />
                    <rect x={p.rating_lo * 0.9} y={2} width={Math.max((p.rating_hi - p.rating_lo) * 0.9, 2)} height={6} rx={3} fill={tone(p.rating)} opacity={0.3} />
                    <circle cx={p.rating * 0.9} cy={5} r={3} fill={tone(p.rating)} /></svg>
                </td>
                {view === "levels"
                  ? TIER_KEYS.map((t) => {
                    const v = p[levelCol(t) as keyof typeof p] as number;
                    return <td key={t} className="num" style={{ color: tone(v) }}>{Math.round(v)}</td>;
                  })
                  : parts[view].map((part) => {
                    const v = (p as unknown as Record<string, number | null>)[part.col];
                    return <td key={part.key} className="num" style={{ color: v == null ? undefined : tone(v) }} title={part.raw ? `Raw: ${part.raw(p)}` : undefined}>{v == null ? "—" : Math.round(v)}</td>;
                  })}
                <td className="num text-ink-3">{Math.round(p.plays)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-3 mt-2">Numbers in the level and stat columns are percentiles among qualified players this season (higher is better). Hover a stat percentile to see the raw value.</p>
    </div>
  );
}
