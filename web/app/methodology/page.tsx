import Link from "next/link";
import { api, Model } from "@/lib/api";
import { Panel } from "@/components/ui";

export const metadata = { title: "Methodology" };

type Src = { source: string; first_season: number | null; last_season: number | null; license: string; attribution: string; ingested_at: string };

export default async function Methodology() {
  const m = await api<Record<string, Model & { ridge_alpha?: number }>>("/api/methodology");
  const s = await api<{ sources: Src[] }>("/api/meta");
  const pos = ["QB", "WR", "TE", "RB"].map((p) => m.data[p]).filter(Boolean);
  return (
    <div className="space-y-6 max-w-4xl">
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
          <li>Each position has components, each an average of a per-play value (for example EPA per dropback, CPOE per attempt).</li>
          <li>EPA-based components add back the opposing defense&apos;s Adjusted Efficiency, so production against good defenses counts for more.</li>
          <li>Empirical-Bayes shrinkage pulls small samples toward the position average in proportion to their noise. Each component gets a standard error, which becomes the rating&apos;s 80% range.</li>
          <li>Weights are fit (non-negative least squares, pulled toward equal weights, strength chosen by cross-validation) to predict the player&apos;s next-season efficiency, using only 2016–2021.</li>
          <li>The weighted score becomes a percentile among that season&apos;s qualified players at the position.</li>
        </ol>
      </Panel>

      <Panel title="Weights and out-of-sample validation (tested on 2022 onward)">
        <div className="overflow-x-auto">
          <table className="data">
            <thead><tr><th className="l">Pos</th><th className="l">Learned weights</th><th>Pairs</th><th>Rating → next-yr</th><th>Raw → next-yr</th><th>Rating yr-to-yr</th><th>Raw yr-to-yr</th></tr></thead>
            <tbody>{pos.map((p) => (
              <tr key={p.position}>
                <td className="l font-semibold">{p.position}</td>
                <td className="l text-xs" style={{ whiteSpace: "normal", minWidth: 280 }}>{Object.entries(p.weights).map(([k, w]) => <div key={k}>{p.labels[k]} <b className="num">{(w * 100).toFixed(0)}%</b></div>)}</td>
                <td className="num">{p.n_pairs}</td>
                <td className={`num ${p.rating_predicts_next_eff >= p.raw_predicts_next_eff ? "text-accent" : "text-warn"}`}>{p.rating_predicts_next_eff.toFixed(2)}</td>
                <td className="num">{p.raw_predicts_next_eff.toFixed(2)}</td>
                <td className="num">{p.rating_year_to_year.toFixed(2)}</td><td className="num">{p.raw_year_to_year.toFixed(2)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="text-sm text-ink-2 mt-3 space-y-2">
          <p>Numbers are correlations between this season and next season for players qualified in both. &quot;Raw&quot; is the unadjusted primary stat (EPA per dropback for QBs, receiving EPA per team dropback for WR/TE, EPA per carry for RBs). Green means our rating predicted next season at least as well as the raw stat.</p>
          <p><b>What this tells you honestly:</b> for QBs, opponent-adjusted EPA per dropback carries nearly all the signal, so the other components get little or no weight, and the rating predicts next season about as well as raw EPA per dropback, not better. For receivers, the rating is more stable year to year than raw production. The TE rating does not yet beat raw receiving value, so treat it as low confidence. Running back efficiency barely repeats from year to year for anyone, which is why RB ranges are very wide.</p>
        </div>
      </Panel>

      <Panel title="What public data can't measure">
        <ul className="list-disc pl-5 text-sm text-ink-2 space-y-1">
          <li>Exact sideline-to-sideline throw locations (we show the lane: left, middle, right).</li>
          <li>Routes run, separation, and blocking assignments, so no true yards per route run and no individual offensive line grades yet.</li>
          <li>Coverage responsibility for individual defenders. Defensive player ratings are not published until we can do them honestly.</li>
        </ul>
      </Panel>

      <Panel title="Data sources and licenses">
        <table className="data">
          <thead><tr><th className="l">Dataset</th><th className="l">Seasons</th><th className="l">License</th><th className="l">Credit</th><th className="l">Last pulled</th></tr></thead>
          <tbody>{s.data.sources.map((x) => (
            <tr key={x.source}><td className="l">{x.source}</td><td className="l">{x.first_season ? `${x.first_season}–${x.last_season}` : "all"}</td>
              <td className="l">{x.license}</td><td className="l">{x.attribution}</td><td className="l num">{x.ingested_at.slice(0, 10)}</td></tr>
          ))}</tbody>
        </table>
        <p className="text-xs text-ink-3 mt-2">FTN charting data is CC-BY-SA 4.0. Any dataset we publish that is derived from it carries the same license. See the <Link href="/glossary" className="text-accent">Glossary</Link> for every stat definition.</p>
      </Panel>
    </div>
  );
}
