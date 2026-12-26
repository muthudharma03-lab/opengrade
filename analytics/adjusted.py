"""Adjusted Efficiency: our open, DVOA-style team rating.

For each season we fit one ridge regression over every offensive play:

    EPA = league_avg + offense[team] + defense[opponent] + home_field + noise

The offense coefficient is how many EPA per play a team adds beyond average
after accounting for the defenses it faced, and vice versa. We report both
per 100 plays and flip defense so higher is always better. Ridge (L2)
shrinkage keeps early-season numbers from swinging on a few games.

Special teams: EPA on kicks, punts and returns per game (not opponent
adjusted, since special-teams units face few repeated opponents).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.linear_model import Ridge

ALPHA = 400.0   # ridge strength; best of a grid in leave-one-week-out CV, 2021-25 (see validate.py)


def fit_season(df: pd.DataFrame, alpha: float = ALPHA, kind: str = "all") -> pd.DataFrame:
    if kind == "pass":
        df = df[df.dropback]
    elif kind == "rush":
        df = df[~df.dropback]
    teams = sorted(set(df.posteam) | set(df.defteam))
    idx = {t: i for i, t in enumerate(teams)}
    n, k = len(df), len(teams)
    rows = np.arange(n)
    off = sparse.csr_matrix((np.ones(n), (rows, df.posteam.map(idx))), shape=(n, k))
    de = sparse.csr_matrix((np.ones(n), (rows, df.defteam.map(idx))), shape=(n, k))
    home = sparse.csr_matrix((df.posteam.eq(df.home_team).astype(float).values * 2 - 1).reshape(-1, 1))
    X = sparse.hstack([off, de, home]).tocsr()
    m = Ridge(alpha=alpha, fit_intercept=True).fit(X, df.epa.values)
    c = m.coef_
    return pd.DataFrame({
        "team": teams,
        f"off_adj_{kind}": c[:k],
        f"def_adj_{kind}": -c[k:2 * k],   # flipped: higher = better defense
    })


def adjusted_table(con) -> pd.DataFrame:
    plays = con.execute("""SELECT season, posteam, defteam, home_team, epa, dropback
                           FROM plays WHERE season_type='REG'""").df()
    out = []
    for season, g in plays.groupby("season"):
        t = fit_season(g)
        for kind in ("pass", "rush"):
            t = t.merge(fit_season(g, kind=kind), on="team")
        t["season"] = season
        out.append(t)
    adj = pd.concat(out)

    st = con.execute("""
        WITH x AS (
          SELECT season, posteam AS team, game_id, epa FROM st_plays WHERE season_type='REG'
          UNION ALL
          SELECT season, defteam, game_id, -epa FROM st_plays WHERE season_type='REG')
        SELECT season, team, SUM(epa) / COUNT(DISTINCT game_id) AS st_epa_game
        FROM x GROUP BY ALL""").df()
    vol = con.execute("""SELECT season, team,
            MAX(plays / games) FILTER (WHERE side='offense') AS off_pg,
            MAX(plays / games) FILTER (WHERE side='defense') AS def_pg
            FROM team_side GROUP BY ALL""").df()
    adj = adj.merge(st, on=["season", "team"]).merge(vol, on=["season", "team"])
    # Net points per game vs an average team on a neutral schedule.
    adj["team_eff_game"] = adj.off_adj_all * adj.off_pg + adj.def_adj_all * adj.def_pg + adj.st_epa_game
    for col in [c for c in adj.columns if c.startswith(("off_adj", "def_adj"))]:
        adj[col + "_100"] = adj[col] * 100
    for col in ["off_adj_all", "def_adj_all", "st_epa_game", "team_eff_game"]:
        adj[col + "_rank"] = adj.groupby("season")[col].rank(ascending=False, method="min").astype(int)
    return adj
