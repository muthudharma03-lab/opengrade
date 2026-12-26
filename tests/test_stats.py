"""Check our play-by-play season totals against nflverse's official weekly stats (2022-2024).

Counting stats must match for (nearly) every player. Yardage can differ by a few yards
for a few players because of laterals and scoring changes, so we allow a small share of misses.
"""
from pathlib import Path

import duckdb
import pytest

DB = Path(__file__).resolve().parents[1] / "data" / "warehouse.duckdb"
SQL = """
WITH o AS (
  SELECT player_id, season, SUM({off}) AS v FROM raw_player_week
  WHERE season_type = 'REG' AND season BETWEEN 2022 AND 2024 GROUP BY ALL)
SELECT COUNT(*), SUM((ABS(COALESCE(o.v, 0) - COALESCE(s.{ours}, 0)) <= 0.5)::INT)
FROM o JOIN player_stats s USING (player_id, season)
WHERE COALESCE(o.v, 0) + COALESCE(s.{ours}, 0) <> 0
"""

CASES = [  # (official column, our column, minimum share matching exactly)
    ("attempts", "att", 1.0), ("completions", "cmp", 1.0), ("passing_tds", "pass_td", 1.0),
    ("passing_interceptions", "ints", 1.0), ("sacks_suffered", "sacks_taken", 1.0),
    ("carries", "car", 1.0), ("rushing_yards", "rush_yds", 0.98),
    ("receptions", "rec", 1.0), ("receiving_yards", "rec_yds", 0.95), ("receiving_tds", "rec_td", 0.99),
    ("def_sacks", "sacks", 1.0), ("def_qb_hits", "qb_hits", 0.99), ("def_interceptions", "def_int", 1.0),
    ("def_pass_defended", "pd", 0.99), ("def_tackle_assists", "ast", 0.98),
]


@pytest.fixture(scope="module")
def con():
    c = duckdb.connect(str(DB), read_only=True)
    yield c
    c.close()


@pytest.mark.parametrize("off,ours,need", CASES)
def test_matches_official(con, off, ours, need):
    n, ok = con.execute(SQL.format(off=off, ours=ours)).fetchone()
    assert n > 100, f"too few rows compared for {ours}"
    assert ok / n >= need, f"{ours}: only {ok}/{n} match official {off}"


def test_tfl_2024(con):
    # Older weekly files count TFL differently; 2024 uses the same play-level credit as us.
    n, ok = con.execute(SQL.replace("2022 AND 2024", "2024 AND 2024").format(off="def_tackles_for_loss", ours="tfl")).fetchone()
    assert ok == n


def test_one_row_per_player_season(con):
    assert con.execute("SELECT COUNT(*) FROM (SELECT player_id, season FROM player_stats GROUP BY ALL HAVING COUNT(*) > 1)").fetchone()[0] == 0


def test_every_group_has_players(con):
    groups = {r[0] for r in con.execute("SELECT DISTINCT pos_group FROM player_stats WHERE season = 2025").fetchall()}
    assert {"QB", "RB", "WR", "TE", "OL", "EDGE", "DL", "LB", "CB", "S"} <= groups
