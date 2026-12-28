"use client";
import Link from "next/link";
import { useState } from "react";
import type { GlossaryItem, Leaders, StatDef, Tier } from "@/lib/api";
import { fmtStat, TIERS } from "@/lib/format";
import { Tip, TierTabs } from "./Tip";
import { SortTh, useSort } from "./SortTable";

/** Tier is switched client-side: the API sends every catalog column, the tabs pick which to show. */
export default function StatLeaders({ data, tiers, glossary }:
  { data: Leaders; tiers: Record<Tier, StatDef[]>; glossary: Record<string, GlossaryItem> }) {
  const [tier, setTier] = useState<Tier>(data.tier);
  const cols = tiers[tier];
  const first = cols.find((c) => c.key === data.sort) ?? cols.find((c) => c.key !== "games")!;
  const s = useSort(data.players, (r, k) => r[k] as number | string, { key: first.key, desc: first.hib });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <TierTabs tier={tier} setTier={setTier} />
        <p className="text-xs text-ink-3">{TIERS.find((t) => t.key === tier)?.blurb} Click any column to sort.</p>
      </div>
      <div className="overflow-x-auto max-h-[70vh]">
        <table className="data">
          <thead><tr>
            <th className="l">#</th>
            <SortTh k="name" s={s} l desc={false}>Player</SortTh>
            <SortTh k="team" s={s} l desc={false}>Team</SortTh>
            {cols.map((c) => (
              <SortTh key={c.key} k={c.key} s={s} desc={c.hib}><Tip g={c.glossary ? glossary[c.glossary] : undefined}>{c.label}</Tip></SortTh>
            ))}
          </tr></thead>
          <tbody>{s.sorted.map((p, i) => (
            <tr key={p.player_id}>
              <td className="l num text-ink-3">{i + 1}</td>
              <td className="l"><Link href={`/players/${p.player_id}?season=${data.season}`} className="font-medium hover:text-accent">{p.name}</Link></td>
              <td className="l text-ink-2">{p.team}</td>
              {cols.map((c) => <td key={c.key} className={`num ${s.active(c.key) ? "text-ink font-semibold" : "text-ink-2"}`}>{fmtStat(p[c.key], c.fmt)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
