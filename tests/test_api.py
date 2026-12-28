from fastapi.testclient import TestClient
from api.main import app

c = TestClient(app)


def test_endpoints():
    assert c.get("/api/meta").status_code == 200
    t = c.get("/api/teams?season=2025").json()
    assert len(t["data"]) == 32 and t["meta"]["source"]
    assert c.get("/api/teams/DET?season=2025").json()["data"]["team"]["summary"]
    r = c.get("/api/rankings?position=QB&season=2025").json()["data"]
    assert r["players"] and r["model"]["weights"]
    pid = r["players"][0]["player_id"]
    assert c.get(f"/api/players/{pid}").status_code == 200
    pm = c.get(f"/api/players/{pid}/passmap?season=2025").json()["data"]
    assert pm["plays"] and pm["splits"]["total"]["att"] == len(pm["plays"])
    assert c.get("/api/search?q=allen").json()["data"]["players"]
    assert len(c.get("/api/glossary").json()["data"]) > 10


def test_unknown_player_404():
    assert c.get("/api/players/nope").status_code == 404


def test_stat_tiers_every_group():
    from api.glossary import GLOSSARY
    from api.stats_catalog import CATALOG
    keys = {g["key"] for g in GLOSSARY}
    for group, tiers in CATALOG.items():
        for tier in ("beginner", "intermediate", "advanced"):
            d = c.get(f"/api/stats?group={group}&season=2025&tier={tier}").json()["data"]
            assert d["players"], (group, tier)
            for col in d["columns"]:
                assert col["key"] in d["players"][0], (group, tier, col["key"])
                assert col["glossary"] is None or col["glossary"] in keys, col["glossary"]


def test_defender_page_has_stats_and_search():
    hit = c.get("/api/search?q=myles garrett").json()["data"]["players"][0]
    d = c.get(f"/api/players/{hit['player_id']}").json()["data"]
    assert d["pos_group"] == "EDGE" and d["stats"]["not_public"]
    s25 = next(s for s in d["stats"]["seasons"] if s["season"] == 2025)
    assert s25["sacks"] == 23 and 0 <= s25["pct"]["sacks"] <= 100


def test_team_tiers():
    from api.glossary import GLOSSARY
    keys = {g["key"] for g in GLOSSARY}
    d = c.get("/api/teams/DET?season=2024").json()["data"]
    t = d["team"]
    assert (t["wins"], t["losses"]) == (15, 2)
    for rows_ in d["tiers"].values():
        for r in rows_:
            assert r["glossary"] is None or r["glossary"] in keys
            for k in (r["off"], r["def"]):
                assert k is None or t.get(k) is not None, k
    all_teams = c.get("/api/teams?season=2016").json()["data"]
    assert len(all_teams) == 32 and all(x["wins"] is not None for x in all_teams)
    assert sorted(x["ranks"]["o_ppg"] for x in all_teams)[0] == 1
