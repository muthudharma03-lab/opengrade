"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Model, RatingRow } from "@/lib/api";

const tone = (p: number) =>
  p >= 75 ? "var(--color-accent)" : p >= 40 ? "var(--color-ink)" : p >= 20 ? "var(--color-warn)" : "var(--color-bad)";

function corr(a: number[], b: number[]) {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return num / Math.sqrt(da * db || 1);
}

export default function RankingsTable({ players, model, season }: { players: RatingRow[]; model: Model; season: number }) {
  const keys = Object.keys(model.weights);
  const defaults = Object.fromEntries(keys.map((k) => [k, Math.round(model.weights[k] * 10 * 10) / 10]));
  const [custom, setCustom] = useState(false);
  const [w, setW] = useState<Record<string, number>>(defaults);
  const [sort, setSort] = useState<string>("score");
  const [showCorr, setShowCorr] = useState(false);

  const rows = useMemo(() => {
    const total = keys.reduce((s, k) => s + w[k], 0) || 1;
    const scored: (RatingRow & { score: number })[] = players.map((p) => ({
      ...p,
      score: custom ? keys.reduce((s, k) => s + (w[k] * ((p[`c_${k}`] as number) ?? 50)), 0) / total : p.rating,
    }));
    const key = sort === "score" ? "score" : sort;
    return scored.sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0));
  }, [players, w, custom, sort, keys]);

  const th = (key: string, label: React.ReactNode, title?: string) => (
    <th title={title} onClick={() => setSort(key)} className={`cursor-pointer select-none ${sort === key ? "!text-accent" : ""}`}>{label}</th>
  );

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={() => setCustom(!custom)}
          className={`px-3 py-1 rounded text-sm border ${custom ? "border-accent text-accent" : "border-line text-ink-2 hover:text-ink"}`}>
          {custom ? "Using your weights" : "Build your own"}
        </button>
        {custom && <button onClick={() => setW(defaults)} className="px-3 py-1 rounded text-sm border border-line text-ink-2">Reset to learned weights</button>}
        <button onClick={() => setShowCorr(!showCorr)} className="px-3 py-1 rounded text-sm border border-line text-ink-2 hover:text-ink">Which metrics overlap?</button>
      </div>

      {custom && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2 mb-4 p-3 rounded border border-line bg-bg">
          {keys.map((k) => (
            <label key={k} className="grid grid-cols-[1fr_120px_36px] items-center gap-3 text-sm">
              <span className="truncate text-ink-2" title={model.labels[k]}>{model.labels[k]}</span>
              <input type="range" min={0} max={10} step={0.5} value={w[k]} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} className="accent-[var(--color-accent)]" />
              <output className="num text-right">{w[k]}</output>
            </label>
          ))}
          <p className="text-xs text-ink-3 sm:col-span-2 lg:col-span-3">Your score is the weighted average of the component percentiles. Zero leaves a component out.</p>
        </div>
      )}

      {showCorr && (
        <div className="mb-4 overflow-x-auto">
          <table className="text-xs num">
            <thead><tr><th></th>{keys.map((k) => <th key={k} className="px-2 text-ink-3 font-normal">{k}</th>)}</tr></thead>
            <tbody>{keys.map((a) => (
              <tr key={a}><td className="pr-2 text-ink-3">{a}</td>{keys.map((b) => {
                const r = corr(players.map((p) => p[`c_${a}`] as number), players.map((p) => p[`c_${b}`] as number));
                return <td key={b} className="px-2 py-1 text-center" style={{ background: `color-mix(in srgb, var(--color-accent) ${Math.abs(r) * 45}%, transparent)` }}>{r.toFixed(2)}</td>;
              })}</tr>
            ))}</tbody>
          </table>
          <p className="text-xs text-ink-3 mt-1">Correlation among these players. High numbers mean two metrics mostly measure the same thing, so weighting both counts it twice.</p>
        </div>
      )}

      <div className="overflow-x-auto max-h-[70vh]">
        <table className="data">
          <thead>
            <tr>
              <th>#</th><th className="l">Player</th><th className="l">Team</th>
              {th("score", custom ? "Your score" : "Rating")}
              <th className="l">80% range</th>
              {keys.map((k) => th(`c_${k}`, k.replace("_", " "), model.labels[k] + ` (weight ${(model.weights[k] * 100).toFixed(0)}%)`))}
              {th("plays", "Plays")}
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.player_id}>
                <td className="text-ink-3">{i + 1}</td>
                <td className="l"><Link href={`/players/${p.player_id}?season=${season}`} className="hover:text-accent font-medium">{p.name}</Link></td>
                <td className="l text-ink-3">{p.team}</td>
                <td className="num font-semibold" style={{ color: tone(p.score) }}>{Math.round(p.score)}</td>
                <td className="l">
                  <svg width={90} height={10}><rect y={4} width={90} height={2} fill="var(--color-line)" />
                    <rect x={p.rating_lo * 0.9} y={2} width={Math.max((p.rating_hi - p.rating_lo) * 0.9, 2)} height={6} rx={3} fill={tone(p.rating)} opacity={0.3} />
                    <circle cx={p.rating * 0.9} cy={5} r={3} fill={tone(p.rating)} /></svg>
                </td>
                {keys.map((k) => {
                  const v = p[`c_${k}`] as number;
                  return <td key={k} className="num" style={{ color: tone(v) }} title={`raw ${Number(p[`raw_${k}`]).toFixed(3)} on ${Math.round(p[`n_${k}`] as number)} plays`}>{Math.round(v)}</td>;
                })}
                <td className="num text-ink-3">{Math.round(p.plays)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
