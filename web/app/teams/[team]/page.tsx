import Link from "next/link";
import { Suspense } from "react";
import { api, Team } from "@/lib/api";
import { f, ordinal } from "@/lib/format";
import { Panel, RatingBar, SeasonPicker, Source, Stat, Term } from "@/components/ui";
import { WeeklyLine } from "@/components/charts";

type Detail = {
  team: Team;
  weekly: { week: number; opp: string; off_epa: number; def_epa: number }[];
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
  const rk = (n: number) => `${ordinal(n)} of 32`;
  const rows: [string, string, string, string][] = [
    ["epa_play", "EPA per play", f.epa(t.off_epa), f.epa(t.def_epa)],
    ["success_rate", "Success rate", f.pct(t.off_sr), f.pct(t.def_sr)],
    ["epa_play", "Pass EPA per dropback", f.epa(t.off_pass_epa), f.epa(t.def_pass_epa)],
    ["epa_play", "Rush EPA per carry", f.epa(t.off_rush_epa), f.epa(t.def_rush_epa)],
    ["explosive_rate", "Explosive play rate", f.pct(t.off_explosive), f.pct(t.def_explosive)],
    ["pts_drive", "Points per drive", t.off_pts_drive.toFixed(2), t.def_pts_drive.toFixed(2)],
    ["third_down_rate", "Third-down rate", f.pct(t.off_3rd), f.pct(t.def_3rd)],
    ["rz_td_rate", "Red-zone TD rate", f.pct(t.off_rz), f.pct(t.def_rz)],
    ["turnover_rate", "Turnover rate", f.pct(t.off_to, 2), f.pct(t.def_to, 2)],
    ["sack_hit_rate", "Sack + QB hit rate", f.pct(t.off_sack_hit), f.pct(t.def_sack_hit)],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase">{t.team} <span className="text-ink-3 text-3xl">{t.season}</span></h1>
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
        <Panel title="Offense and defense stats">
          <table className="data">
            <thead><tr><th className="l">Stat</th><th>Offense</th><th>Defense allowed</th></tr></thead>
            <tbody>{rows.map(([k, label, o, d], i) => (
              <tr key={i}><td className="l"><Term k={k}>{label}</Term></td><td className="num">{o}</td><td className="num">{d}</td></tr>
            ))}
              <tr><td className="l"><Term k="proe">Pass rate over expected</Term></td><td className="num">{f.pct(t.proe)}</td><td className="text-ink-3">—</td></tr>
              <tr><td className="l"><Term k="blitz_rate">Blitz rate</Term></td><td className="text-ink-3">—</td><td className="num">{f.pct(t.def_blitz)}</td></tr>
              <tr><td className="l"><Term k="neutral_pace">Neutral pace</Term></td><td className="num">{t.neutral_pace?.toFixed(0)}s</td><td className="text-ink-3">—</td></tr>
            </tbody>
          </table>
        </Panel>
        <Panel title="Week by week">
          <WeeklyLine weeks={r.data.weekly} />
        </Panel>
      </div>

      <Panel title="Rated players">
        {r.data.roster.length === 0 ? <p className="text-ink-3 text-sm">No qualified players yet.</p> : (
          <table className="data">
            <thead><tr><th className="l">Player</th><th className="l">Pos</th><th><Term k="rating">Rating</Term></th><th className="l">80% range</th><th>Pos. rank</th><th>Plays</th></tr></thead>
            <tbody>{r.data.roster.map((p) => (
              <tr key={p.player_id}>
                <td className="l"><Link href={`/players/${p.player_id}?season=${t.season}`} className="hover:text-accent">{p.name}</Link></td>
                <td className="l text-ink-3">{p.position}</td><td className="num font-semibold">{f.rating(p.rating)}</td>
                <td className="l"><RatingBar value={p.rating} lo={p.rating_lo} hi={p.rating_hi} /></td>
                <td className="num">{p.rank}</td><td className="num">{f.int(p.plays)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
