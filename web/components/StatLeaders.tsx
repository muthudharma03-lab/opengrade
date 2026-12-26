"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { GlossaryItem, Leaders, StatDef, Tier } from "@/lib/api";
import { fmtStat, TIERS } from "@/lib/format";
import { Tip, TierTabs } from "./Tip";

/** Tier is switched client-side: the API sends every catalog column, the tabs pick which to show. */
export default function StatLeaders({ data, tiers, glossary }:
  { data: Leaders; tiers: Record<Tier, StatDef[]>; glossary: Record<string, GlossaryItem> }) {
  const [tier, setTier] = useState<Tier>(data.tier);
  const cols = tiers[tier];
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const fallback = cols.find((c) => c.key === data.sort) ?? cols.find((c) => c.key !== "games")!;
  const sortKey = sort?.key && cols.some((c) => c.key === sort.key) ? sort : { key: fallback.key, desc: fallback.hib };

  const rows = useMemo(() => {
    const k = sortKey.key;
    return [...data.players].sort((a, b) => {
      const va = a[k] as number | null, vb = b[k] as number | null;
      if (va == null) return 1;
      if (vb == null) return -1;
      return sortKey.desc ? vb - va : va - vb;
    });
  }, [data.players, sortKey.key, sortKey.desc]);

  const click = (c: StatDef) =>
    setSort(sortKey.key === c.key ? { key: c.key, desc: !sortKey.desc } : { key: c.key, desc: c.hib });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <TierTabs tier={tier} setTier={setTier} />
        <p className="text-xs text-ink-3">{TIERS.find((t) => t.key === tier)?.blurb} Click a column to sort.</p>
      </div>
      <div className="overflow-x-auto max-h-[70vh]">
        <table className="data">
          <thead><tr>
            <th className="l">#</th><th className="l">Player</th><th className="l">Team</th>
            {cols.map((c) => (
              <th key={c.key} onClick={() => click(c)} aria-sort={sortKey.key === c.key ? (sortKey.desc ? "descending" : "ascending") : undefined}
                className={`cursor-pointer select-none ${sortKey.key === c.key ? "!text-accent" : ""}`}>
                <Tip g={c.glossary ? glossary[c.glossary] : undefined}>{c.label}</Tip>{sortKey.key === c.key ? (sortKey.desc ? " ▼" : " ▲") : ""}
              </th>
            ))}
          </tr></thead>
          <tbody>{rows.map((p, i) => (
            <tr key={p.player_id}>
              <td className="l num text-ink-3">{i + 1}</td>
              <td className="l"><Link href={`/players/${p.player_id}?season=${data.season}`} className="font-medium hover:text-accent">{p.name}</Link></td>
              <td className="l text-ink-2">{p.team}</td>
              {cols.map((c) => <td key={c.key} className={`num ${sortKey.key === c.key ? "text-ink font-semibold" : "text-ink-2"}`}>{fmtStat(p[c.key], c.fmt)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
