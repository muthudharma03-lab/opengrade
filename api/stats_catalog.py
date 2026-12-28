"""Which stats show at each level (beginner / intermediate / advanced) for each position group.

Each stat: (column in player_stats_d, label, format, higher_is_better, glossary key or None).
Formats: int, d1, d2, pct, pct1 (already in percentage points), pctp (signed share), plus2 (signed, 2 decimals).
"""
from __future__ import annotations

S = lambda col, label, fmt="int", hib=True, g=None: {"key": col, "label": label, "fmt": fmt, "hib": hib, "glossary": g}

QB = {
    "beginner": [S("games", "Games"), S("cmp", "Completions"), S("att", "Attempts"), S("pass_yds", "Passing yards"),
                 S("pass_td", "Passing TD"), S("ints", "Interceptions", hib=False), S("rush_yds", "Rushing yards"),
                 S("rush_td", "Rushing TD")],
    "intermediate": [S("cmp_pct", "Completion %", "pct"), S("ypa", "Yards per attempt", "d1"),
                     S("pass_ypg", "Passing yards per game", "d1"), S("td_pct", "TD %", "pct"),
                     S("int_pct", "INT %", "pct", False), S("sacks_taken", "Sacks taken", hib=False),
                     S("passer_rating", "Passer rating", "d1", g="passer_rating"), S("any_a", "ANY/A", "d2", g="any_a")],
    "advanced": [S("epa_db", "EPA per dropback", "plus2", g="epa_play"), S("pass_sr", "Success rate", "pct", g="success_rate"),
                 S("cpoe", "CPOE", "pct1", g="cpoe"), S("adot", "Avg depth of target", "d1", g="adot"),
                 S("sack_pct", "Sack rate", "pct", False), S("rush_epa", "Rush EPA per carry", "plus2", g="epa_play")],
}
RB = {
    "beginner": [S("games", "Games"), S("car", "Carries"), S("rush_yds", "Rushing yards"), S("rush_td", "Rushing TD"),
                 S("rec", "Receptions"), S("rec_yds", "Receiving yards"), S("rec_td", "Receiving TD"),
                 S("fum_lost", "Fumbles lost", hib=False)],
    "intermediate": [S("ypc", "Yards per carry", "d1"), S("rush_ypg", "Rushing yards per game", "d1"),
                     S("rush_fd", "Rushing first downs"), S("tgt", "Targets"), S("ypr", "Yards per reception", "d1"),
                     S("catch_pct", "Catch %", "pct")],
    "advanced": [S("rush_epa", "Rush EPA per carry", "plus2", g="epa_play"), S("rush_sr", "Rush success rate", "pct", g="success_rate"),
                 S("rush_expl", "Explosive run rate (10+)", "pct", g="explosive_rate"),
                 S("stuff_rate", "Stuffed rate (0 or less)", "pct", False, "stuff_rate"),
                 S("rec_epa", "EPA per target", "plus2", g="epa_play"), S("yac_oe", "YAC over expected per catch", "plus2", g="yac_oe")],
}
WR = {
    "beginner": [S("games", "Games"), S("tgt", "Targets"), S("rec", "Receptions"), S("rec_yds", "Receiving yards"),
                 S("rec_td", "Receiving TD"), S("rec_fd", "First downs")],
    "intermediate": [S("catch_pct", "Catch %", "pct"), S("ypr", "Yards per reception", "d1"), S("ypt", "Yards per target", "d1"),
                     S("rec_ypg", "Receiving yards per game", "d1"), S("yac_rec", "Yards after catch per catch", "d1"),
                     S("rec_adot", "Avg depth of target", "d1", g="adot")],
    "advanced": [S("rec_epa", "EPA per target", "plus2", g="epa_play"), S("rec_sr", "Success rate", "pct", g="success_rate"),
                 S("catch_oe", "Catch rate over expected", "pctp", g="catch_oe"), S("yac_oe", "YAC over expected per catch", "plus2", g="yac_oe"),
                 S("drop_rate", "Drop rate (FTN, 2022+)", "pct", False, "drop_rate")],
}
TE = WR
DEF_BEGIN = [S("games", "Games"), S("tackles", "Tackles"), S("sacks", "Sacks", "d1"), S("tfl", "Tackles for loss"),
             S("def_int", "Interceptions"), S("pd", "Passes defended"), S("ff", "Forced fumbles")]
EDGE = {
    "beginner": [S("games", "Games"), S("sacks", "Sacks", "d1"), S("tfl", "Tackles for loss"),
                 S("qb_hits", "QB hits"), S("tackles", "Tackles"), S("ff", "Forced fumbles")],
    "intermediate": [S("def_snaps", "Defensive snaps"), S("sacks_hits", "Pressures*", g="pressure_proxy"),
                     S("sacks_hits_pg", "Pressures* per game", "d2", g="pressure_proxy"),
                     S("tfl_pg", "TFL per game", "d2"), S("solo", "Solo tackles"), S("pd", "Passes defended")],
    "advanced": [S("press_100", "Pressure* rate (per 100 snaps)", "d2", g="pressure_proxy"),
                 S("impact_100", "Impact plays per 100 snaps", "d2", g="impact_plays"), S("impact_plays", "Impact plays", g="impact_plays"),
                 S("run_tackle_share", "Run-stop share of tackles", "pct", g="run_tackle_share"),
                 S("penalties", "Penalties", hib=False)],
}
DL = EDGE
LB = {
    "beginner": DEF_BEGIN,
    "intermediate": [S("def_snaps", "Defensive snaps"), S("solo", "Solo tackles"), S("ast", "Assisted tackles"),
                     S("tackles_pg", "Tackles per game", "d1"), S("sacks_hits", "Pressures*", g="pressure_proxy"),
                     S("tfl_pg", "TFL per game", "d2")],
    "advanced": [S("tackles_100", "Tackles per 100 snaps", "d1"), S("impact_100", "Impact plays per 100 snaps", "d2", g="impact_plays"),
                 S("press_100", "Pressure* rate (per 100 snaps)", "d2", g="pressure_proxy"),
                 S("ball_plays", "Ball plays (INT + PD)", g="ball_plays"),
                 S("run_tackle_share", "Run-stop share of tackles", "pct", g="run_tackle_share"),
                 S("penalties", "Penalties", hib=False)],
}
DB_ = {
    "beginner": [S("games", "Games"), S("tackles", "Tackles"), S("def_int", "Interceptions"),
                 S("pd", "Passes defended"), S("ff", "Forced fumbles"), S("tfl", "Tackles for loss")],
    "intermediate": [S("def_snaps", "Defensive snaps"), S("solo", "Solo tackles"), S("tackles_pg", "Tackles per game", "d1"),
                     S("ball_plays", "Ball plays (INT + PD)", g="ball_plays"), S("sacks", "Sacks", "d1"),
                     S("qb_hits", "QB hits")],
    "advanced": [S("impact_100", "Impact plays per 100 snaps", "d2", g="impact_plays"), S("tackles_100", "Tackles per 100 snaps", "d1"),
                 S("impact_plays", "Impact plays", g="impact_plays"),
                 S("run_tackle_share", "Run-stop share of tackles", "pct", g="run_tackle_share"),
                 S("penalties", "Penalties", hib=False)],
}
OL = {
    "beginner": [S("games", "Games"), S("g_half", "Games at 50%+ snaps"), S("off_snaps", "Offensive snaps"),
                 S("penalties", "Penalties", hib=False), S("holding", "Holding calls", hib=False),
                 S("false_starts", "False starts", hib=False)],
    # Team unit stats are joined from ol_unit on the player's team.
    "intermediate": [S("off_snap_pct", "Share of team snaps", "pct"), S("pen_1000", "Penalties per 1,000 snaps", "d1", False),
                     S("penalty_yds", "Penalty yards", hib=False),
                     S("unit_sack_rate", "Team sack rate allowed", "pct", False, "sack_hit_rate"),
                     S("unit_sack_hit_rate", "Team sack + hit rate allowed", "pct", False, "sack_hit_rate"),
                     S("unit_stuff_rate", "Team runs stuffed", "pct", False, "stuff_rate")],
    "advanced": [S("unit_adj_pass", "Team adj. pass efficiency", "plus2", g="off_adj"),
                 S("unit_adj_rush", "Team adj. rush efficiency", "plus2", g="off_adj"),
                 S("unit_rush_sr", "Team rush success rate", "pct", g="success_rate")],
}

CATALOG = {"QB": QB, "RB": RB, "WR": WR, "TE": TE, "OL": OL, "EDGE": EDGE, "DL": DL, "LB": LB, "CB": DB_, "S": DB_}

GROUP_LABEL = {"QB": "Quarterbacks", "RB": "Running backs", "WR": "Wide receivers", "TE": "Tight ends",
               "OL": "Offensive line", "EDGE": "Edge rushers", "DL": "Interior defensive line",
               "LB": "Linebackers", "CB": "Cornerbacks", "S": "Safeties"}

# Minimum volume to appear on a leaderboard and in percentile comparisons.
QUALIFY = {"QB": "att >= 150", "RB": "car >= 80", "WR": "tgt >= 40", "TE": "tgt >= 30",
           "OL": "off_snaps >= 300", "EDGE": "def_snaps >= 250", "DL": "def_snaps >= 250",
           "LB": "def_snaps >= 250", "CB": "def_snaps >= 250", "S": "def_snaps >= 250"}
DEFAULT_SORT = {"QB": "pass_yds", "RB": "rush_yds", "WR": "rec_yds", "TE": "rec_yds", "OL": "off_snaps",
                "EDGE": "sacks", "DL": "sacks", "LB": "tackles", "CB": "pd", "S": "tackles"}

NOT_PUBLIC = {
    "OL": "Pass-block and run-block win rates (ESPN), pressures allowed, and snap-by-snap blocking grades come from "
          "private tracking or film charting and are not public. We show each lineman's snaps and penalties, plus how "
          "his team's line did as a unit (shared by every starter on that line).",
    "EDGE": "True pressures, pressure rate, and pass-rush win rate come from private charting. Public play-by-play "
            "records sacks and QB hits, so 'Pressures' here means sacks + QB hits, a lower bound on real pressures. "
            "Pressure rate here is per 100 defensive snaps (all snaps, not just pass rushes).",
    "DL": "True pressures and run-stop or pass-rush win rates are private. 'Pressures' here means sacks + QB hits.",
    "LB": "Coverage stats (targets allowed, yards allowed) are not in public play-by-play.",
    "CB": "Coverage stats (targets allowed, yards allowed, passer rating allowed) are not in public play-by-play.",
    "S": "Coverage stats (targets allowed, yards allowed) are not in public play-by-play.",
}

ALL_TIERS = ("beginner", "intermediate", "advanced")


# ---- Team stats -------------------------------------------------------------------------
# Each row: label, offense key, defense key, format, whether higher is better for the
# offense column and for the defense column (defense values are what the team allowed
# or, for turnovers and sacks, what it forced), glossary key.
def T(label, o, d, fmt="d1", o_hib=True, d_hib=False, g=None):
    return {"label": label, "off": o, "def": d, "fmt": fmt, "o_hib": o_hib, "d_hib": d_hib, "glossary": g}


TEAM_TIERS = {
    "beginner": [
        T("Points per game", "o_ppg", "d_ppg"),
        T("Total yards per game", "o_ypg", "d_ypg"),
        T("Passing yards per game", "o_pass_ypg", "d_pass_ypg", g="net_pass_yards"),
        T("Rushing yards per game", "o_rush_ypg", "d_rush_ypg"),
        T("Turnovers (lost / forced)", "o_turnovers", "d_turnovers", "int", False, True, "turnovers"),
        T("Sacks (allowed / made)", "o_sacks", "d_sacks", "int", False, True),
        T("First downs per game", "o_fd_pg", "d_fd_pg"),
    ],
    "intermediate": [
        T("Yards per play", "o_ypp", "d_ypp", "d2"),
        T("Net yards per pass play", "o_ny_db", "d_ny_db", "d2", g="net_pass_yards"),
        T("Yards per carry", "o_ypc", "d_ypc", "d2"),
        T("Points per drive", "off_pts_drive", "def_pts_drive", "d2", g="pts_drive"),
        T("Third-down rate", "off_3rd", "def_3rd", "pct", g="third_down_rate"),
        T("Red-zone TD rate", "off_rz", "def_rz", "pct", g="rz_td_rate"),
        T("Explosive play rate", "off_explosive", "def_explosive", "pct", g="explosive_rate"),
        T("Penalties per game (team / opponents)", "o_pen_pg", "d_pen_pg", "d1", False, True),
    ],
    "advanced": [
        T("Adjusted efficiency (per 100 plays)", "off_adj", "def_adj", "plus1", True, True, "off_adj"),
        T("Adjusted pass efficiency", "off_adj_pass", "def_adj_pass", "plus1", True, True, "off_adj"),
        T("Adjusted rush efficiency", "off_adj_rush", "def_adj_rush", "plus1", True, True, "off_adj"),
        T("EPA per play", "off_epa", "def_epa", "plus3", g="epa_play"),
        T("Success rate", "off_sr", "def_sr", "pct", g="success_rate"),
        T("Pass EPA per dropback", "off_pass_epa", "def_pass_epa", "plus3", g="epa_play"),
        T("Rush EPA per carry", "off_rush_epa", "def_rush_epa", "plus3", g="epa_play"),
        T("Turnover rate", "off_to", "def_to", "pct2", False, True, "turnover_rate"),
        T("Sack + QB hit rate", "off_sack_hit", "def_sack_hit", "pct", False, True, "sack_hit_rate"),
        T("Pass rate over expected", "proe", None, "pctp", None, None, "proe"),
        T("Blitz rate", None, "def_blitz", "pct", None, None, "blitz_rate"),
        T("Neutral pace (sec per play)", "neutral_pace", None, "secs", None, None, "neutral_pace"),
    ],
}

TEAM_BLURB = {
    "beginner": "The box score: points, yards, turnovers and sacks.",
    "intermediate": "Per-play and per-drive rates, so pace and volume don't skew things.",
    "advanced": "EPA, success rate, and opponent-adjusted efficiency.",
}
