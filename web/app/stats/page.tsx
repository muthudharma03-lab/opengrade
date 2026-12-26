import { Suspense } from "react";
import { api, GlossaryItem, Leaders, Tier } from "@/lib/api";
import { qualifyText } from "@/lib/format";
import { Panel, SeasonPicker, Source } from "@/components/ui";
import StatLeaders from "@/components/StatLeaders";

export const metadata = { title: "Stats" };
const GROUPS = ["QB", "RB", "WR", "TE", "OL", "EDGE", "DL", "LB", "CB", "S"];
const TIER_KEYS = ["beginner", "intermediate", "advanced"];

export default function Page({ searchParams }: PageProps<"/stats">) {
  return <Suspense fallback={<p className="text-ink-3">Loading stats…</p>}><Stats sp={searchParams} /></Suspense>;
}

async function Stats({ sp }: { sp: PageProps<"/stats">["searchParams"] }) {
  const q = await sp;
  const group = GROUPS.includes(String(q.group)) ? String(q.group) : "QB";
  const tier = (TIER_KEYS.includes(String(q.tier)) ? String(q.tier) : "beginner") as Tier;
  const season = Number(q.season) || undefined;
  const [r, g] = await Promise.all([
    api<Leaders>(`/api/stats?group=${group}&tier=${tier}${season ? `&season=${season}` : ""}`),
    api<GlossaryItem[]>("/api/glossary"),
  ]);
  const d = r.data;
  const glossary = Object.fromEntries(g.data.map((x) => [x.key, x]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl font-bold uppercase">{d.group_label} · {d.season}</h1>
        <SeasonPicker seasons={r.meta.seasons} current={d.season} base={`/stats?group=${group}`} />
      </div>
      <div className="flex flex-wrap gap-1">
        {d.groups.map((x) => (
          <a key={x.key} href={`/stats?group=${x.key}&season=${d.season}`} title={x.label}
            className={`px-3 py-1 rounded text-sm font-display font-semibold tracking-wide border ${x.key === group ? "border-accent text-accent" : "border-line text-ink-2 hover:text-ink"}`}>{x.key}</a>
        ))}
      </div>
      <Panel>
        <p className="text-sm text-ink-2 mb-3 max-w-3xl">
          Regular-season stats for {d.group_label.toLowerCase()} with {qualifyText(d.qualify)}. Pick a level:
          Beginner is the box score, Intermediate adds rates, Advanced adds efficiency.
        </p>
        {d.not_public && (
          <p className="text-xs text-ink-2 mb-3 max-w-3xl border-l-2 border-accent pl-3">
            <b className="text-ink">What&apos;s not here and why.</b> {d.not_public}
          </p>
        )}
        <StatLeaders key={`${group}-${d.season}`} data={d} tiers={d.tiers} glossary={glossary} />
        <Source meta={r.meta} extra="Snap counts: Pro Football Reference via nflverse. Drops: FTN charting via nflverse (2022+)." />
      </Panel>
    </div>
  );
}
