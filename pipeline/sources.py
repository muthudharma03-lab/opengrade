"""Registry of every external dataset the platform uses.

Each entry records where the file lives, which seasons exist, and the license
that applies, so every row we load can carry its provenance.
"""
from dataclasses import dataclass

BASE = "https://github.com/nflverse/nflverse-data/releases/download"


@dataclass(frozen=True)
class Source:
    name: str            # our table name
    path: str            # release path, {season} is filled in
    first_season: int | None  # None = single file, not per season
    license: str
    attribution: str

    def url(self, season: int | None = None) -> str:
        return f"{BASE}/{self.path.format(season=season)}"


SOURCES = {
    "pbp": Source("pbp", "pbp/play_by_play_{season}.parquet", 1999,
                  "CC-BY 4.0", "nflverse (nflfastR)"),
    "player_week": Source("player_week", "player_stats/stats_player_week_{season}.parquet", 1999,
                          "CC-BY 4.0", "nflverse"),
    "rosters": Source("rosters", "rosters/roster_{season}.parquet", 1920,
                      "CC-BY 4.0", "nflverse"),
    "ftn": Source("ftn", "ftn_charting/ftn_charting_{season}.parquet", 2022,
                  "CC-BY-SA 4.0", "FTN Data via nflverse"),
    "snaps": Source("snaps", "snap_counts/snap_counts_{season}.parquet", 2012,
                    "CC-BY 4.0 (nflverse); counts originate from Pro Football Reference", "nflverse, from Pro Football Reference"),
    "players": Source("players", "players/players.parquet", None,
                      "CC-BY 4.0", "nflverse"),
    "games": Source("games", "schedules/games.parquet", None,
                    "CC-BY 4.0", "nflverse (Lee Sharpe)"),
}
