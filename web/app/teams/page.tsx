import Link from "next/link";
import { Suspense } from "react";
import { api, GlossaryItem, Team, TeamTiers } from "@/lib/api";
import { TeamsTable } from "@/components/TeamTiers";
import { Panel, SeasonPicker, Source } from "@/components/ui";

export const metadata = { title: "Teams" };

export default function Page({ searchParams }: PageProps<"/teams">) {
  return <Suspense fallback={<p className="text-ink-3">Loading teams…</p>}><Teams sp={searchParams} /></Suspense>;
}

async function Teams({ sp }: { sp: PageProps<"/teams">["searchParams"] }) {
  const season = Number((await sp).season) || undefined;
  const [r, tt, g] = await Promise.all([
    api<Team[]>(`/api/teams${season ? `?season=${season}` : ""}`),
    api<{ tiers: TeamTiers; blurb: Record<string, string> }>("/api/team-tiers"),
    api<GlossaryItem[]>("/api/glossary"),
  ]);
  const glossary = Object.fromEntries(g.data.map((x) => [x.key, x]));
  const s = r.data[0]?.season ?? r.meta.current_season;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl font-bold uppercase">Team stats · {s}</h1>
        <SeasonPicker seasons={r.meta.seasons} current={s} base="/teams" />
      </div>
      <Panel>
        <TeamsTable teams={r.data} tiers={tt.data.tiers} blurb={tt.data.blurb} glossary={glossary} season={s} />
        <Source meta={r.meta} extra="Regular season only. Defense columns show what the team allowed, except turnovers and sacks, which it forced. Adjusted values are points per 100 plays above average, with defense flipped so higher is better." />
      </Panel>
    </div>
  );
}
