"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { GlossaryItem, Team, TeamStatDef, TeamTiers, Tier } from "@/lib/api";
import { fmtTeam, ordinal, rankPct, tone } from "@/lib/format";
import { Tip, TierTabs } from "./Tip";
import { SortTh, useSort } from "./SortTable";

const record = (t: Team) => `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ""}`;

/** One team: Stat | Offense (rank) | Defense (rank), switchable by tier. */
export function TeamStatTiers({ t, tiers, blurb, glossary }:
  { t: Team; tiers: TeamTiers; blurb: Record<string, string>; glossary: Record<string, GlossaryItem> }) {
  const [tier, setTier] = useState<Tier>("beginner");
  const ds = useSort(tiers[tier], (r, k) => (k === "stat" ? r.label : k === "off" ? (r.off ? t.ranks?.[r.off] : null) : (r.def ? t.ranks?.[r.def] : null)));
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
      <p className="text-xs text-ink-3 mb-2">{blurb[tier]} Rank is out of 32, colored blue (best) to red (worst). Click a heading to sort by rank.</p>
      <table className="data">
        <thead><tr>
          <SortTh k="stat" s={ds} l desc={false}>Stat</SortTh>
          <SortTh k="off" s={ds} desc={false} title="Sort by offense rank">Offense</SortTh>
          <SortTh k="def" s={ds} desc={false} title="Sort by defense rank">Defense</SortTh>
        </tr></thead>
        <tbody>
          {tier === "beginner" && (
            <tr><td className="l">Record</td><td className="num" colSpan={2}>{record(t)} <span className="text-ink-3 text-xs">({t.games} games)</span></td></tr>
          )}
          {ds.sorted.map((r) => (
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
  const cols = useMemo(() => tiers[tier].flatMap((r: TeamStatDef) => [
    r.off ? { key: r.off, side: "Off", r, hib: r.o_hib } : null,
    r.def ? { key: r.def, side: "Def", r, hib: r.d_hib } : null,
  ].filter(Boolean) as { key: string; side: string; r: TeamStatDef; hib: boolean | null }[]), [tiers, tier]);
  const s = useSort(teams, (t, k) => (k === "record" ? t.wins - t.losses + 0.5 * t.ties : (t[k] as number | string)), { key: "team_eff", desc: true });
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
              <SortTh k="team" s={s} l desc={false}>Team</SortTh>
              <SortTh k="record" s={s}>Record</SortTh>
              <SortTh k="team_eff" s={s}><Tip g={glossary.team_eff}>Net/gm</Tip></SortTh>
              {cols.map((c) => (
                <SortTh key={c.key} k={c.key} s={s} desc={c.hib !== false}
                  title={c.side === "Def" ? "Defense: allowed (or forced, for turnovers, sacks and opponent penalties)" : "Offense"}>
                  <span className="block text-[10px] text-ink-3">{c.side}</span>
                  <Tip g={c.r.glossary ? glossary[c.r.glossary] : undefined}>{c.r.label}</Tip>
                </SortTh>
              ))}
            </tr>
          </thead>
          <tbody>{s.sorted.map((t) => (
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
