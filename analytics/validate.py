"""Reproduce the ridge-strength choice for Adjusted Efficiency.

python -m analytics.validate
Leave-one-week-out on 2021-2025: fit on all other weeks, predict each held-out
week's team-vs-team EPA per play, report weighted MSE per alpha.
"""
import duckdb
import numpy as np

from .adjusted import fit_season
from .run import DB


def main():
    con = duckdb.connect(str(DB), read_only=True)
    p = con.execute("""SELECT season, week, posteam, defteam, home_team, epa, dropback FROM plays
                       WHERE season_type='REG' AND season BETWEEN 2021 AND 2025""").df()
    for a in [10, 50, 150, 400, 1000, 3000]:
        errs = []
        for _, g in p.groupby("season"):
            for w in range(1, 19, 3):
                tr, te = g[g.week != w], g[g.week == w]
                t = fit_season(tr, alpha=a).set_index("team")
                gm = te.groupby(["posteam", "defteam"]).epa.agg(["mean", "size"]).reset_index()
                pred = tr.epa.mean() + gm.posteam.map(t.off_adj_all) - gm.defteam.map(t.def_adj_all)
                errs.append(np.average((gm["mean"] - pred) ** 2, weights=gm["size"]))
        print(f"alpha={a:>5}  mse={np.mean(errs):.5f}")


if __name__ == "__main__":
    main()
