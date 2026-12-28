# OpenGrade

Transparent NFL analytics built on public data: opponent-adjusted team efficiency
(an open, DVOA-style model), explainable QB/WR/TE/RB ratings with uncertainty
ranges, and pass/target/rush maps. "OpenGrade" is a placeholder name.

## Run it

Needs Python 3.11+ and Node 20+.

```bash
pip install -r requirements.txt
python -m pipeline.ingest --seasons 2016-2026   # ~25 s, downloads nflverse files into data/
python -m analytics.run                          # team ratings, player ratings, map tables
python -m pytest -q tests                        # data-quality gates (13 checks)

uvicorn api.main:app --port 8000                 # API at http://localhost:8000/docs
cd web && npm install && npx next build && npx next start -p 3000
```

Open http://localhost:3000. The web app forwards `/api/*` to the API (set
`API_URL` if the API isn't on port 8000). `./refresh.sh` does the whole nightly
refresh; run it from cron or a GitHub Actions schedule.

## Put it online

See [DEPLOY.md](DEPLOY.md). Free hosting on Vercel (website) and Render (API), with a nightly
GitHub Action that refreshes the data, and automatic redeploys when you push to `main`.

## Layout

| Folder | What it does |
| --- | --- |
| `pipeline/` | Downloads nflverse releases (play-by-play, FTN charting, snap counts, rosters, players, schedules) into DuckDB. Every row carries `_source`, `_source_url`, `_license`, `_ingested_at`; a `manifest` table stores each file's SHA-256 and Last-Modified. Failed downloads are reported, never substituted. |
| `analytics/tables.py` | Clean `plays` table and team stats (EPA, success rate, PROE, explosive rate, points per drive, 3rd down, red zone, turnovers, pace). |
| `analytics/adjusted.py` | Adjusted Efficiency: one ridge regression per season, EPA ~ offense + defense + home. `validate.py` reproduces the α choice. |
| `analytics/ratings.py` | Player ratings: opponent adjustment, empirical-Bayes shrinkage, weights learned on 2016–21 and tested on 2022+, percentile scale with 80% ranges. |
| `analytics/maps.py` | Pass map rows (exact depth, lane-only width) and rush rows by gap. |
| `api/` | FastAPI, read-only over the warehouse. `glossary.py` holds every stat definition. |
| `web/` | Next.js 16 + Tailwind. Pages: home, teams, team detail, stats (beginner / intermediate / advanced for QB, RB, WR, TE, OL, EDGE, DL, LB, CB, S), ratings (with build-your-own weights and metric overlap), player profiles with maps, methodology, glossary. |
| `tests/` | Data gates: no duplicate plays, provenance on every row, game counts, passing yards match official stats, ratings in bounds, API smoke tests. |

## Honest status

* QB rating predicts next season about as well as raw EPA per dropback (0.45 vs 0.45), not better.
* WR rating predicts slightly better (0.45 vs 0.44) and is much more stable year to year (0.60 vs 0.44).
* TE rating is below raw receiving value (0.34 vs 0.38). Treat as low confidence.
* RB efficiency barely repeats for anyone (0.08 vs 0.03), so RB ranges are very wide.
* No defensive or offensive-line player ratings yet. Public data can't support them honestly.
  Those positions get box-score and per-snap stats instead.
* Pass-block and run-block win rates, true pressures, and coverage stats are private (ESPN, PFF,
  and other charting). "Pressures" on this site means sacks + QB hits, and the site says so.
* Season stats are rebuilt from play-by-play and checked against nflverse's official weekly
  stats in `tests/test_stats.py`. Counting stats match exactly; a few players' yardage differs
  by a few yards because of laterals and stat corrections.
* The plan called for PostgreSQL for serving. For now the API reads DuckDB directly, which is
  fast at this size and keeps setup to zero. Move to Postgres when the site needs concurrent writes.

## Licenses

nflverse data is CC-BY 4.0. FTN charting is CC-BY-SA 4.0 and must be credited
"FTN Data via nflverse"; datasets we publish that derive from it carry the same license.
Snap counts come from Pro Football Reference via nflverse.
