"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { GlossaryItem, Team, TeamStatDef, TeamTiers, Tier } from "@/lib/api";
import { fmtTeam, ordinal, rankPct, tone } from "@/lib/format";
import { Tip, TierTabs } from "./Tip";

const record = (t: Team) => `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ""}`;

/** One team: Stat | Offense (rank) | Defense (rank), switchable by tier. */
export function TeamStatTiers({ t, tiers, blurb, glossary }:
  { t: Team; tiers: TeamTiers; blurb: Record<string, string>; glossary: Record<string, GlossaryItem> }) {
  const [tier, setTier] = useState<Tier>("beginner");
  const cell = (key: string | null, fmt: string) => {
    if (!key) return <td className="text-ink-3">—</td>;
    const rk = t.ranks?.[key];
    return (
      <td className="num">
        <span style={{ color: rk ? tone(rankPct(rk)) : undefined }}>{fmtTeam(t[key], fmt)}</span>
        {rk ? <span className="text-ink-3 text-[11px] ml-1.5 inline-block w-8 text-left">{ordinal(rk)}</span> : <span className="inline-block w-8 ml-1.5" />}
      </td>
    );
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <TierTabs tier={tier} setTier={setTier} />
      </div>
      <p className="text-xs text-ink-3 mb-2">{blurb[tier]} Rank is out of 32, colored blue (best) to red (worst).</p>
      <table className="data">
        <thead><tr><th className="l">Stat</th><th>Offense</th><th>Defense</th></tr></thead>
        <tbody>
          {tier === "beginner" && (
            <tr><td className="l">Record</td><td className="num" colSpan={2}>{record(t)} <span className="text-ink-3 text-xs">({t.games} games)</span></td></tr>
          )}
          {tiers[tier].map((r) => (
            <tr key={r.label}>
              <td className="l"><Tip g={r.glossary ? glossary[r.glossary] : undefined}>{r.label}</Tip></td>
              {cell(r.off, r.fmt)}{cell(r.def, r.fmt)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-ink-3 mt-2">Defense columns show what the team allowed, except turnovers, sacks and opponent penalties, which it forced.</p>
    </div>
  );
}

/** All teams, sortable, switchable by tier. */
export function TeamsTable({ teams, tiers, blurb, glossary, season }:
  { teams: Team[]; tiers: TeamTiers; blurb: Record<string, string>; glossary: Record<string, GlossaryItem>; season: number }) {
  const [tier, setTier] = useState<Tier>("beginner");
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: "team_eff", desc: true });
  const cols = useMemo(() => tiers[tier].flatMap((r: TeamStatDef) => [
    r.off ? { key: r.off, side: "Off", r, hib: r.o_hib } : null,
    r.def ? { key: r.def, side: "Def", r, hib: r.d_hib } : null,
  ].filter(Boolean) as { key: string; side: string; r: TeamStatDef; hib: boolean | null }[]), [tiers, tier]);
  const sorted = useMemo(() => [...teams].sort((a, b) => {
    const va = (sort.key === "record" ? a.wins - a.losses : a[sort.key]) as number;
    const vb = (sort.key === "record" ? b.wins - b.losses : b[sort.key]) as number;
    if (va == null) return 1;
    if (vb == null) return -1;
    return sort.desc ? vb - va : va - vb;
  }), [teams, sort]);
  const click = (key: string, hib: boolean | null) =>
    setSort(sort.key === key ? { key, desc: !sort.desc } : { key, desc: hib !== false });
  const arrow = (k: string) => (sort.key === k ? (sort.desc ? " ▼" : " ▲") : "");
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <TierTabs tier={tier} setTier={setTier} />
        <p className="text-xs text-ink-3">{blurb[tier]} Click a column to sort.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="data">
          <thead>
            <tr>
              <th className="l">Team</th>
              <th onClick={() => click("record", true)} className="cursor-pointer">Record{arrow("record")}</th>
              <th onClick={() => click("team_eff", true)} className="cursor-pointer"><Tip g={glossary.team_eff}>Net/gm</Tip>{arrow("team_eff")}</th>
              {cols.map((c) => (
                <th key={c.key} onClick={() => click(c.key, c.hib)} className={`cursor-pointer select-none ${sort.key === c.key ? "!text-accent" : ""}`}
                  title={c.side === "Def" ? "Defense: allowed (or forced, for turnovers, sacks and opponent penalties)" : "Offense"}>
                  <span className="block text-[10px] text-ink-3">{c.side}</span>
                  <Tip g={c.r.glossary ? glossary[c.r.glossary] : undefined}>{c.r.label}</Tip>{arrow(c.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{sorted.map((t) => (
            <tr key={t.team}>
              <td className="l"><Link href={`/teams/${t.team}?season=${season}`} className="font-semibold hover:text-accent">{t.team}</Link></td>
              <td className="num">{record(t)}</td>
              <td className="num font-semibold">{fmtTeam(t.team_eff, "plus1")}</td>
              {cols.map((c) => {
                const rk = t.ranks?.[c.key];
                return <td key={c.key} className="num" style={{ color: rk ? tone(rankPct(rk)) : undefined }} title={rk ? `${ordinal(rk)} of 32` : undefined}>{fmtTeam(t[c.key], c.r.fmt)}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
