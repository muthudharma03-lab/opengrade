"use client";
import { useState } from "react";
import type { GlossaryItem, PlayerStats, Tier } from "@/lib/api";
import { fmtStat, ordinal, qualifyText, tone, TIERS } from "@/lib/format";
import { Tip, TierTabs } from "./Tip";
import { SortTh, useSort } from "./SortTable";

export default function StatTiers({ stats, season, glossary }:
  { stats: PlayerStats; season: number; glossary: Record<string, GlossaryItem> }) {
  const [tier, setTier] = useState<Tier>("beginner");
  const cols = stats.tiers[tier];
  const cur = stats.seasons.find((s) => s.season === season) ?? stats.seasons[stats.seasons.length - 1];
  const hist = useSort([...stats.seasons].reverse(), (r, k) => r[k] as number | string, { key: "season", desc: true });
  const label = (c: (typeof cols)[number]) => <Tip g={c.glossary ? glossary[c.glossary] : undefined}>{c.label}</Tip>;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TierTabs tier={tier} setTier={setTier} />
        <p className="text-xs text-ink-3">{TIERS.find((t) => t.key === tier)?.blurb}</p>
      </div>

      {cur && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-4 mt-4">
          {cols.map((c) => {
            const p = cur.pct?.[c.key];
            return (
              <div key={c.key} className="min-w-0">
                <div className="label truncate">{label(c)}</div>
                <div className="num text-2xl mt-1" style={{ color: p != null ? tone(p) : undefined }}>{fmtStat(cur[c.key], c.fmt)}</div>
                {p != null ? (
                  <div className="mt-1 flex items-center gap-2" title={`Better than ${p}% of qualified ${stats.group_label.toLowerCase()}`}>
                    <div className="h-1.5 flex-1 rounded bg-line overflow-hidden">
                      <div className="h-full rounded" style={{ width: `${Math.max(p, 2)}%`, background: tone(p) }} />
                    </div>
                    <span className="num text-[11px] text-ink-3 w-9 text-right">{ordinal(p)}</span>
                  </div>
                ) : <div className="mt-1 h-1.5" />}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-[11px] text-ink-3 mt-3">
        Bars show the percentile among {stats.group_label.toLowerCase()} with {qualifyText(stats.qualify)} in {cur?.season}
        {cur?.pool ? ` (${cur.pool} players)` : ""}. Blue is better, red is worse, and stats where lower is better are flipped.
      </p>

      {stats.seasons.length > 1 && (
        <div className="overflow-x-auto mt-5">
          <table className="data">
            <thead><tr>
              <SortTh k="season" s={hist} l>Season</SortTh><SortTh k="team" s={hist} l desc={false}>Team</SortTh>
              {cols.map((c) => <SortTh key={c.key} k={c.key} s={hist} desc={c.hib}>{label(c)}</SortTh>)}
            </tr></thead>
            <tbody>{hist.sorted.map((s) => (
              <tr key={s.season} className={s.season === cur?.season ? "bg-panel-2" : ""}>
                <td className="l num">{s.season}</td><td className="l">{s.team}</td>
                {cols.map((c) => <td key={c.key} className="num">{fmtStat(s[c.key], c.fmt)}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
