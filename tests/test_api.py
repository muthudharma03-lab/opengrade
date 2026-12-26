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
