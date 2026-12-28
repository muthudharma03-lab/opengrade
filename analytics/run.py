"""Build every analytics table.  python -m analytics.run"""
import json
from pathlib import Path

import duckdb
import pandas as pd

from .adjusted import adjusted_table, ALPHA
from .ratings import position_ratings, MODEL_VERSION
from .tables import ALL
from .maps import build_maps
from .player_stats import ALL as STATS_SQL
from .team_box import TEAM_BOX, TEAM_WEEKLY

DB = Path(__file__).resolve().parents[1] / "data" / "warehouse.duckdb"


def main():
    con = duckdb.connect(str(DB))
    con.execute("PRAGMA disable_progress_bar")
    have = {r[0] for r in con.execute("SELECT table_name FROM information_schema.tables").fetchall()}
    missing = [t for t in ("raw_pbp", "raw_players", "raw_games", "raw_snaps") if t not in have]
    if missing:
        raise SystemExit(f"Missing data tables: {', '.join(missing)}. Run  python -m pipeline.ingest  first "
                         f"(or  python -m pipeline.ingest --only snaps  if only raw_snaps is missing).")
    for q in ALL:
        con.execute(q)
    con.execute(TEAM_BOX)
    con.execute(TEAM_WEEKLY)
    adj = adjusted_table(con)
    con.register("adj_df", adj)
    con.execute("CREATE OR REPLACE TABLE team_adj AS SELECT * FROM adj_df")
    for q in STATS_SQL:          # season stats feed the beginner/intermediate parts of the ratings
        con.execute(q)
    metas, frames = [], []
    for pos in ["QB", "WR", "TE", "RB"]:
        df, meta = position_ratings(con, pos)
        frames.append(df)
        metas.append(meta)
        print(pos, json.dumps(meta))
    ratings = pd.concat(frames, ignore_index=True)
    con.register("r_df", ratings)
    con.execute("CREATE OR REPLACE TABLE ratings AS SELECT * FROM r_df")
    con.execute("CREATE OR REPLACE TABLE model_meta (position TEXT, meta JSON)")
    for m in metas:
        con.execute("INSERT INTO model_meta VALUES (?, ?)", [m["position"], json.dumps(m)])
    con.execute("INSERT INTO model_meta VALUES ('TEAM', ?)",
                [json.dumps({"model_version": "adjusted-v1.0", "ridge_alpha": ALPHA})])
    build_maps(con)
    con.close()


if __name__ == "__main__":
    main()
