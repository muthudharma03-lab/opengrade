"""Build the small read-only database the hosted API serves.

python -m pipeline.serve_db  ->  data/serving.duckdb  +  data/serving.version

The full warehouse (~400 MB) keeps every raw table. The API only needs the
finished tables below, which fit in about 40 MB, small enough for free hosting.
"""
from __future__ import annotations

import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "warehouse.duckdb"
OUT = ROOT / "data" / "serving.duckdb"

TABLES = ["manifest", "model_meta", "ratings", "team_adj", "team_side", "team_redzone", "team_pace",
          "team_box", "team_weekly", "player_stats", "player_stats_d", "ol_unit", "map_pass", "map_rush"]
PLAYER_COLS = ["gsis_id", "display_name", "position", "latest_team", "college_name", "height", "weight",
               "birth_date", "draft_year", "draft_round", "draft_pick", "rookie_season"]


def main() -> None:
    tmp = OUT.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    con = duckdb.connect(str(tmp))
    con.execute(f"ATTACH '{SRC.as_posix()}' AS w (READ_ONLY)")
    for t in TABLES:
        con.execute(f"CREATE TABLE {t} AS SELECT * FROM w.{t}")
    con.execute(f"CREATE TABLE raw_players AS SELECT {', '.join(PLAYER_COLS)} FROM w.raw_players")
    n = con.execute("SELECT COUNT(*) FROM ratings").fetchone()[0]
    con.execute("DETACH w")
    con.execute("CHECKPOINT")
    con.close()
    os.replace(tmp, OUT)
    try:
        sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    except OSError:
        sha = ""
    version = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%MZ") + (f"-{sha}" if sha else "")
    (ROOT / "data" / "serving.version").write_text(version + "\n")
    print(f"wrote {OUT} ({OUT.stat().st_size / 1e6:.1f} MB, {n} ratings) version {version}")


if __name__ == "__main__":
    main()
