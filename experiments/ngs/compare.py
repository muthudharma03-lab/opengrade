"""Local experiment: how good are our left/middle/right lanes?

Takes exact throw spots digitized from Next Gen Stats pass charts, matches each
dot to the same pass in nflverse play-by-play, and reports:
  * how many dots matched a real play,
  * how close the chart depth is to nflverse air yards,
  * where on the field nflverse's "left / middle / right" labels really fall,
  * how much sideline detail the lanes throw away.

LOCAL ONLY. The chart data belongs to the NFL. It is never committed (see
.gitignore), never loaded by the API, and never shown on the live site.

Your friend's matched_pass_<season>.parquet files (see fetch.py) already carry
nflverse game_id and play_id, so they join straight to our plays. Other files are
matched by game, passer, depth and result.

Usage (from the project folder):
    python -m experiments.ngs.compare experiments/ngs/data/charts.csv
    python -m experiments.ngs.compare --demo        # fake dots, to test the script

Expected input (CSV or Parquet), one row per dot. Rename columns in COLUMNS
below if your friend's package uses different names.
    season, week   which game
    team           passer's team abbreviation (e.g. TB)
    passer         passer name, any format ("Baker Mayfield" or "B.Mayfield")
    x              yards across the field from the middle (left negative, right positive)
    y              yards past the line of scrimmage (air yards; negative = behind)
    result         complete / incomplete / touchdown / interception
If x is measured from the left sideline instead (0 to 53.3), set X_FROM_SIDELINE = True.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

ROOT = Path(__file__).resolve().parents[2]
DB = ROOT / "data" / "warehouse.duckdb"
OUT = Path(__file__).resolve().parent / "out"

COLUMNS = {"season": "season", "week": "week", "team": "team", "passer": "passer",
           "x": "x", "y": "y", "result": "result"}
X_FROM_SIDELINE = False
HALF_WIDTH = 160 / 3 / 2        # 26.67 yards from the middle to a sideline
HASH = 3.08                     # NFL hash marks: 18 ft 6 in apart
NUMBERS = HALF_WIDTH - 12       # tops of the yard-line numbers, 12 yd from the sideline
MAX_DEPTH_GAP = 3.0             # a dot more than 3 yards from the play's air yards is not a match


def norm_result(s: pd.Series) -> pd.Series:
    s = s.astype(str).str.lower().str.strip()
    return np.select(
        [s.str.startswith("int"), s.str.startswith("t"), s.str.startswith("inc"), s.str.startswith("c")],
        ["INT", "TD", "INC", "COMP"], "UNK")


def passer_key(name: pd.Series) -> pd.Series:
    """'Baker Mayfield' and 'B.Mayfield' both become 'b.mayfield'."""
    n = name.astype(str).str.strip().str.lower()
    full = n.str.contains(" ") & ~n.str.contains(r"\.")
    first, last = n.str.split(" ", n=1).str[0], n.str.split(" ", n=1).str[-1]
    return np.where(full, first.str[0] + "." + last.str.replace(" ", ""), n.str.replace(" ", ""))


# Guesses for the spot columns, used when COLUMNS' names aren't in the file.
X_GUESSES = ["x", "pass_x", "x_coord", "field_x", "land_x", "target_x", "ngs_x"]
Y_GUESSES = ["y", "pass_y", "y_coord", "field_y", "land_y", "target_y", "ngs_y", "air_yards_ngs"]


def load_ngs(path: Path) -> pd.DataFrame:
    df = pd.read_parquet(path) if path.suffix == ".parquet" else pd.read_csv(path)
    df = df.rename(columns={v: k for k, v in COLUMNS.items() if v in df.columns})
    for key, guesses in (("x", X_GUESSES), ("y", Y_GUESSES)):
        if key not in df.columns:
            hit = next((g for g in guesses if g in df.columns), None)
            if hit is None:
                sys.exit(f"Can't find the {key} spot column. The file has: {', '.join(df.columns)}\n"
                         f"Set COLUMNS['{key}'] at the top of this file to the right name.")
            df = df.rename(columns={hit: key})
    if {"game_id", "play_id"} <= set(df.columns):
        return df                       # already matched to plays: we join on ids
    missing = set(COLUMNS) - set(df.columns)
    if missing:
        sys.exit(f"Input is missing columns {sorted(missing)}. The file has: {', '.join(df.columns)}\n"
                 "Edit COLUMNS at the top of this file.")
    if X_FROM_SIDELINE:
        df["x"] = df["x"] - HALF_WIDTH
    df["result"] = norm_result(df["result"])
    df["pkey"] = passer_key(df["passer"])
    return df


def load_pbp(seasons: list[int]) -> pd.DataFrame:
    con = duckdb.connect(str(DB), read_only=True)
    df = con.execute(f"""
        SELECT season, week, game_id, play_id, posteam AS team, passer_player_name AS passer,
               air_yards, pass_location,
               CASE WHEN interception = 1 THEN 'INT' WHEN pass_touchdown = 1 THEN 'TD'
                    WHEN complete_pass = 1 THEN 'COMP' ELSE 'INC' END AS result
        FROM raw_pbp
        WHERE season IN ({','.join(map(str, seasons))}) AND pass_attempt = 1 AND sack = 0
          AND COALESCE(two_point_attempt, 0) = 0 AND air_yards IS NOT NULL""").df()
    df["pkey"] = passer_key(df["passer"])
    return df


def match(ngs: pd.DataFrame, pbp: pd.DataFrame) -> pd.DataFrame:
    """Pair dots with plays inside each game and passer. Cost = depth gap, outcome must agree."""
    if {"game_id", "play_id"} <= set(ngs.columns):     # the friend's files are already matched
        n = ngs[["game_id", "play_id", "x", "y"]].copy()
        n["play_id"] = pd.to_numeric(n.play_id, errors="coerce")
        p = pbp.assign(play_id=pd.to_numeric(pbp.play_id, errors="coerce"))
        return n.merge(p, on=["game_id", "play_id"], how="inner")
    rows = []
    for key, dots in ngs.groupby(["season", "week", "team", "pkey"]):
        plays = pbp[(pbp.season == key[0]) & (pbp.week == key[1]) & (pbp.team == key[2]) & (pbp.pkey == key[3])]
        if plays.empty:
            continue
        dy, py = dots.y.to_numpy(float), plays.air_yards.to_numpy(float)
        dr, pr = dots.result.to_numpy(str), plays.result.to_numpy(str)
        gap = np.abs(dy[:, None] - py[None, :])
        bad = (dr[:, None] != pr[None, :]) & (dr[:, None] != "UNK")
        cost = gap + np.where(bad, 100.0, 0.0)
        r, c = linear_sum_assignment(cost)
        for i, j in zip(r, c):
            if cost[i, j] <= MAX_DEPTH_GAP:
                d, p = dots.iloc[i], plays.iloc[j]
                rows.append({"season": key[0], "week": key[1], "team": key[2], "passer": p.passer,
                             "game_id": p.game_id, "play_id": p.play_id, "x": d.x, "y": d.y,
                             "air_yards": p.air_yards, "pass_location": p.pass_location, "result": p.result})
    return pd.DataFrame(rows)


def lane_of(x: np.ndarray, cut: float) -> np.ndarray:
    return np.where(x < -cut, "left", np.where(x > cut, "right", "middle"))


def report(ngs: pd.DataFrame, m: pd.DataFrame) -> None:
    print(f"\nDots loaded: {len(ngs):,}   matched to a play: {len(m):,} ({len(m) / max(len(ngs), 1):.0%})")
    if m.empty:
        print("Nothing matched. Check team abbreviations, week numbers and passer names.")
        return
    err = (m.y - m.air_yards).abs()
    print(f"Depth check: chart depth vs nflverse air yards, median gap {err.median():.1f} yd, "
          f"90% within {err.quantile(.9):.1f} yd")

    lab = m.dropna(subset=["pass_location"])
    print("\nWhere nflverse's labels really are (yards from the middle, - = left):")
    for loc in ("left", "middle", "right"):
        x = lab.x[lab.pass_location == loc]
        if len(x):
            print(f"  {loc:<6} n={len(x):<5} median {x.median():+6.1f}   middle 80%: {x.quantile(.1):+6.1f} to {x.quantile(.9):+6.1f}")

    cuts = np.arange(1.0, 20.01, 0.5)
    agree = [(lane_of(lab.x.values, c) == lab.pass_location.values).mean() for c in cuts]
    best = cuts[int(np.argmax(agree))]
    print("\nIf 'middle' meant everything within N yards of the center, how often would labels agree?")
    for name, c in (("between the hashes", HASH), ("between the numbers", NUMBERS), ("best fit", best)):
        a = (lane_of(lab.x.values, c) == lab.pass_location.values).mean()
        print(f"  {name:<20} ({c:4.1f} yd): {a:.0%}")
    print(pd.crosstab(lab.pass_location, lane_of(lab.x.values, best), rownames=["nflverse"],
                      colnames=[f"chart, cut {best:.1f} yd"]).to_string())

    # How much does the lane drawing on our map miss by? Our map puts each lane at a fixed spot.
    ours = lab.pass_location.map({"left": -17.8, "middle": 0.0, "right": 17.8})
    print(f"\nOur map draws lanes at -17.8 / 0 / +17.8 yd. Typical miss vs the real spot: "
          f"{(ours - lab.x).abs().median():.1f} yd (median), {(ours - lab.x).abs().quantile(.9):.1f} yd (90%).")
    centers = lab.groupby("pass_location").x.median()
    fitted = lab.pass_location.map(centers)
    print(f"Using each lane's real median instead ({', '.join(f'{k} {v:+.1f}' for k, v in centers.items())}): "
          f"{(fitted - lab.x).abs().median():.1f} yd median miss.")

    OUT.mkdir(exist_ok=True)
    m.to_csv(OUT / "matched.csv", index=False)
    print(f"\nMatched plays saved to {OUT / 'matched.csv'} (local only, not committed).")


def demo_data(pbp: pd.DataFrame, n_games: int = 30, seed: int = 0) -> pd.DataFrame:
    """Fake chart dots from real plays: sideline spot drawn from the lane, depth with 0.5 yd noise."""
    rng = np.random.default_rng(seed)
    games = pbp[["season", "week", "team", "pkey"]].drop_duplicates().sample(n_games, random_state=seed)
    d = pbp.merge(games).dropna(subset=["pass_location"]).copy()
    lo = d.pass_location.map({"left": -HALF_WIDTH + 2, "middle": -6.0, "right": 6.0})
    hi = d.pass_location.map({"left": -6.0, "middle": 6.0, "right": HALF_WIDTH - 2})
    d["x"] = rng.uniform(lo, hi)
    d["y"] = d.air_yards + rng.normal(0, 0.5, len(d))
    keep = rng.random(len(d)) < 0.9          # charts miss some throws
    return d.loc[keep, ["season", "week", "team", "passer", "pkey", "x", "y", "result"]]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("path", nargs="?", type=Path, help="CSV or Parquet of digitized chart dots")
    ap.add_argument("--demo", action="store_true", help="run on fake dots to test the script")
    a = ap.parse_args()
    if a.demo:
        pbp = load_pbp([2025])
        ngs = demo_data(pbp)
        print("DEMO: fake dots built from real plays, so the numbers only test the script.")
    elif a.path:
        ngs = load_ngs(a.path)
        if "season" in ngs.columns:
            seasons = ngs.season.unique().tolist()
        else:                                  # nflverse game ids start with the season
            seasons = ngs.game_id.astype(str).str[:4].astype(int).unique().tolist()
        pbp = load_pbp(sorted(int(x) for x in seasons))
    else:
        ap.error("give a file path or --demo")
    report(ngs, match(ngs, pbp))


if __name__ == "__main__":
    main()
