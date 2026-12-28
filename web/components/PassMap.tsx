"use client";
import { useEffect, useState } from "react";
import { SortTh, useSort } from "./SortTable";

type Play = { week: number; opp: string; air_yards: number; yac: number | null; lane: string; x_approx: number;
  result: "COMP" | "INC" | "TD" | "INT"; epa: number; cpoe: number | null; down: number; ydstogo: number };
type Split = { bucket?: string; att: number; comp_pct?: number; td?: number; int?: number; epa?: number; yds_att?: number };
type Resp = { plays: Play[]; splits: { total: Split; by_depth: Split[]; by_lane: Split[] }; note: string };

const COLORS = { COMP: "#34c3ff", INC: "#71819b", TD: "#f5b700", INT: "#ff5a5f" } as const;
const FILTERS = [
  ["play_action", "Play action"], ["blitz", "Blitzed"], ["out_of_pocket", "Out of pocket"], ["screen", "Screens"],
] as const;

export default function PassMap({ playerId, season, role }: { playerId: string; season: number; role: "passer" | "receiver" }) {
  const [data, setData] = useState<Resp | null>(null);
  const [filt, setFilt] = useState<Record<string, boolean | undefined>>({});
  const [down, setDown] = useState<number | undefined>();
  const [show, setShow] = useState<Record<string, boolean>>({ COMP: true, INC: true, TD: true, INT: true });
  const [hover, setHover] = useState<Play | null>(null);

  useEffect(() => {
    const p = new URLSearchParams({ season: String(season), role });
    Object.entries(filt).forEach(([k, v]) => v !== undefined && p.set(k, String(v)));
    if (down) p.set("down", String(down));
    fetch(`/api/players/${playerId}/passmap?${p}`).then((r) => r.json()).then((j) => setData(j.data));
  }, [playerId, season, role, filt, down]);

  const W = 360, H = 460, YMIN = -10, YMAX = 55;
  const x = (v: number) => ((v + 26.65) / 53.3) * W;
  const y = (v: number) => H - ((Math.max(YMIN, Math.min(YMAX, v)) - YMIN) / (YMAX - YMIN)) * H;
  const cycle = (k: string) => setFilt((f) => ({ ...f, [k]: f[k] === undefined ? true : f[k] ? false : undefined }));
  const pct = (v?: number) => (v == null ? "—" : (v * 100).toFixed(0) + "%");

  return (
    <div className="grid md:grid-cols-[auto_1fr] gap-5">
      <div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {FILTERS.map(([k, label]) => (
            <button key={k} onClick={() => cycle(k)} title="Click: only these → exclude these → all"
              className={`px-2 py-0.5 text-xs rounded border ${filt[k] === true ? "border-accent text-accent" : filt[k] === false ? "border-bad text-bad line-through" : "border-line text-ink-3"}`}>{label}</button>
          ))}
          <select value={down ?? ""} onChange={(e) => setDown(e.target.value ? Number(e.target.value) : undefined)}
            className="bg-bg border border-line rounded text-xs px-1 text-ink-2">
            <option value="">All downs</option>{[1, 2, 3, 4].map((d) => <option key={d} value={d}>Down {d}</option>)}
          </select>
        </div>
        <div className="relative rounded overflow-hidden border border-line bg-field" style={{ width: W }}>
          <svg width={W} height={H} role="img" aria-label="Pass locations by depth and lane">
            {[-26.65 + 17.77, -26.65 + 35.53].map((v) => <line key={v} x1={x(v)} x2={x(v)} y1={0} y2={H} stroke="#253a5e" strokeDasharray="4 4" />)}
            {[0, 10, 20, 30, 40, 50].map((d) => (
              <g key={d}><line x1={0} x2={W} y1={y(d)} y2={y(d)} stroke={d === 0 ? "#3d5480" : "#1a2c4b"} strokeWidth={d === 0 ? 2 : 1} />
                <text x={4} y={y(d) - 3} fontSize={10} fill="#71819b">{d === 0 ? "LOS" : d}</text></g>
            ))}
            {["LEFT", "MIDDLE", "RIGHT"].map((l, i) => <text key={l} x={x(-26.65 + 17.77 * (i + 0.5))} y={14} fontSize={10} fill="#3d5480" textAnchor="middle">{l}</text>)}
            {data?.plays.filter((p) => show[p.result]).map((p, i) => (
              <circle key={i} cx={x(p.x_approx)} cy={y(p.air_yards)} r={p.result === "TD" || p.result === "INT" ? 5 : 3.5}
                fill={COLORS[p.result]} fillOpacity={p.result === "INC" ? 0.5 : 0.85} stroke="#0b1526" strokeWidth={0.6}
                onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)} />
            ))}
          </svg>
          {hover && (
            <div className="absolute bottom-2 left-2 right-2 bg-bg/95 border border-line rounded px-2 py-1 text-xs">
              Wk {hover.week} vs {hover.opp} · {hover.down}&amp;{hover.ydstogo} · {hover.result} · {hover.air_yards} air yds
              {hover.yac != null && hover.result !== "INC" ? ` + ${hover.yac} YAC` : ""} · EPA {hover.epa.toFixed(2)}
            </div>
          )}
        </div>
        <div className="flex gap-3 mt-2 text-xs">
          {(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((k) => (
            <button key={k} onClick={() => setShow({ ...show, [k]: !show[k] })} className={`flex items-center gap-1 ${show[k] ? "" : "opacity-40"}`}>
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: COLORS[k] }} />{k === "COMP" ? "Complete" : k === "INC" ? "Incomplete" : k}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-ink-2 mt-2 max-w-[360px]">{data?.note}</p>
      </div>

      <div className="min-w-0 space-y-4">
        {data && (
          <>
            <div className="grid grid-cols-3 gap-4">
              <div><div className="label">{role === "passer" ? "Attempts" : "Targets"}</div><div className="num text-2xl">{data.splits.total.att}</div></div>
              <div><div className="label">{role === "passer" ? "Comp %" : "Catch %"}</div><div className="num text-2xl">{pct(data.splits.total.comp_pct)}</div></div>
              <div><div className="label">EPA / play</div><div className="num text-2xl">{data.splits.total.epa?.toFixed(3) ?? "—"}</div></div>
              <div><div className="label">TD</div><div className="num text-2xl">{data.splits.total.td ?? 0}</div></div>
              <div><div className="label">{role === "passer" ? "INT" : "INT when targeted"}</div><div className="num text-2xl">{data.splits.total.int ?? 0}</div></div>
              <div><div className="label">{role === "passer" ? "Yds / att" : "Yds / target"}</div><div className="num text-2xl">{data.splits.total.yds_att?.toFixed(1) ?? "—"}</div></div>
            </div>
            {(["by_depth", "by_lane"] as const).map((k) => (
              <div key={k}>
                <h3 className="label mb-1">{k === "by_depth" ? "By depth (air yards)" : "By side of field"}</h3>
                <SplitTable rows={data.splits[k]} first={k === "by_depth" ? "Depth" : "Side"} />
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

const pctFmt = (v?: number) => (v == null ? "—" : `${(v * 100).toFixed(0)}%`);
/** Depth/side splits; any column sorts on click. Depth keeps its natural short-to-deep order until you sort. */
function SplitTable({ rows, first }: { rows: Split[]; first: string }) {
  const order = new Map(rows.map((r, i) => [r.bucket, i]));
  const s = useSort(rows, (r, k) => (k === "bucket" ? order.get(r.bucket) ?? 0 : (r[k as keyof Split] as number)));
  return (
    <table className="data">
      <thead><tr>
        <SortTh k="bucket" s={s} l desc={false}>{first}</SortTh>
        <SortTh k="att" s={s}>Att</SortTh><SortTh k="comp_pct" s={s}>Comp</SortTh><SortTh k="td" s={s}>TD</SortTh>
        <SortTh k="int" s={s}>INT</SortTh><SortTh k="epa" s={s}>EPA</SortTh><SortTh k="yds_att" s={s}>Y/A</SortTh>
      </tr></thead>
      <tbody>{s.sorted.map((r) => (
        <tr key={r.bucket}><td className="l capitalize">{r.bucket}</td><td className="num">{r.att}</td><td className="num">{pctFmt(r.comp_pct)}</td>
          <td className="num">{r.td ?? 0}</td><td className="num">{r.int ?? 0}</td><td className="num">{r.epa?.toFixed(2) ?? "—"}</td><td className="num">{r.yds_att?.toFixed(1) ?? "—"}</td></tr>
      ))}</tbody>
    </table>
  );
}
