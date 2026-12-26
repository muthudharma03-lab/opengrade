"""Clean play table and team-level stats, built with SQL inside DuckDB.

Definitions here are the single source of truth for the Glossary page.
"""

PLAYS = """
CREATE OR REPLACE TABLE plays AS
SELECT
    p.season, p.week, p.season_type, p.game_id, p.play_id,
    p.posteam, p.defteam, p.home_team, p.down, p.ydstogo, p.yardline_100, p.qtr,
    p.wp, p.epa, p.success,
    p.play_type,
    (p.qb_dropback = 1)                              AS dropback,
    (p.play_type = 'pass')                           AS is_pass,
    (p.play_type = 'run' AND COALESCE(p.qb_scramble,0) = 0) AS designed_run,
    (p.qb_scramble = 1)                              AS scramble,
    p.passer_player_id AS passer_id, p.rusher_player_id AS rusher_id,
    p.receiver_player_id AS receiver_id,
    p.air_yards, p.yards_after_catch AS yac, p.xyac_mean_yardage AS xyac,
    p.complete_pass = 1 AS complete, p.cp, p.cpoe,
    p.pass_touchdown = 1 AS pass_td, p.rush_touchdown = 1 AS rush_td,
    p.interception = 1 AS interception, p.sack = 1 AS sack, p.qb_hit = 1 AS qb_hit,
    p.fumble_lost = 1 AS fumble_lost,
    p.pass_location, p.run_location, p.run_gap,
    p.yards_gained, p.passing_yards, p.rushing_yards, p.receiving_yards,
    p.xpass, p.pass_oe,
    p.fixed_drive, p.fixed_drive_result, p.first_down = 1 AS first_down,
    p.third_down_converted, p.third_down_failed,
    p.game_seconds_remaining,
    (p.wp BETWEEN 0.1 AND 0.9 AND p.qtr <= 4) AS neutral,
    f.is_play_action, f.is_screen_pass, f.is_rpo, f.is_qb_out_of_pocket,
    f.is_interception_worthy, f.is_throw_away, f.is_catchable_ball,
    f.is_contested_ball, f.is_drop, f.n_blitzers, f.n_pass_rushers, f.n_defense_box,
    f.is_qb_fault_sack
FROM raw_pbp p
LEFT JOIN raw_ftn f ON f.nflverse_game_id = p.game_id AND f.nflverse_play_id = p.play_id
WHERE p.play_type IN ('pass','run')
  AND p.epa IS NOT NULL
  AND COALESCE(p.two_point_attempt,0) = 0
  AND COALESCE(p.aborted_play,0) = 0
  AND p.posteam IS NOT NULL;
"""

SPECIAL = """
CREATE OR REPLACE TABLE st_plays AS
SELECT season, week, season_type, game_id, play_id, posteam, defteam, play_type, epa
FROM raw_pbp
WHERE play_type IN ('punt','kickoff','field_goal','extra_point') AND epa IS NOT NULL;
"""

# Team offense and defense, one row per team-season-side.
TEAM_SIDE = """
CREATE OR REPLACE TABLE team_side AS
WITH base AS (
    SELECT season, posteam AS team, 'offense' AS side, * EXCLUDE (season) FROM plays WHERE season_type='REG'
    UNION ALL
    SELECT season, defteam AS team, 'defense' AS side, * EXCLUDE (season) FROM plays WHERE season_type='REG'
),
drives AS (
    SELECT season, team, side,
           COUNT(*) AS drives,
           SUM(CASE fixed_drive_result WHEN 'Touchdown' THEN 7 WHEN 'Field goal' THEN 3
               WHEN 'Opp touchdown' THEN -7 WHEN 'Safety' THEN -2 ELSE 0 END) AS pts
    FROM (SELECT DISTINCT season, team, side, game_id, fixed_drive, fixed_drive_result FROM base)
    GROUP BY ALL
)
SELECT b.season, b.team, b.side,
    COUNT(*) AS plays,
    COUNT(DISTINCT game_id) AS games,
    AVG(epa) AS epa_play,
    AVG(success::INT) AS success_rate,
    AVG(epa) FILTER (WHERE dropback) AS pass_epa,
    AVG(epa) FILTER (WHERE NOT dropback) AS rush_epa,
    AVG(success::INT) FILTER (WHERE dropback) AS pass_success,
    AVG(success::INT) FILTER (WHERE NOT dropback) AS rush_success,
    AVG(pass_oe) FILTER (WHERE neutral) / 100.0 AS proe,
    AVG(((dropback AND yards_gained >= 20) OR (NOT dropback AND yards_gained >= 10))::INT) AS explosive_rate,
    SUM(third_down_converted) / NULLIF(SUM(third_down_converted) + SUM(third_down_failed), 0) AS third_down_rate,
    AVG((interception OR fumble_lost)::INT) AS turnover_rate,
    AVG((sack OR qb_hit)::INT) FILTER (WHERE dropback) AS sack_hit_rate,
    AVG((n_blitzers > 0)::INT) FILTER (WHERE dropback AND n_blitzers IS NOT NULL) AS blitz_rate,
    ANY_VALUE(d.drives) AS drives,
    ANY_VALUE(d.pts) / ANY_VALUE(d.drives) AS pts_drive
FROM base b JOIN drives d USING (season, team, side)
GROUP BY b.season, b.team, b.side;
"""

RED_ZONE = """
CREATE OR REPLACE TABLE team_redzone AS
WITH trips AS (
    SELECT DISTINCT season, posteam AS team, defteam, game_id, fixed_drive, fixed_drive_result
    FROM plays WHERE season_type='REG' AND yardline_100 <= 20
)
SELECT season, team, 'offense' AS side, AVG((fixed_drive_result='Touchdown')::INT) AS rz_td_rate FROM trips GROUP BY ALL
UNION ALL
SELECT season, defteam, 'defense', AVG((fixed_drive_result='Touchdown')::INT) FROM trips GROUP BY ALL;
"""

PACE = """
CREATE OR REPLACE TABLE team_pace AS
WITH t AS (
    SELECT season, posteam AS team, game_id, fixed_drive, neutral,
           LAG(game_seconds_remaining) OVER (PARTITION BY game_id, fixed_drive ORDER BY play_id)
             - game_seconds_remaining AS secs
    FROM plays WHERE season_type='REG'
)
SELECT season, team, MEDIAN(secs) AS neutral_secs_play
FROM t WHERE neutral AND secs BETWEEN 1 AND 60 GROUP BY ALL;
"""

ALL = [PLAYS, SPECIAL, TEAM_SIDE, RED_ZONE, PACE]
