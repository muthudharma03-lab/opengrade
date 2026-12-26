"""OpenGrade API.  uvicorn api.main:app --reload

Read-only over the DuckDB warehouse. Every response includes `meta.source`
and `meta.updated` so the frontend can show provenance on every panel.
"""
from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path

import duckdb
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .glossary import GLOSSARY

DB = Path(__file__).resolve().parents[1] / "data" / "warehouse.duckdb"
app = FastAPI(title="OpenGrade API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])


def con():
    return duckdb.connect(str(DB), read_only=True)


def rows(sql: str, params=None) -> list[dict]:
    with con() as c:
        cur = c.execute(sql, params or [])
        cols = [d[0] for d in cur.description]
        out = []
        for r in cur.fetchall():
            d = {}
            for k, v in zip(cols, r):
                if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
                    v = None
                d[k] = v
            out.append(d)
        return out


@lru_cache(maxsize=1)
def meta() -> dict:
    m = rows("SELECT MAX(ingested_at) AS updated FROM manifest")[0]
    seasons = [r["season"] for r in rows("SELECT DISTINCT season FROM plays ORDER BY 1")]
    week = rows("SELECT MAX(week) AS w FROM plays WHERE season = ?", [seasons[-1]])[0]["w"]
    return {"updated": m["updated"], "seasons": seasons, "current_season": seasons[-1], "current_week": week}


def wrap(data, source="nflverse play-by-play (CC-BY 4.0); OpenGrade calculations"):
    return {"data": data, "meta": {**meta(), "source": source}}


@app.get("/api/meta")
def get_meta():
    sources = rows("""SELECT source, MIN(season) AS first_season, MAX(season) AS last_season,
                      ANY_VALUE(license) AS license, ANY_VALUE(attribution) AS attribution,
                      MAX(ingested_at) AS ingested_at FROM manifest GROUP BY 1 ORDER BY 1""")
    return wrap({"sources": sources})


TEAM_SQL = """
SELECT o.team, o.season, o.games,
  a.off_adj_all_100 AS off_adj, a.def_adj_all_100 AS def_adj, a.st_epa_game AS st,
  a.team_eff_game AS team_eff, a.team_eff_game_rank AS team_eff_rank,
  a.off_adj_all_rank AS off_adj_rank, a.def_adj_all_rank AS def_adj_rank, a.st_epa_game_rank AS st_rank,
  a.off_adj_pass_100 AS off_adj_pass, a.off_adj_rush_100 AS off_adj_rush,
  a.def_adj_pass_100 AS def_adj_pass, a.def_adj_rush_100 AS def_adj_rush,
  o.epa_play AS off_epa, d.epa_play AS def_epa, o.success_rate AS off_sr, d.success_rate AS def_sr,
  o.pass_epa AS off_pass_epa, o.rush_epa AS off_rush_epa, d.pass_epa AS def_pass_epa, d.rush_epa AS def_rush_epa,
  o.proe, o.explosive_rate AS off_explosive, d.explosive_rate AS def_explosive,
  o.pts_drive AS off_pts_drive, d.pts_drive AS def_pts_drive,
  o.third_down_rate AS off_3rd, d.third_down_rate AS def_3rd,
  ro.rz_td_rate AS off_rz, rd.rz_td_rate AS def_rz,
  o.turnover_rate AS off_to, d.turnover_rate AS def_to,
  o.sack_hit_rate AS off_sack_hit, d.sack_hit_rate AS def_sack_hit, d.blitz_rate AS def_blitz,
  p.neutral_secs_play AS neutral_pace
FROM team_side o
JOIN team_side d ON d.team=o.team AND d.season=o.season AND d.side='defense'
JOIN team_adj a ON a.team=o.team AND a.season=o.season
LEFT JOIN team_redzone ro ON ro.team=o.team AND ro.season=o.season AND ro.side='offense'
LEFT JOIN team_redzone rd ON rd.team=o.team AND rd.season=o.season AND rd.side='defense'
LEFT JOIN team_pace p ON p.team=o.team AND p.season=o.season
WHERE o.side='offense' AND o.season = ?
"""


@app.get("/api/teams")
def teams(season: int | None = None):
    season = season or meta()["current_season"]
    return wrap(rows(TEAM_SQL + " ORDER BY team_eff DESC", [season]))


def summary_line(t: dict, n: int) -> str:
    def tier(rank):
        return "top-5" if rank <= 5 else "top-10" if rank <= 10 else "bottom-10" if rank > n - 10 else None
    bits = []
    for label, key in [("offense", "off_adj_rank"), ("defense", "def_adj_rank"), ("special teams", "st_rank")]:
        tr = tier(t[key])
        if tr:
            bits.append(f"{tr.capitalize()} {label}")
    return ", ".join(bits) + "." if bits else "Close to league average in every phase."


@app.get("/api/teams/{team}")
def team(team: str, season: int | None = None):
    season = season or meta()["current_season"]
    allrows = rows(TEAM_SQL, [season])
    t = next((r for r in allrows if r["team"] == team.upper()), None)
    if not t:
        raise HTTPException(404, "team not found")
    t["summary"] = summary_line(t, len(allrows))
    weekly = rows("""
        SELECT week, ANY_VALUE(CASE WHEN posteam=? THEN defteam END) AS opp,
          AVG(epa) FILTER (WHERE posteam=?) AS off_epa,
          AVG(epa) FILTER (WHERE defteam=?) AS def_epa
        FROM plays WHERE season=? AND season_type='REG' AND (posteam=? OR defteam=?)
        GROUP BY week ORDER BY week""", [t["team"]] * 3 + [season] + [t["team"]] * 2)
    roster = rows("""SELECT player_id, name, position, rating, rating_lo, rating_hi, plays, rank
                     FROM ratings WHERE team=? AND season=? AND qualified ORDER BY position, rating DESC""",
                  [t["team"], season])
    return wrap({"team": t, "weekly": weekly, "roster": roster})


def _meta_for(pos):
    r = rows("SELECT meta FROM model_meta WHERE position=?", [pos])
    return json.loads(r[0]["meta"]) if r else {}


@app.get("/api/rankings")
def rankings(position: str = "QB", season: int | None = None, qualified: bool = True):
    season = season or meta()["current_season"]
    pos = position.upper()
    m = _meta_for(pos)
    comp_cols = ", ".join(f"c_{k}, raw_{k}, n_{k}" for k in m.get("weights", {}))
    data = rows(f"""SELECT player_id, name, team, position, plays, raw_primary, rating, rating_lo, rating_hi,
                           rank, qualified, {comp_cols}
                    FROM ratings WHERE position=? AND season=? {"AND qualified" if qualified else ""}
                    ORDER BY rating DESC""", [pos, season])
    return wrap({"players": data, "model": m})


@app.get("/api/players/{player_id}")
def player(player_id: str):
    bio = rows("""SELECT gsis_id AS player_id, display_name AS name, position, latest_team, college_name,
                         height, weight, birth_date, draft_year, draft_round, draft_pick, rookie_season
                  FROM raw_players WHERE gsis_id=?""", [player_id])
    if not bio:
        raise HTTPException(404, "player not found")
    seasons = rows("SELECT * FROM ratings WHERE player_id=? ORDER BY season", [player_id])
    pos = bio[0]["position"]
    return wrap({"bio": bio[0], "seasons": seasons, "model": _meta_for(pos)})


def _splits(data: list[dict], depth_key="air_yards"):
    def agg(sub):
        n = len(sub)
        if not n:
            return {"att": 0}
        comp = sum(r["result"] in ("COMP", "TD") for r in sub)
        return {"att": n, "comp_pct": comp / n, "td": sum(r["result"] == "TD" for r in sub),
                "int": sum(r["result"] == "INT" for r in sub),
                "epa": sum(r["epa"] for r in sub) / n,
                "yds_att": sum((r["air_yards"] + (r["yac"] or 0)) if r["result"] in ("COMP", "TD") else 0 for r in sub) / n}
    depth = [("Behind LOS", lambda a: a < 0), ("0-9", lambda a: 0 <= a < 10),
             ("10-19", lambda a: 10 <= a < 20), ("20+", lambda a: a >= 20)]
    return {
        "total": agg(data),
        "by_depth": [{"bucket": b, **agg([r for r in data if f(r[depth_key])])} for b, f in depth],
        "by_lane": [{"bucket": l, **agg([r for r in data if r["lane"] == l])} for l in ("left", "middle", "right")],
    }


MAP_FILTERS = {"play_action": "is_play_action", "blitz": "blitz", "out_of_pocket": "is_qb_out_of_pocket",
               "screen": "is_screen_pass"}


@app.get("/api/players/{player_id}/passmap")
def passmap(player_id: str, season: int | None = None, role: str = Query("passer", pattern="^(passer|receiver)$"),
            play_action: bool | None = None, blitz: bool | None = None, out_of_pocket: bool | None = None,
            screen: bool | None = None, down: int | None = None):
    season = season or meta()["current_season"]
    col = "passer_id" if role == "passer" else "receiver_id"
    where, params = [f"{col} = ?", "season = ?"], [player_id, season]
    for name, val in [("play_action", play_action), ("blitz", blitz), ("out_of_pocket", out_of_pocket), ("screen", screen)]:
        if val is not None:
            where.append(f"{MAP_FILTERS[name]} = ?")
            params.append(val)
    if down:
        where.append("down = ?")
        params.append(down)
    data = rows(f"""SELECT week, opp, air_yards, yac, lane, x_approx, result, epa, cpoe, down, ydstogo,
                           is_play_action, blitz, is_catchable_ball, is_drop
                    FROM map_pass WHERE {' AND '.join(where)} ORDER BY week, play_id""", params)
    return wrap({"plays": data, "splits": _splits(data),
                 "note": "Depth is exact. Sideline position is approximate: public data records only left, middle or right."},
                source="nflverse play-by-play; FTN charting via nflverse (2022+, CC-BY-SA 4.0)")


@app.get("/api/players/{player_id}/rushmap")
def rushmap(player_id: str, season: int | None = None):
    season = season or meta()["current_season"]
    gaps = rows("""SELECT gap, COUNT(*) AS carries, AVG(yards_gained) AS ypc, AVG(epa) AS epa,
                          AVG(success) AS success, SUM(rush_td::INT) AS td
                   FROM map_rush WHERE rusher_id=? AND season=? GROUP BY gap""", [player_id, season])
    league = rows("""SELECT gap, AVG(yards_gained) AS ypc, AVG(epa) AS epa, AVG(success) AS success
                     FROM map_rush WHERE season=? GROUP BY gap""", [season])
    return wrap({"gaps": gaps, "league": league,
                 "note": "Gap and direction come from the official play-by-play. Where the back actually cut is not public."})


@app.get("/api/search")
def search(q: str = Query(min_length=2)):
    players = rows("""SELECT DISTINCT r.player_id, r.name, r.position, LAST(r.team ORDER BY r.season) AS team
                      FROM ratings r WHERE r.name ILIKE ? GROUP BY ALL ORDER BY MAX(r.plays) DESC LIMIT 10""",
                   [f"%{q}%"])
    return wrap({"players": players})


@app.get("/api/glossary")
def glossary():
    return wrap(GLOSSARY, source="OpenGrade definitions")


@app.get("/api/methodology")
def methodology():
    return wrap({r["position"]: json.loads(r["meta"]) for r in rows("SELECT position, meta FROM model_meta")})
