import { Suspense } from "react";
import { api, GlossaryItem, Model, RatingRow } from "@/lib/api";
import { Panel, SeasonPicker, Source, Term } from "@/components/ui";
import RankingsTable from "@/components/RankingsTable";

export const metadata = { title: "Rankings" };
const POS = ["QB", "WR", "TE", "RB"];

export default function Page({ searchParams }: PageProps<"/rankings">) {
  return <Suspense fallback={<p className="text-ink-3">Loading rankings…</p>}><Rankings sp={searchParams} /></Suspense>;
}

async function Rankings({ sp }: { sp: PageProps<"/rankings">["searchParams"] }) {
  const q = await sp;
  const position = POS.includes(String(q.position)) ? String(q.position) : "QB";
  const season = Number(q.season) || undefined;
  const [r, g] = await Promise.all([
    api<{ players: RatingRow[]; model: Model }>(`/api/rankings?position=${position}${season ? `&season=${season}` : ""}`),
    api<GlossaryItem[]>("/api/glossary"),
  ]);
  const glossary = Object.fromEntries(g.data.map((x) => [x.key, x]));
  const s = season ?? r.meta.current_season;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl font-bold uppercase">{position} ratings · {s}</h1>
        <div className="flex gap-4 items-center">
          <div className="flex gap-1">
            {POS.map((p) => (
              <a key={p} href={`/rankings?position=${p}&season=${s}`}
                className={`px-3 py-1 rounded text-sm font-display font-semibold tracking-wide border ${p === position ? "border-accent text-accent" : "border-line text-ink-2 hover:text-ink"}`}>{p}</a>
            ))}
          </div>
          <SeasonPicker seasons={r.meta.seasons} current={s} base={`/rankings?position=${position}`} />
        </div>
      </div>
      <Panel>
        <p className="text-sm text-ink-2 mb-3 max-w-3xl">
          <Term k="rating">Rating</Term> is a percentile among qualified {position}s ({r.data.model.qualify_plays}+ plays). It blends all three levels of stats:
          Beginner (box score), Intermediate (rates) and Advanced (opponent-adjusted efficiency). Use <b>Build your own</b> to set your own weight for each level, or open a level to weight its stats one by one. Click any column to sort. For box-score stats and every other position, see <a href="/stats" className="text-accent">Stats</a>.
        </p>
        <RankingsTable players={r.data.players} model={r.data.model} season={s} glossary={glossary} />
        <Source meta={r.meta} extra={`Model ${r.data.model.model_version}.`} />
      </Panel>
    </div>
  );
}
