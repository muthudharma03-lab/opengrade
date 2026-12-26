"""Data-quality gates. Run with:  pytest -q"""
from pathlib import Path

import duckdb
import pytest

DB = Path(__file__).resolve().parents[1] / "data" / "warehouse.duckdb"


@pytest.fixture(scope="module")
def con():
    c = duckdb.connect(str(DB), read_only=True)
    yield c
    c.close()


def q(con, sql):
    return con.execute(sql).fetchall()


def test_no_duplicate_plays(con):
    assert q(con, "SELECT COUNT(*) - COUNT(DISTINCT (game_id, play_id)) FROM plays")[0][0] == 0


def test_every_raw_row_has_provenance(con):
    for t in ["raw_pbp", "raw_ftn", "raw_players", "raw_games"]:
        n = q(con, f"SELECT COUNT(*) FROM {t} WHERE _source IS NULL OR _license IS NULL OR _ingested_at IS NULL")[0][0]
        assert n == 0, t


def test_manifest_has_hash_for_every_file(con):
    assert q(con, "SELECT COUNT(*) FROM manifest WHERE sha256 IS NULL OR length(sha256) <> 64")[0][0] == 0


def test_full_seasons_have_272_regular_games(con):
    # 2021+ has 17 games x 32 teams / 2 = 272 regular-season games.
    rows = q(con, """SELECT season, COUNT(DISTINCT game_id) FROM raw_pbp
                     WHERE season_type='REG' AND season BETWEEN 2021 AND 2025 GROUP BY 1""")
    # 2022 has 271: the BUF-CIN Week 17 game was canceled after Damar Hamlin's injury.
    expected = {2022: 271}
    assert all(n == expected.get(s, 272) for s, n in rows), rows


@pytest.mark.parametrize("season", [2022, 2023, 2024])
def test_passing_yards_match_official_weekly_stats(con, season):
    """Our play-level totals must equal nflverse's official player stats."""
    rows = q(con, f"""
        WITH ours AS (
            SELECT passer_player_id AS id, SUM(passing_yards) AS yds FROM raw_pbp
            WHERE season={season} AND season_type='REG' AND passing_yards IS NOT NULL GROUP BY 1),
        official AS (
            SELECT player_id AS id, SUM(passing_yards) AS yds FROM raw_player_week
            WHERE season={season} AND season_type='REG' GROUP BY 1 HAVING SUM(passing_yards) > 1000)
        SELECT o.id, o.yds, u.yds FROM official o JOIN ours u USING (id)""")
    assert len(rows) >= 25
    bad = [r for r in rows if abs(r[1] - r[2]) > 1]
    assert not bad, bad[:5]


def test_adjusted_efficiency_is_centered(con):
    # Offense and defense coefficients should average ~0 each season.
    rows = q(con, "SELECT season, AVG(off_adj_all), AVG(def_adj_all) FROM team_adj GROUP BY 1")
    assert all(abs(o) < 1e-3 and abs(d) < 1e-3 for _, o, d in rows)


def test_adjusted_tracks_raw_epa(con):
    # Opponent adjustment should move teams, not scramble them.
    r = q(con, """SELECT CORR(a.off_adj_all, s.epa_play) FROM team_adj a
                  JOIN team_side s ON s.season=a.season AND s.team=a.team AND s.side='offense'""")[0][0]
    assert r > 0.9


def test_ratings_within_bounds(con):
    n = q(con, """SELECT COUNT(*) FROM ratings WHERE rating < 0 OR rating > 100
                  OR rating_lo > rating + 1e-9 OR rating_hi < rating - 1e-9""")[0][0]
    assert n == 0


def test_map_rows_have_lane_and_depth(con):
    assert q(con, "SELECT COUNT(*) FROM map_pass WHERE lane IS NULL OR air_yards IS NULL OR x_approx IS NULL")[0][0] == 0
    assert q(con, "SELECT COUNT(*) FROM map_pass WHERE x_approx < -26.65 OR x_approx > 26.65")[0][0] == 0
