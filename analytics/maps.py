"""Play-map rows: passes (QB and receiver maps) and carries (RB lane chart).

Public data gives exact depth (air yards) but only a lane for width:
left, middle or right. We place each mark inside its lane with a fixed,
repeatable offset from the play id so the map is stable between loads.
The site labels sideline position as approximate.
"""

PASS_MAP = """
CREATE OR REPLACE TABLE map_pass AS
SELECT season, week, season_type, game_id, play_id, posteam AS team, defteam AS opp,
       passer_id, receiver_id, down, ydstogo,
       air_yards, yac, pass_location AS lane,
       CASE pass_location WHEN 'left' THEN -17.8 WHEN 'middle' THEN 0 WHEN 'right' THEN 17.8 END
         + ((hash(game_id || play_id::TEXT) % 1000) / 1000.0 - 0.5) * 14 AS x_approx,
       CASE WHEN interception THEN 'INT' WHEN pass_td THEN 'TD'
            WHEN complete THEN 'COMP' ELSE 'INC' END AS result,
       epa, cpoe, is_play_action, is_screen_pass, is_qb_out_of_pocket,
       n_blitzers > 0 AS blitz, is_catchable_ball, is_contested_ball, is_drop
FROM plays
WHERE is_pass AND air_yards IS NOT NULL AND pass_location IS NOT NULL;
"""

RUSH_MAP = """
CREATE OR REPLACE TABLE map_rush AS
SELECT season, week, season_type, game_id, play_id, posteam AS team, defteam AS opp,
       rusher_id, run_location AS side,
       CASE WHEN run_location = 'middle' THEN 'middle'
            ELSE run_location || ' ' || COALESCE(run_gap, 'unknown') END AS gap,
       yards_gained, epa, success, rush_td, n_defense_box
FROM plays
WHERE designed_run AND run_location IS NOT NULL;
"""


def build_maps(con):
    con.execute(PASS_MAP)
    con.execute(RUSH_MAP)
