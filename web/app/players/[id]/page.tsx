import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { api, Model, RatingRow } from "@/lib/api";
import { f, ordinal, tone } from "@/lib/format";
import { Panel, RatingBar, Source, Term } from "@/components/ui";
import { RatingHistory } from "@/components/charts";
import PassMap from "@/components/PassMap";
import RushChart from "@/components/RushChart";

type Bio = { player_id: string; name: string; position: string; latest_team: string; college_name: string; height: number; weight: number; draft_year: number; draft_round: number; draft_pick: number; rookie_season: number };

export default function Page({ params, searchParams }: PageProps<"/players/[id]">) {
  return <Suspense fallback={<p className="text-ink-3">Loading player…</p>}><PlayerView p={params} sp={searchParams} /></Suspense>;
}

async function PlayerView({ p, sp }: { p: PageProps<"/players/[id]">["params"]; sp: PageProps<"/players/[id]">["searchParams"] }) {
  const { id } = await p;
  let r;
  try { r = await api<{ bio: Bio; seasons: RatingRow[]; model: Model }>(`/api/players/${id}`); } catch { notFound(); }
  const { bio, seasons, model } = r.data;
  const want = Number((await sp).season);
  const cur = seasons.find((s) => s.season === want) ?? seasons[seasons.length - 1];
  const keys = Object.keys(model.weights ?? {});
  const role = bio.position === "QB" ? "passer" : "receiver";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">{bio.position} · {cur?.team ?? bio.latest_team}</div>
          <h1 className="font-display text-5xl font-bold uppercase">{bio.name}</h1>
          <p className="text-sm text-ink-3 mt-1">
            {bio.college_name}{bio.draft_year ? ` · Drafted ${bio.draft_year}, round ${bio.draft_round}, pick ${bio.draft_pick}` : bio.rookie_season ? ` · Rookie ${bio.rookie_season}` : ""}
            {bio.height ? ` · ${Math.floor(bio.height / 12)}'${bio.height % 12}" ${bio.weight} lb` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {seasons.map((s) => (
            <Link key={s.season} href={`/players/${id}?season=${s.season}`}
              className={`px-2 py-0.5 rounded text-xs num border ${s.season === cur?.season ? "border-accent text-accent" : "border-line text-ink-3 hover:text-ink"}`}>{s.season}</Link>
          ))}
        </div>
      </div>

      {!cur ? <Panel><p className="text-ink-3">No rated seasons for this player yet. Ratings currently cover QB, WR, TE and RB.</p></Panel> : (
        <>
          <div className="grid lg:grid-cols-3 gap-6">
            <Panel title={<><Term k="rating">OpenGrade rating</Term> · {cur.season}</>}>
              <div className="flex items-end gap-4">
                <div className="num text-7xl font-medium leading-none" style={{ color: tone(cur.rating) }}>{f.rating(cur.rating)}</div>
                <div className="pb-1 text-sm text-ink-2">
                  <div>80% range <span className="num">{f.rating(cur.rating_lo)}–{f.rating(cur.rating_hi)}</span></div>
                  <div>{cur.rank ? `${ordinal(cur.rank)} of qualified ${bio.position}s` : `Not qualified (${Math.round(cur.plays)} of ${model.qualify_plays} plays)`}</div>
                </div>
              </div>
              <div className="mt-3"><RatingBar value={cur.rating} lo={cur.rating_lo} hi={cur.rating_hi} width={300} /></div>
              <p className="text-xs text-ink-3 mt-3">A rating of {f.rating(cur.rating)} means this season ranked ahead of about {f.rating(cur.rating)}% of qualified {bio.position}s. A wide range means we&apos;re less sure, usually because of a small sample.</p>
            </Panel>
            <Panel title="How the rating was calculated" className="lg:col-span-2">
              <table className="data">
                <thead><tr><th className="l">Component</th><th>Weight</th><th>Percentile</th><th>Raw value</th><th>Plays</th></tr></thead>
                <tbody>{keys.map((k) => {
                  const pctl = cur[`c_${k}`] as number;
                  return (
                    <tr key={k}>
                      <td className="l">{model.labels[k]}</td>
                      <td className="num">{(model.weights[k] * 100).toFixed(0)}%</td>
                      <td className="num font-semibold" style={{ color: tone(pctl) }}>{Math.round(pctl)}</td>
                      <td className="num">{Number(cur[`raw_${k}`] ?? NaN).toFixed(3)}</td>
                      <td className="num text-ink-3">{f.int(cur[`n_${k}`] as number)}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
              <p className="text-xs text-ink-3 mt-2">Weights were learned from which components best predict next-season results (fit on 2016–2021, tested on 2022+). A 0% weight means that component didn&apos;t add predictive value beyond the others. <Link href="/methodology" className="text-accent">Full method →</Link></p>
            </Panel>
          </div>

          {seasons.length > 1 && <Panel title="Rating by season"><RatingHistory seasons={seasons.map((s) => ({ season: s.season!, rating: s.rating, rating_lo: s.rating_lo, rating_hi: s.rating_hi }))} /></Panel>}

          {bio.position !== "RB" && (
            <Panel title={bio.position === "QB" ? `Pass map · ${cur.season}` : `Target map · ${cur.season}`}>
              <PassMap playerId={id} season={cur.season!} role={role} />
            </Panel>
          )}
          {bio.position === "RB" && (
            <>
              <Panel title={`Carries by gap · ${cur.season}`}><RushChart playerId={id} season={cur.season!} /></Panel>
              <Panel title={`Target map · ${cur.season}`}><PassMap playerId={id} season={cur.season!} role="receiver" /></Panel>
            </>
          )}
          <Source meta={r.meta} />
        </>
      )}
    </div>
  );
}
