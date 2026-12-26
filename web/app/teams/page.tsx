import Link from "next/link";
import { Suspense } from "react";
import { api, Team } from "@/lib/api";
import { f } from "@/lib/format";
import { Panel, SeasonPicker, Source, Term } from "@/components/ui";

export const metadata = { title: "Teams" };

export default function Page({ searchParams }: PageProps<"/teams">) {
  return <Suspense fallback={<p className="text-ink-3">Loading teams…</p>}><Teams sp={searchParams} /></Suspense>;
}

async function Teams({ sp }: { sp: PageProps<"/teams">["searchParams"] }) {
  const season = Number((await sp).season) || undefined;
  const r = await api<Team[]>(`/api/teams${season ? `?season=${season}` : ""}`);
  const s = r.data[0]?.season ?? r.meta.current_season;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl font-bold uppercase">Team efficiency · {s}</h1>
        <SeasonPicker seasons={r.meta.seasons} current={s} base="/teams" />
      </div>
      <Panel>
        <div className="overflow-x-auto">
          <table className="data">
            <thead>
              <tr>
                <th>#</th><th className="l">Team</th>
                <th><Term k="team_eff">Net/gm</Term></th><th><Term k="off_adj">Adj Off</Term></th><th><Term k="def_adj">Adj Def</Term></th><th><Term k="st">ST/gm</Term></th>
                <th><Term k="epa_play">Off EPA</Term></th><th><Term k="epa_play">Def EPA</Term></th><th><Term k="success_rate">Off SR</Term></th>
                <th><Term k="proe">PROE</Term></th><th><Term k="explosive_rate">Expl</Term></th><th><Term k="pts_drive">Pts/Dr</Term></th>
                <th><Term k="third_down_rate">3rd</Term></th><th><Term k="rz_td_rate">RZ TD</Term></th><th><Term k="neutral_pace">Pace</Term></th>
              </tr>
            </thead>
            <tbody>
              {r.data.map((t) => (
                <tr key={t.team}>
                  <td className="text-ink-3">{t.team_eff_rank}</td>
                  <td className="l"><Link href={`/teams/${t.team}?season=${s}`} className="font-semibold hover:text-accent">{t.team}</Link></td>
                  <td className="num font-semibold">{f.signed(t.team_eff)}</td>
                  <td className="num">{f.signed(t.off_adj)} <span className="text-ink-3 text-xs">({t.off_adj_rank})</span></td>
                  <td className="num">{f.signed(t.def_adj)} <span className="text-ink-3 text-xs">({t.def_adj_rank})</span></td>
                  <td className="num">{f.signed(t.st, 2)}</td>
                  <td className="num">{f.epa(t.off_epa)}</td><td className="num">{f.epa(t.def_epa)}</td>
                  <td className="num">{f.pct(t.off_sr)}</td><td className="num">{f.pct(t.proe)}</td>
                  <td className="num">{f.pct(t.off_explosive)}</td><td className="num">{t.off_pts_drive.toFixed(2)}</td>
                  <td className="num">{f.pct(t.off_3rd, 0)}</td><td className="num">{f.pct(t.off_rz, 0)}</td>
                  <td className="num">{t.neutral_pace?.toFixed(0)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Source meta={r.meta} extra="Regular season only. Adjusted values are points per 100 plays above average; defense flipped so higher is better." />
      </Panel>
    </div>
  );
}
