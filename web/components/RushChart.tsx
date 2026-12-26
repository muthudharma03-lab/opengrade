import { api } from "@/lib/api";

type Gap = { gap: string; carries: number; ypc: number; epa: number; success: number; td: number };
const ORDER = ["left end", "left tackle", "left guard", "middle", "right guard", "right tackle", "right end"];
const LABEL: Record<string, string> = { "left end": "L End", "left tackle": "L Tackle", "left guard": "L Guard", middle: "Middle", "right guard": "R Guard", "right tackle": "R Tackle", "right end": "R End" };

/** Carries by gap along the line of scrimmage, compared to league average. */
export default async function RushChart({ playerId, season }: { playerId: string; season: number }) {
  const r = await api<{ gaps: Gap[]; league: Gap[]; note: string }>(`/api/players/${playerId}/rushmap?season=${season}`);
  const by = Object.fromEntries(r.data.gaps.map((g) => [g.gap, g]));
  const lg = Object.fromEntries(r.data.league.map((g) => [g.gap, g]));
  const total = r.data.gaps.filter((g) => ORDER.includes(g.gap)).reduce((s, g) => s + g.carries, 0) || 1;
  const W = 1000, H = 230, colW = W / 7;
  const maxShare = Math.max(...ORDER.map((g) => (by[g]?.carries ?? 0) / total), 0.2);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Carries by gap">
        <line x1={0} x2={W} y1={150} y2={150} stroke="#4a5a50" strokeWidth={2} />
        
        {ORDER.map((g, i) => {
          const d = by[g], l = lg[g], share = (d?.carries ?? 0) / total, h = (share / maxShare) * 110;
          const better = d && l && d.epa > l.epa;
          return (
            <g key={g}>
              <rect x={i * colW + 14} y={150 - h} width={colW - 28} height={h} rx={3}
                fill={d ? (better ? "var(--color-accent)" : "var(--color-warn)") : "transparent"} opacity={0.8} />
              <text x={i * colW + colW / 2} y={150 - h - 6} fontSize={12} textAnchor="middle" fill="var(--color-ink)" className="num">{d ? `${(share * 100).toFixed(0)}%` : ""}</text>
              <text x={i * colW + colW / 2} y={170} fontSize={11} textAnchor="middle" fill="var(--color-ink-2)">{LABEL[g]}</text>
              <text x={i * colW + colW / 2} y={188} fontSize={11} textAnchor="middle" fill="var(--color-ink)">{d ? `${d.ypc.toFixed(1)} ypc` : "—"}</text>
              <text x={i * colW + colW / 2} y={204} fontSize={10} textAnchor="middle" fill="var(--color-ink-3)">{d ? `EPA ${d.epa >= 0 ? "+" : ""}${d.epa.toFixed(2)}` : ""}</text>
              <text x={i * colW + colW / 2} y={220} fontSize={10} textAnchor="middle" fill="var(--color-ink-3)">{l ? `lg ${l.epa >= 0 ? "+" : ""}${l.epa.toFixed(2)}` : ""}</text>
            </g>
          );
        })}
      </svg>
      <p className="text-xs text-ink-3 mt-1">Bar height = share of carries. Green = better EPA per carry than the league in that gap, amber = worse. {r.data.note}</p>
    </div>
  );
}
