import Link from "next/link";
import { Suspense } from "react";
import { api, GlossaryItem, Team, TeamTiers } from "@/lib/api";
import { TeamStatTiers } from "@/components/TeamTiers";
import { SortTable } from "@/components/SortTable";
import { f, ordinal } from "@/lib/format";
import { Panel, RatingBar, SeasonPicker, Source, Stat, Term } from "@/components/ui";
import { WeeklyLine } from "@/components/charts";

type Detail = {
  team: Team;
  weekly: { week: number; opp: string; off_epa: number; def_epa: number }[];
  tiers: TeamTiers; blurb: Record<string, string>;
  roster: { player_id: string; name: string; position: string; rating: number; rating_lo: number; rating_hi: number; plays: number; rank: number }[];
};

export default function Page({ params, searchParams }: PageProps<"/teams/[team]">) {
  return <Suspense fallback={<p className="text-ink-3">Loading team…</p>}><TeamView p={params} sp={searchParams} /></Suspense>;
}

async function TeamView({ p, sp }: { p: PageProps<"/teams/[team]">["params"]; sp: PageProps<"/teams/[team]">["searchParams"] }) {
  const { team } = await p;
  const season = Number((await sp).season) || undefined;
  const r = await api<Detail>(`/api/teams/${team}${season ? `?season=${season}` : ""}`);
  const t = r.data.team;
  const g = await api<GlossaryItem[]>("/api/glossary");
  const glossary = Object.fromEntries(g.data.map((x) => [x.key, x]));
  const rk = (n: number) => `${ordinal(n)} of 32`;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase">{t.team} <span className="text-ink-3 text-3xl">{t.season} · {t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ""}</span></h1>
          <p className="text-lg text-ink-2 mt-1">{t.summary}</p>
        </div>
        <SeasonPicker seasons={r.meta.seasons} current={t.season} base={`/teams/${t.team}`} />
      </div>

      <Panel title="Opponent-adjusted efficiency">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <Stat k="team_eff" label="Team Efficiency" value={f.signed(t.team_eff)} sub={`net pts/game · ${rk(t.team_eff_rank)}`} />
          <Stat k="off_adj" label="Adj. Offense" value={f.signed(t.off_adj)} sub={`pass ${f.signed(t.off_adj_pass)} · rush ${f.signed(t.off_adj_rush)} · ${rk(t.off_adj_rank)}`} />
          <Stat k="def_adj" label="Adj. Defense" value={f.signed(t.def_adj)} sub={`pass ${f.signed(t.def_adj_pass)} · rush ${f.signed(t.def_adj_rush)} · ${rk(t.def_adj_rank)}`} />
          <Stat k="st" label="Special teams" value={f.signed(t.st, 2)} sub={`pts/game · ${rk(t.st_rank)}`} />
        </div>
        <Source meta={r.meta} extra="Offense and defense are points per 100 plays above average." />
      </Panel>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Panel title="Team stats">
          <TeamStatTiers t={t} tiers={r.data.tiers} blurb={r.data.blurb} glossary={glossary} />
        </Panel>
        <Panel title="Week by week">
          <WeeklyLine weeks={r.data.weekly} />
        </Panel>
      </div>

      <Panel title="Rated players">
        {r.data.roster.length === 0 ? <p className="text-ink-3 text-sm">No qualified players yet.</p> : (
          <SortTable initial={{ key: "rating", desc: true }} cols={[
            { key: "player", label: "Player", l: true, desc: false },
            { key: "pos", label: "Pos", l: true, desc: false },
            { key: "rating", label: <Term k="rating">Rating</Term> },
            { key: "range", label: "80% range", l: true, title: "Sorts by range width (narrow first)", desc: false },
            { key: "rank", label: "Pos. rank", desc: false },
            { key: "plays", label: "Plays" },
          ]} rows={r.data.roster.map((p) => ({
            id: p.player_id,
            sort: { player: p.name, pos: p.position, rating: p.rating, range: p.rating_hi - p.rating_lo, rank: p.rank, plays: p.plays },
            cells: {
              player: <Link href={`/players/${p.player_id}?season=${t.season}`} className="hover:text-accent">{p.name}</Link>,
              pos: <span className="text-ink-3">{p.position}</span>,
              rating: <b>{f.rating(p.rating)}</b>,
              range: <RatingBar value={p.rating} lo={p.rating_lo} hi={p.rating_hi} />,
              rank: p.rank, plays: f.int(p.plays),
            },
          }))} />
        )}
      </Panel>
    </div>
  );
}
