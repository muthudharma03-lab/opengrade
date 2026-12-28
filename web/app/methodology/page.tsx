import Link from "next/link";
import { SortTable } from "@/components/SortTable";
import { api, Model } from "@/lib/api";
import { Panel } from "@/components/ui";

export const metadata = { title: "Methodology" };

type Src = { source: string; first_season: number | null; last_season: number | null; license: string; attribution: string; ingested_at: string };

export default async function Methodology() {
  const m = await api<Record<string, Model & { ridge_alpha?: number }>>("/api/methodology");
  const s = await api<{ sources: Src[] }>("/api/meta");
  const pos = ["QB", "WR", "TE", "RB"].map((p) => m.data[p]).filter(Boolean);
  return (
    <div className="space-y-6 max-w-6xl">
      <h1 className="font-display text-4xl font-bold uppercase">Methodology</h1>
      <p className="text-ink-2">OpenGrade ratings are <b>statistical</b>, built only from public play-by-play data. They are not film grades, and we don&apos;t claim they measure everything a scout sees. Every formula and weight is on this page.</p>

      <Panel title="Team ratings: Adjusted Efficiency">
        <div className="space-y-2 text-sm text-ink-2">
          <p>For each season we fit one ridge regression over every offensive play: <span className="num text-ink">EPA = average + offense[team] + defense[opponent] + home field</span>. The offense number is how many expected points per play a team adds beyond average after accounting for the defenses it faced. Defense is the same, with the sign flipped so higher is better.</p>
          <p>Ridge strength α = {m.data.TEAM?.ridge_alpha}, chosen by leave-one-week-out cross-validation on 2021–2025: it best predicted each held-out week&apos;s team-vs-team EPA. Special teams is EPA on kicks, punts and returns per game, not opponent-adjusted. Team Efficiency combines all three into net points per game.</p>
          <p>This follows the same idea as DVOA (opponent-adjusted efficiency against a league baseline), but it is our own open model, not FTN&apos;s DVOA.</p>
        </div>
      </Panel>

      <Panel title="Player ratings">
        <ol className="list-decimal pl-5 space-y-1.5 text-sm text-ink-2">
          <li>Every rating blends three levels of stats, the same ones on the Stats page. <b>Beginner</b> is the box score (yards, touchdowns, receptions). <b>Intermediate</b> is rates (completion %, yards per carry, catch %). <b>Advanced</b> is the opponent-adjusted efficiency model described in steps 2–4.</li>
          <li>Beginner and Intermediate stats become z-scores against that season&apos;s qualified players at the position (flipped where lower is better, like interceptions) and are averaged within each level. All three levels are then put on the same scale.</li>
          <li>Each level gets at least 20% of the weight. The remaining 40% is learned from which levels best predict the player&apos;s next season on all three levels, using only 2016–2021.</li>
          <li>The Advanced level has parts, each an average of a per-play value (for example EPA per dropback, CPOE per attempt).</li>
          <li>EPA-based components add back the opposing defense&apos;s Adjusted Efficiency, so production against good defenses counts for more.</li>
          <li>Empirical-Bayes shrinkage pulls small samples toward the position average in proportion to their noise. Each part gets a standard error. That sample-size noise, applied to the two per-play levels (Intermediate and Advanced), becomes the rating&apos;s 80% range. Beginner season totals are counted, not estimated.</li>
          <li>Weights inside the Advanced level are fit (non-negative least squares, pulled toward equal weights, strength chosen by cross-validation) to predict next-season efficiency, using only 2016–2021.</li>
          <li>The blended score becomes a percentile among that season&apos;s qualified players at the position.</li>
        </ol>
      </Panel>

      <Panel title="Weights and out-of-sample validation (tested on 2022 onward)">
        <div className="overflow-x-auto">
          <SortTable cols={[
            { key: "pos", label: "Pos", l: true, desc: false },
            { key: "levels", label: "Level weights", l: true, title: "Sorts by Advanced weight" },
            { key: "adv", label: "Inside Advanced", l: true, title: "Sorts by top part weight" },
            { key: "pairs", label: "Pairs" },
            { key: "all", label: "Rating → next yr", title: "Rating vs next season on all three levels" },
            { key: "advonly", label: "Advanced only → next yr" },
            { key: "begonly", label: "Beginner only → next yr" },
            { key: "eff", label: "Rating → next eff." },
            { key: "raw", label: "Raw → next eff." },
            { key: "yy", label: "Rating yr-to-yr" },
          ]} rows={pos.map((p) => {
            const best = Math.max(p.advanced_only_predicts_next_all ?? 0, p.beginner_only_predicts_next_all ?? 0);
            return {
              id: p.position,
              sort: { pos: p.position, levels: p.tier_weights?.advanced, adv: Math.max(...Object.values(p.weights)), pairs: p.n_pairs,
                all: p.rating_predicts_next_all, advonly: p.advanced_only_predicts_next_all, begonly: p.beginner_only_predicts_next_all,
                eff: p.rating_predicts_next_eff, raw: p.raw_predicts_next_eff, yy: p.rating_year_to_year },
              cells: {
                pos: <b>{p.position}</b>,
                levels: <div className="text-xs" style={{ whiteSpace: "normal", minWidth: 150 }}>{Object.entries(p.tier_weights ?? {}).map(([k, w]) => <div key={k} className="capitalize">{k} <b className="num">{(w * 100).toFixed(0)}%</b></div>)}</div>,
                adv: <div className="text-xs" style={{ whiteSpace: "normal", minWidth: 240 }}>{Object.entries(p.weights).map(([k, w]) => <div key={k}>{p.labels[k]} <b className="num">{(w * 100).toFixed(0)}%</b></div>)}</div>,
                pairs: p.n_pairs,
                all: <span className={(p.rating_predicts_next_all ?? 0) >= best - 0.02 ? "text-good" : "text-bad"}>{p.rating_predicts_next_all?.toFixed(2)}</span>,
                advonly: p.advanced_only_predicts_next_all?.toFixed(2), begonly: p.beginner_only_predicts_next_all?.toFixed(2),
                eff: p.rating_predicts_next_eff.toFixed(2), raw: p.raw_predicts_next_eff.toFixed(2), yy: p.rating_year_to_year.toFixed(2),
              },
            };
          })} />
        </div>
        <div className="text-sm text-ink-2 mt-3 space-y-2">
          <p>Numbers are correlations between this season and next season for players qualified in both, on 2022 onward only. &quot;Next yr&quot; means the player&apos;s next season on all three levels together. &quot;Next eff.&quot; is the old test: next season&apos;s primary efficiency stat (EPA per dropback for QBs, receiving EPA per team dropback for WR/TE, EPA per carry for RBs). Blue means the blend predicted at least as well as the best single level, within 0.02.</p>
          <p><b>What this tells you honestly:</b> blending the three levels predicts the next season about as well as or a little better than any one level alone, and it is steadier year to year. The exceptions are TE and RB, where Beginner stats alone (mostly volume) predict slightly better than the blend. Volume tends to repeat more than efficiency for those positions. Running back efficiency barely repeats for anyone, which is why RB ranges stay wide. For pure efficiency, the blend predicts about as well as raw EPA, not better.</p>
        </div>
      </Panel>

      <Panel title="What public data can't measure">
        <ul className="list-disc pl-5 text-sm text-ink-2 space-y-1">
          <li>Exact sideline-to-sideline throw locations (we show the lane: left, middle, right).</li>
          <li>Routes run, separation, and blocking assignments, so no true yards per route run and no individual offensive line grades yet.</li>
          <li>Coverage responsibility for individual defenders, true pressures, and block win rates. Defensive and line players get Beginner / Intermediate / Advanced stats on the Stats page, but no 0–100 rating until we can do it honestly.</li>
        </ul>
      </Panel>

      <Panel title="Data sources and licenses">
        <div className="overflow-x-auto"><SortTable cols={[
          { key: "source", label: "Dataset", l: true, desc: false },
          { key: "seasons", label: "Seasons", l: true, desc: false },
          { key: "license", label: "License", l: true, desc: false },
          { key: "credit", label: "Credit", l: true, desc: false },
          { key: "pulled", label: "Last pulled", l: true },
        ]} rows={s.data.sources.map((x) => ({
          id: x.source,
          sort: { source: x.source, seasons: x.first_season ?? 0, license: x.license, credit: x.attribution, pulled: x.ingested_at },
          cells: { source: x.source, seasons: x.first_season ? `${x.first_season}–${x.last_season}` : "all", license: x.license, credit: x.attribution, pulled: x.ingested_at.slice(0, 10) },
        }))} /></div>
        <p className="text-xs text-ink-3 mt-2">FTN charting data is CC-BY-SA 4.0. Any dataset we publish that is derived from it carries the same license. See the <Link href="/glossary" className="text-accent">Glossary</Link> for every stat definition.</p>
      </Panel>
    </div>
  );
}
