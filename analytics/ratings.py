"""OpenGrade Analytical Ratings for QB, WR, TE and RB.

Method (documented on the Methodology page):
1. Each position has a few components. Each component is an average of a
   per-play value, e.g. EPA per dropback or CPOE per attempt.
2. Opponent adjustment: EPA values add back the opponent defense's
   Adjusted Efficiency for that play type, so EPA against a great defense
   counts for more.
3. Empirical-Bayes shrinkage: a small sample is pulled toward the position
   average in proportion to how noisy it is. Each component also gets a
   posterior standard deviation, which becomes the rating's interval.
4. Component weights are fit (non-negative least squares) to predict the
   player's NEXT-season efficiency, so the weights are learned, not hand-picked.
5. The weighted score is converted to a 0-100 percentile of the position's
   talent distribution, so 50 = the average qualified player that season.
6. Honest validation: weights are fit on 2016-2021 seasons only and
   tested on 2022 onward, so the reported accuracy is out-of-sample.

Version 2 blends three levels of stats (the same Beginner / Intermediate /
Advanced lists the Stats page uses):
  * Beginner: box-score stats (yards, TDs, receptions ...), as z-scores vs
    that season's qualified players at the position, averaged.
  * Intermediate: rate stats (completion %, yards per carry ...), same way.
  * Advanced: the opponent-adjusted, shrunk efficiency model above.
Each level is standardized within the season. The 80% range comes from
sample-size noise in the two per-play levels. Every level gets at least 20%
of the weight; the other 40% is learned from what best predicts the player's
next season on all three levels (2016-2021 training only).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.optimize import nnls
from scipy.stats import norm

from api.stats_catalog import CATALOG

TIERS = ("beginner", "intermediate", "advanced")
TIER_FLOOR = 0.2
# Not used in the blend: playing time, and style stats where higher isn't better or worse.
NOT_RATED = {"games", "adot", "rec_adot", "run_tackle_share"}

MODEL_VERSION = "ratings-v2.0"
TRAIN_LAST = 2021   # weights learned on 2016-2021 -> next season; tested on 2022+

# position -> list of (component, label, sql for per-play rows -> player_id, season, value)
COMPONENTS = {
    "QB": [
        ("pass_eff", "Passing efficiency (adj. EPA per dropback)", """
            SELECT COALESCE(p.passer_id, p.rusher_id) AS player_id, p.season, p.posteam AS team,
                   p.epa + COALESCE(a.def_adj_pass, 0) AS value
            FROM plays p LEFT JOIN team_adj a ON a.season=p.season AND a.team=p.defteam
            WHERE p.dropback"""),
        ("accuracy", "Accuracy (CPOE per attempt)", """
            SELECT passer_id, season, posteam, cpoe FROM plays
            WHERE is_pass AND cpoe IS NOT NULL AND passer_id IS NOT NULL"""),
        ("security", "Avoiding sacks and interceptions", """
            SELECT COALESCE(passer_id, rusher_id), season, posteam,
                   -1.0 * (interception::INT) - 0.5 * (sack::INT) FROM plays WHERE dropback"""),
        ("clutch", "Situational (3rd/4th down and red zone EPA)", """
            SELECT COALESCE(passer_id, rusher_id), season, posteam, epa FROM plays
            WHERE dropback AND (down >= 3 OR yardline_100 <= 20)"""),
        ("rushing", "Designed-run value (run EPA per QB play)", """
            SELECT COALESCE(p.passer_id, p.rusher_id), p.season, p.posteam,
                   CASE WHEN p.designed_run THEN p.epa ELSE 0 END FROM plays p
            WHERE p.dropback OR (p.designed_run AND p.rusher_id IN
                  (SELECT gsis_id FROM raw_players WHERE position='QB'))"""),
    ],
    "WR": [
        ("rec_eff", "Receiving efficiency (adj. EPA per target)", """
            SELECT p.receiver_id, p.season, p.posteam, p.epa + COALESCE(a.def_adj_pass, 0)
            FROM plays p LEFT JOIN team_adj a ON a.season=p.season AND a.team=p.defteam
            WHERE p.is_pass AND p.receiver_id IS NOT NULL"""),
        ("catch_oe", "Catch rate over expected", """
            SELECT receiver_id, season, posteam, complete::INT - cp FROM plays
            WHERE is_pass AND receiver_id IS NOT NULL AND cp IS NOT NULL"""),
        ("yac_oe", "Yards after catch over expected", """
            SELECT receiver_id, season, posteam, yac - xyac FROM plays
            WHERE complete AND receiver_id IS NOT NULL AND xyac IS NOT NULL"""),
        ("target_share", "Target share (targets per team dropback)", "TARGET_SHARE"),
        ("rec_value", "Receiving value (EPA per team dropback)", "REC_VALUE"),
    ],
    "RB": [
        ("rush_eff", "Rushing efficiency (adj. EPA per carry)", """
            SELECT p.rusher_id, p.season, p.posteam, p.epa + COALESCE(a.def_adj_rush, 0)
            FROM plays p LEFT JOIN team_adj a ON a.season=p.season AND a.team=p.defteam
            WHERE p.designed_run AND p.rusher_id IS NOT NULL"""),
        ("rush_success", "Rushing success rate", """
            SELECT rusher_id, season, posteam, success FROM plays
            WHERE designed_run AND rusher_id IS NOT NULL"""),
        ("rec_eff", "Receiving (EPA per target)", """
            SELECT receiver_id, season, posteam, epa FROM plays
            WHERE is_pass AND receiver_id IS NOT NULL"""),
    ],
}
COMPONENTS["TE"] = COMPONENTS["WR"]

# Target for weight fitting: next-season version of the primary component.
PRIMARY = {"QB": "pass_eff", "WR": "rec_value", "TE": "rec_value", "RB": "rush_eff"}
QUALIFY = {"QB": 150, "WR": 200, "TE": 200, "RB": 80}   # plays in primary component
MIN_PLAYS = {"QB": 20, "WR": 60, "TE": 60, "RB": 20}

# Receivers: public data has no routes run, so the unit is "team dropbacks in
# games where the player was targeted at least once". Each unit's value is
# the player's EPA on that dropback if targeted, else 0 (or 1/0 for share).
RECV_AGG_SQL = """
WITH tg AS (SELECT season, game_id, posteam, receiver_id, COUNT(*) t, SUM(epa) e, SUM(epa*epa) e2
            FROM plays WHERE is_pass AND receiver_id IS NOT NULL AND season_type='REG' GROUP BY ALL),
     db AS (SELECT game_id, posteam, COUNT(*) n FROM plays WHERE dropback AND season_type='REG' GROUP BY ALL)
SELECT receiver_id AS player_id, season, SUM(db.n) AS n, SUM(t) AS targets, SUM(e) AS epa, SUM(e2) AS epa2
FROM tg JOIN db USING (game_id, posteam) GROUP BY ALL
"""


def receiver_agg(con, key: str) -> pd.DataFrame:
    d = con.execute(RECV_AGG_SQL).df()
    if key == "TARGET_SHARE":
        d["mean"] = d.targets / d.n
        d["var"] = d["mean"] * (1 - d["mean"])
    else:
        d["mean"] = d.epa / d.n
        d["var"] = d.epa2 / d.n - d["mean"] ** 2
    d["var"] = d["var"].clip(lower=1e-6)
    return d[["player_id", "season", "n", "mean", "var"]]


def _fit(X, y, lam, w0):
    """Non-negative least squares pulled toward prior weights w0 with strength lam."""
    k = X.shape[1]
    A = np.vstack([X, np.sqrt(lam) * np.eye(k)])
    b = np.concatenate([y, np.sqrt(lam) * w0])
    w, _ = nnls(A, b)
    return w


def fit_weights(train: pd.DataFrame, keys: list[str]) -> np.ndarray:
    """Prior = equal weights. Strength picked by leave-one-season-out CV on training seasons."""
    X = train[keys].values
    y = train.raw_primary_next.values - train.raw_primary_next.mean()
    scale = np.std(y) / max(np.std(X @ np.ones(len(keys)) / len(keys)), 1e-9)
    w0 = np.ones(len(keys)) / len(keys) * scale
    best, best_err = 0.0, np.inf
    for lam in [0, 3, 10, 30, 100, 300, 1000, 3000]:
        err = 0.0
        for s in train.season.unique():
            tr, te = train.season != s, train.season == s
            yt = y[tr]
            w = _fit(X[tr], yt, lam, w0)
            err += np.sum((y[te] - X[te] @ w) ** 2)
        if err < best_err:
            best, best_err = lam, err
    w = _fit(X, y, best, w0)
    return w / w.sum() if w.sum() > 0 else np.ones(len(keys)) / len(keys)


def component_rows(con, sql: str) -> pd.DataFrame:
    df = con.execute(f"SELECT * FROM ({sql}) t(player_id, season, team, value) "
                     f"WHERE player_id IS NOT NULL AND value IS NOT NULL").df()
    df["weight"] = 1.0
    return df


def shrink(agg: pd.DataFrame, qualify: int) -> pd.DataFrame:
    """Empirical Bayes, per season. agg has player_id, season, n, mean, var."""
    out = []
    for season, g in agg.groupby("season"):
        q = g[g.n >= qualify]
        if len(q) < 5:
            q = g.nlargest(10, "n")
        mu = np.average(q["mean"], weights=q.n)
        sigma2 = np.average(q["var"], weights=q.n)           # play-level noise
        tau2 = max(np.var(q["mean"]) - np.mean(sigma2 / q.n), 1e-6 * sigma2)
        g = g.copy()
        prec = 1 / tau2 + g.n / sigma2
        g["shrunk"] = (mu / tau2 + g["mean"] * g.n / sigma2) / prec
        g["post_sd"] = np.sqrt(1 / prec)
        g["mu"], g["tau"] = mu, np.sqrt(tau2)
        out.append(g)
    return pd.concat(out)


def position_ratings(con, pos: str) -> tuple[pd.DataFrame, dict]:
    players = con.execute("SELECT gsis_id AS player_id, display_name AS name, position FROM raw_players").df()
    ids = set(players.loc[players.position == pos, "player_id"])
    comps = {}
    for key, label, sql in COMPONENTS[pos]:
        if sql in ("TARGET_SHARE", "REC_VALUE"):
            agg = receiver_agg(con, sql)
            agg = agg[agg.player_id.isin(ids)]
        else:
            rows = component_rows(con, sql)
            rows = rows[rows.player_id.isin(ids)]
            agg = rows.groupby(["player_id", "season"]).value.agg(n="size", mean="mean", var="var").reset_index()
            agg["var"] = agg["var"].fillna(agg["var"].median())
        if key == PRIMARY[pos] or sql in ("TARGET_SHARE", "REC_VALUE"):
            q = QUALIFY[pos]
        else:
            q = 25 if pos in ("WR", "TE") else max(QUALIFY[pos] // 3, 10)
        s = shrink(agg, q)
        s["z"] = (s.shrunk - s.mu) / s.tau
        s["z_sd"] = s.post_sd / s.tau
        comps[key] = s.set_index(["player_id", "season"])

    prim = comps[PRIMARY[pos]]
    base = prim[["n", "mean"]].rename(columns={"n": "plays", "mean": "raw_primary"})
    base = base[base.plays >= MIN_PLAYS[pos]]
    Z = pd.DataFrame({k: v.z for k, v in comps.items()}).reindex(base.index).fillna(0.0)
    ZSD = pd.DataFrame({k: v.z_sd for k, v in comps.items()}).reindex(base.index).fillna(1.0)

    # Fit weights: components in season t -> raw primary efficiency in t+1.
    df = Z.join(base).reset_index()
    nxt = df[["player_id", "season", "raw_primary", "plays"]].copy()
    nxt["season"] -= 1
    train = df.merge(nxt, on=["player_id", "season"], suffixes=("", "_next"))
    train = train[(train.plays >= QUALIFY[pos]) & (train.plays_next >= QUALIFY[pos]) & (train.season <= TRAIN_LAST)]
    keys = list(comps)
    w = fit_weights(train, keys)
    weights = dict(zip(keys, w.round(4)))

    adv_score = Z[keys].values @ w
    adv_sd = np.sqrt((ZSD[keys].values ** 2) @ (w ** 2))
    qual = base.plays.values >= QUALIFY[pos]
    out = base.reset_index()
    out["position"] = pos
    seasons = out.season.values

    def season_z(v: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Standardize within each season against that season's qualified players."""
        z, sd = np.full(len(v), np.nan), np.full(len(v), np.nan)
        for yr in np.unique(seasons):
            m = seasons == yr
            ref = v[m & qual] if (m & qual).sum() >= 5 else v[m]
            ref = ref[~np.isnan(ref)]
            mu_, s_ = (ref.mean(), ref.std()) if len(ref) > 1 else (0.0, 1.0)
            z[m], sd[m] = (v[m] - mu_) / (s_ or 1.0), s_ or 1.0
        return z, sd

    def season_pct(v: np.ndarray) -> np.ndarray:
        out_ = np.full(len(v), np.nan)
        for yr in np.unique(seasons):
            m = seasons == yr
            ref = v[m & qual] if (m & qual).sum() >= 5 else v[m]
            ref = np.sort(ref[~np.isnan(ref)])
            ok = m & ~np.isnan(v)
            if len(ref):
                out_[ok] = 100 * np.searchsorted(ref, v[ok], side="right") / len(ref)
        return out_

    # Beginner and intermediate levels from the season stat table.
    st = con.execute("SELECT * FROM player_stats_d").df().set_index(["player_id", "season"])
    st = st[~st.index.duplicated()].reindex(base.index)
    tier_z, tier_stats = {}, {}
    for tier in ("beginner", "intermediate"):
        defs = [d for d in CATALOG[pos][tier] if d["key"] not in NOT_RATED and d["key"] in st.columns]
        tier_stats[tier] = defs
        zs = []
        for d in defs:
            v = pd.to_numeric(st[d["key"]], errors="coerce").values.astype(float)
            z, _ = season_z(v)
            zs.append(np.clip(z if d["hib"] else -z, -3, 3))
            out[f"p_{d['key']}"] = season_pct(v) if d["hib"] else 100 - season_pct(v)
            out[f"v_{d['key']}"] = v
        with np.errstate(all="ignore"):
            tz = np.nanmean(np.vstack(zs), axis=0)
        tier_z[tier] = np.nan_to_num(tz, nan=0.0)
    z_adv, adv_scale = season_z(adv_score)
    tier_z["advanced"] = z_adv
    for t in TIERS:                                  # put the three levels on the same scale
        tier_z[t], _ = season_z(tier_z[t])

    # Tier weights: features this season -> all three levels next season (training seasons only).
    T = pd.DataFrame({t: tier_z[t] for t in TIERS})
    T["player_id"], T["season"], T["plays"] = out.player_id, out.season, out.plays
    T["target"] = T[list(TIERS)].mean(axis=1)
    nx = T[["player_id", "season", "target", "plays"]].assign(season=lambda d: d.season - 1)
    tr = T.merge(nx, on=["player_id", "season"], suffixes=("", "_next"))
    tr = tr[(tr.plays >= QUALIFY[pos]) & (tr.plays_next >= QUALIFY[pos]) & (tr.season <= TRAIN_LAST)]
    tw = _fit(tr[list(TIERS)].values, tr.target_next.values - tr.target_next.mean(), 30.0, np.ones(3) / 3 * 0.5)
    tw = tw / tw.sum() if tw.sum() > 0 else np.ones(3) / 3
    tw = TIER_FLOOR + (1 - 3 * TIER_FLOOR) * tw
    tier_weights = dict(zip(TIERS, tw.round(4)))

    score = sum(tw[i] * tier_z[t] for i, t in enumerate(TIERS))
    # Uncertainty: the per-play levels (intermediate rates, advanced efficiency) carry sample noise,
    # measured by the advanced model's posterior sd. Beginner season totals are counted, not estimated.
    score_sd = (adv_sd / adv_scale) * np.sqrt(tw[1] ** 2 + tw[2] ** 2)
    for t in TIERS:
        out[f"c_{t}"] = season_pct(tier_z[t])
    # 0-100 scale: percentile among that season's qualified players at the
    # position. The interval maps score +/- 1.28 sd (80%) the same way.
    lo_s, hi_s = score - 1.2816 * score_sd, score + 1.2816 * score_sd
    r, rl, rh = (np.full(len(out), np.nan) for _ in range(3))
    for yr in np.unique(seasons):
        m = seasons == yr
        ref = np.sort(score[m & qual]) if (m & qual).sum() >= 5 else np.sort(score[m])
        pct = lambda v: 100 * np.searchsorted(ref, v, side="right") / len(ref)
        r[m], rl[m], rh[m] = pct(score[m]), pct(lo_s[m]), pct(hi_s[m])
    out["rating"], out["rating_lo"], out["rating_hi"] = r, rl, rh
    out["score"], out["score_sd"] = score, score_sd
    out["qualified"] = qual
    for k in keys:
        # Component percentile among the same season's qualified players,
        # so it reads on the same scale as the overall rating.
        zk = Z[k].values
        ck = np.full(len(out), np.nan)
        for yr in np.unique(seasons):
            m = seasons == yr
            ref = np.sort(zk[m & qual]) if (m & qual).sum() >= 5 else np.sort(zk[m])
            ck[m] = 100 * np.searchsorted(ref, zk[m], side="right") / len(ref)
        out[f"c_{k}"] = ck
        out[f"raw_{k}"] = comps[k]["mean"].reindex(base.index).values
        out[f"n_{k}"] = comps[k]["n"].reindex(base.index).values
    team = con.execute("""
        WITH inv AS (
            SELECT passer_id AS player_id, season, posteam AS team FROM plays WHERE passer_id IS NOT NULL
            UNION ALL SELECT rusher_id, season, posteam FROM plays WHERE rusher_id IS NOT NULL
            UNION ALL SELECT receiver_id, season, posteam FROM plays WHERE receiver_id IS NOT NULL),
        c AS (SELECT player_id, season, team, COUNT(*) n FROM inv GROUP BY ALL)
        SELECT player_id, season, team FROM c
        QUALIFY ROW_NUMBER() OVER (PARTITION BY player_id, season ORDER BY n DESC) = 1""").df()
    out = out.merge(players[["player_id", "name"]], on="player_id", how="left").merge(
        team, on=["player_id", "season"], how="left")
    out["rank"] = np.nan
    qmask = out.qualified
    out.loc[qmask, "rank"] = out[qmask].groupby("season").rating.rank(ascending=False, method="min")

    # Validation: does the rating predict next season better than raw efficiency?
    out["all_levels"] = T["target"].values
    v = out.merge(out[["player_id", "season", "raw_primary", "rating", "plays", "all_levels"]].assign(season=lambda d: d.season - 1),
                  on=["player_id", "season"], suffixes=("", "_next"))
    v = v[(v.plays >= QUALIFY[pos]) & (v.plays_next >= QUALIFY[pos]) & (v.season > TRAIN_LAST)]
    meta = {
        "position": pos, "model_version": MODEL_VERSION, "weights": weights,
        "labels": {k: lab for k, lab, _ in COMPONENTS[pos]},
        "weights_note": "weights = how the Advanced level combines its parts",
        "n_pairs": int(len(v)),
        "rating_predicts_next_eff": round(float(np.corrcoef(v.rating, v.raw_primary_next)[0, 1]), 3),
        "raw_predicts_next_eff": round(float(np.corrcoef(v.raw_primary, v.raw_primary_next)[0, 1]), 3),
        "rating_year_to_year": round(float(np.corrcoef(v.rating, v.rating_next)[0, 1]), 3),
        "raw_year_to_year": round(float(np.corrcoef(v.raw_primary, v.raw_primary_next)[0, 1]), 3),
        "qualify_plays": QUALIFY[pos],
        "tier_weights": tier_weights,
        "tier_floor": TIER_FLOOR,
        "tier_stats": {t: [{"key": d["key"], "label": d["label"], "fmt": d["fmt"], "hib": d["hib"],
                            "glossary": d["glossary"]} for d in tier_stats[t]] for t in tier_stats},
        "rating_predicts_next_all": round(float(np.corrcoef(v.rating, v.all_levels_next)[0, 1]), 3),
        "advanced_only_predicts_next_all": round(float(np.corrcoef(v.c_advanced, v.all_levels_next)[0, 1]), 3),
        "beginner_only_predicts_next_all": round(float(np.corrcoef(v.c_beginner, v.all_levels_next)[0, 1]), 3),
    }
    return out, meta
