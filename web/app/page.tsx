import Link from "next/link";
import { api, RatingRow, Team } from "@/lib/api";
import { f } from "@/lib/format";
import { Panel, RatingBar, Source, Term } from "@/components/ui";
import { TeamScatter } from "@/components/charts";
import { SortTable } from "@/components/SortTable";

export default async function Home() {
  const teams = await api<Team[]>("/api/teams");
  const season = teams.meta.current_season;
  const top = await Promise.all(
    ["QB", "WR", "TE", "RB"].map((p) => api<{ players: RatingRow[] }>(`/api/rankings?position=${p}&season=${season}`)),
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold uppercase tracking-wide">{season} Season <span className="text-ink-3">through week {teams.meta.current_week}</span></h1>
        <p className="text-ink-2 mt-1 max-w-3xl">Hover any underlined stat to see what it means. Ratings show a range, not just a score, because small samples are uncertain.</p>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        <Panel title={<>Power rankings · <Term k="team_eff">Team Efficiency</Term></>} className="lg:col-span-2">
          <div className="max-h-[470px] overflow-y-auto">
            <SortTable initial={{ key: "rank", desc: false }} cols={[
              { key: "rank", label: "#", desc: false, l: true },
              { key: "team", label: "Team", desc: false, l: true },
              { key: "off", label: <Term k="off_adj">Off</Term> },
              { key: "def", label: <Term k="def_adj">Def</Term> },
              { key: "st", label: <Term k="st">ST</Term> },
              { key: "net", label: <Term k="team_eff">Net/gm</Term> },
            ]} rows={teams.data.map((t) => ({
              id: t.team,
              sort: { rank: t.team_eff_rank, team: t.team, off: t.off_adj, def: t.def_adj, st: t.st, net: t.team_eff },
              cells: {
                rank: <span className="text-ink-3">{t.team_eff_rank}</span>,
                team: <Link href={`/teams/${t.team}`} className="font-semibold hover:text-accent">{t.team}</Link>,
                off: f.signed(t.off_adj), def: f.signed(t.def_adj), st: f.signed(t.st, 2),
                net: <b>{f.signed(t.team_eff)}</b>,
              },
            }))} />
          </div>
          <Link href="/teams" className="text-xs text-accent mt-2 inline-block">All team stats →</Link>
          <Source meta={teams.meta} />
        </Panel>
        <Panel title="Offense vs defense, opponent-adjusted" className="lg:col-span-3">
          <TeamScatter teams={teams.data} />
          <p className="text-xs text-ink-3">Click a team. Blue ring = top-8 Team Efficiency.</p>
        </Panel>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
        {top.map((r, i) => (
          <Panel key={i} title={`Top ${["QB", "WR", "TE", "RB"][i]}s`} right={<Link href={`/rankings?position=${["QB", "WR", "TE", "RB"][i]}`} className="text-xs text-accent">All →</Link>}>
            <ol className="space-y-2">
              {r.data.players.slice(0, 6).map((p) => (
                <li key={p.player_id} className="flex items-center gap-3">
                  <span className="num w-7 text-lg" style={{ color: "var(--color-good)" }}>{f.rating(p.rating)}</span>
                  <Link href={`/players/${p.player_id}?season=${season}`} className="flex-1 truncate hover:text-accent">{p.name}</Link>
                  <span className="text-xs text-ink-3 w-8">{p.team}</span>
                  <RatingBar value={p.rating} lo={p.rating_lo} hi={p.rating_hi} width={60} />
                </li>
              ))}
            </ol>
          </Panel>
        ))}
      </div>
    </div>
  );
}
