import Link from "next/link";
import type { Team } from "@/lib/api";

/** Offense vs defense, both opponent-adjusted. Up-right = good at both. */
export function TeamScatter({ teams }: { teams: Team[] }) {
  const W = 640, H = 420, P = 44;
  const xs = teams.map((t) => t.off_adj), ys = teams.map((t) => t.def_adj);
  const lim = Math.ceil(Math.max(...xs.map(Math.abs), ...ys.map(Math.abs)) + 1);
  const x = (v: number) => P + ((v + lim) / (2 * lim)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v + lim) / (2 * lim)) * (H - 2 * P);
  const ticks = [-lim, -lim / 2, 0, lim / 2, lim].map((v) => Math.round(v));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
      aria-label="Scatter of adjusted offense against adjusted defense for all 32 teams">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={P} y2={H - P} stroke="var(--color-line)" strokeWidth={t === 0 ? 1.5 : 0.6} />
          <line y1={y(t)} y2={y(t)} x1={P} x2={W - P} stroke="var(--color-line)" strokeWidth={t === 0 ? 1.5 : 0.6} />
          <text x={x(t)} y={H - P + 16} fill="var(--color-ink-3)" fontSize={11} textAnchor="middle">{t > 0 ? `+${t}` : t}</text>
          <text x={P - 8} y={y(t) + 4} fill="var(--color-ink-3)" fontSize={11} textAnchor="end">{t > 0 ? `+${t}` : t}</text>
        </g>
      ))}
      <text x={W / 2} y={H - 6} fill="var(--color-ink-2)" fontSize={12} textAnchor="middle">Adjusted offense (pts per 100 plays above avg) →</text>
      <text x={14} y={H / 2} fill="var(--color-ink-2)" fontSize={12} textAnchor="middle" transform={`rotate(-90 14 ${H / 2})`}>Adjusted defense →</text>
      <text x={W - P - 4} y={P + 14} fill="var(--color-accent)" fontSize={11} textAnchor="end" opacity={0.8}>GOOD AT BOTH</text>
      <text x={P + 4} y={H - P - 8} fill="var(--color-bad)" fontSize={11} opacity={0.8}>STRUGGLING AT BOTH</text>
      {teams.map((t) => (
        <Link key={t.team} href={`/teams/${t.team}?season=${t.season}`}>
          <g>
            <title>{`${t.team}: offense ${t.off_adj.toFixed(1)}, defense ${t.def_adj.toFixed(1)}, rank ${t.team_eff_rank}`}</title>
            <circle cx={x(t.off_adj)} cy={y(t.def_adj)} r={11.5} fill="var(--color-panel-2)" fillOpacity={0.9}
              stroke={t.team_eff_rank <= 8 ? "var(--color-accent)" : "var(--color-ink-3)"} strokeWidth={1.2} />
            <text x={x(t.off_adj)} y={y(t.def_adj) + 3.5} fontSize={8.5} fontWeight={600} textAnchor="middle" fill="var(--color-ink)">{t.team}</text>
          </g>
        </Link>
      ))}
    </svg>
  );
}

/** Weekly offense and defense EPA per play, defense flipped so up is good. */
export function WeeklyLine({ weeks }: { weeks: { week: number; opp: string; off_epa: number; def_epa: number }[] }) {
  const W = 640, H = 240, P = 36;
  const vals = weeks.flatMap((w) => [w.off_epa, -w.def_epa]);
  const lim = Math.max(0.3, ...vals.map(Math.abs));
  const maxW = Math.max(...weeks.map((w) => w.week), 18);
  const x = (wk: number) => P + ((wk - 1) / (maxW - 1)) * (W - 2 * P);
  const y = (v: number) => H / 2 - (v / lim) * (H / 2 - P / 1.5);
  const path = (k: (w: (typeof weeks)[0]) => number) => weeks.map((w, i) => `${i ? "L" : "M"}${x(w.week)},${y(k(w))}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Weekly offense and defense EPA per play">
      <line x1={P} x2={W - P} y1={y(0)} y2={y(0)} stroke="var(--color-line)" />
      <text x={P - 6} y={y(0) + 4} fontSize={10} textAnchor="end" fill="var(--color-ink-3)">avg</text>
      <path d={path((w) => w.off_epa)} fill="none" stroke="var(--color-accent)" strokeWidth={2} />
      <path d={path((w) => -w.def_epa)} fill="none" stroke="var(--color-warn)" strokeWidth={2} strokeDasharray="5 3" />
      {weeks.map((w) => (
        <g key={w.week}>
          <circle cx={x(w.week)} cy={y(w.off_epa)} r={3} fill="var(--color-accent)"><title>{`Wk ${w.week} vs ${w.opp}: offense ${w.off_epa.toFixed(3)} EPA/play`}</title></circle>
          <circle cx={x(w.week)} cy={y(-w.def_epa)} r={3} fill="var(--color-warn)"><title>{`Wk ${w.week} vs ${w.opp}: defense allowed ${w.def_epa.toFixed(3)} EPA/play`}</title></circle>
          <text x={x(w.week)} y={H - 6} fontSize={9} textAnchor="middle" fill="var(--color-ink-3)">{w.week}</text>
        </g>
      ))}
      <g fontSize={11}>
        <text x={W - P} y={14} textAnchor="end" fill="var(--color-accent)">— Offense EPA/play</text>
        <text x={W - P} y={28} textAnchor="end" fill="var(--color-warn)">- - Defense (flipped, up = better)</text>
      </g>
    </svg>
  );
}

/** Season-by-season rating with interval. */
export function RatingHistory({ seasons }: { seasons: { season: number; rating: number; rating_lo: number; rating_hi: number }[] }) {
  if (seasons.length < 2) return null;
  const W = 1100, H = 200, P = 34;
  const s0 = seasons[0].season, s1 = seasons[seasons.length - 1].season;
  const x = (s: number) => P + ((s - s0) / Math.max(s1 - s0, 1)) * (W - 2 * P);
  const y = (v: number) => H - P - (v / 100) * (H - 2 * P);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Rating by season">
      {[0, 50, 100].map((v) => (
        <g key={v}><line x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeDasharray={v === 50 ? "3 3" : undefined} />
          <text x={P - 6} y={y(v) + 4} fontSize={10} textAnchor="end" fill="var(--color-ink-3)">{v}</text></g>
      ))}
      {seasons.map((s) => (
        <g key={s.season}>
          <line x1={x(s.season)} x2={x(s.season)} y1={y(s.rating_lo)} y2={y(s.rating_hi)} stroke="var(--color-accent)" strokeWidth={6} opacity={0.25} strokeLinecap="round" />
          <circle cx={x(s.season)} cy={y(s.rating)} r={4} fill="var(--color-accent)"><title>{`${s.season}: ${Math.round(s.rating)} (${Math.round(s.rating_lo)}–${Math.round(s.rating_hi)})`}</title></circle>
          <text x={x(s.season)} y={H - 8} fontSize={10} textAnchor="middle" fill="var(--color-ink-3)">{s.season}</text>
        </g>
      ))}
      <path d={seasons.map((s, i) => `${i ? "L" : "M"}${x(s.season)},${y(s.rating)}`).join("")} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} />
    </svg>
  );
}
