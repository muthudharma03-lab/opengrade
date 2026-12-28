"""Team box-score stats (beginner / intermediate tiers) from play-by-play and schedules.

Regular season only. One row per team-season with offense (o_*) and defense-allowed (d_*) values.
"""

TEAM_BOX = """
CREATE OR REPLACE TABLE team_box AS
WITH p AS (
    SELECT * FROM raw_pbp
    WHERE season_type = 'REG' AND COALESCE(two_point_attempt, 0) = 0 AND posteam IS NOT NULL
),
side AS (  -- scrimmage plays, by the team with the ball
    SELECT season, posteam AS team, defteam AS opp,
        COUNT(*) FILTER (WHERE play_type IN ('pass', 'run')) AS plays,
        SUM(yards_gained) FILTER (WHERE play_type IN ('pass', 'run')) AS yds,
        SUM(yards_gained) FILTER (WHERE play_type = 'pass') AS pass_yds,
        COUNT(*) FILTER (WHERE play_type = 'pass') AS dropbacks,
        SUM(yards_gained) FILTER (WHERE play_type = 'run') AS rush_yds,
        COUNT(*) FILTER (WHERE play_type = 'run') AS carries,
        SUM(sack) FILTER (WHERE play_type = 'pass') AS sacks,
        SUM(first_down) FILTER (WHERE play_type IN ('pass', 'run')) AS first_downs,
        SUM(CASE WHEN play_type IN ('pass', 'run') AND (interception = 1 OR fumble_lost = 1) THEN 1 ELSE 0 END) AS giveaways
    FROM p GROUP BY 1, 2, 3
),
agg AS (
    SELECT season, team, SUM(plays) plays, SUM(yds) yds, SUM(pass_yds) pass_yds, SUM(dropbacks) dropbacks,
           SUM(rush_yds) rush_yds, SUM(carries) carries, SUM(sacks) sacks, SUM(first_downs) first_downs,
           SUM(giveaways) giveaways
    FROM side GROUP BY 1, 2
),
agg_d AS (
    SELECT season, opp AS team, SUM(plays) plays, SUM(yds) yds, SUM(pass_yds) pass_yds, SUM(dropbacks) dropbacks,
           SUM(rush_yds) rush_yds, SUM(carries) carries, SUM(sacks) sacks, SUM(first_downs) first_downs,
           SUM(giveaways) takeaways
    FROM side GROUP BY 1, 2
),
pen_game AS (
    SELECT season, game_id, penalty_team AS team, COUNT(*) AS penalties, SUM(penalty_yards) AS penalty_yds
    FROM raw_pbp WHERE season_type = 'REG' AND penalty = 1 AND penalty_team IS NOT NULL
      AND COALESCE(penalty_type, '') <> '' GROUP BY 1, 2, 3
),
gm AS (
    SELECT season, game_id, CASE home_team WHEN 'OAK' THEN 'LV' WHEN 'SD' THEN 'LAC' WHEN 'STL' THEN 'LA' ELSE home_team END AS team, CASE away_team WHEN 'OAK' THEN 'LV' WHEN 'SD' THEN 'LAC' WHEN 'STL' THEN 'LA' ELSE away_team END AS opp FROM raw_games WHERE game_type = 'REG'
    UNION ALL SELECT season, game_id, CASE away_team WHEN 'OAK' THEN 'LV' WHEN 'SD' THEN 'LAC' WHEN 'STL' THEN 'LA' ELSE away_team END, CASE home_team WHEN 'OAK' THEN 'LV' WHEN 'SD' THEN 'LAC' WHEN 'STL' THEN 'LA' ELSE home_team END FROM raw_games WHERE game_type = 'REG'
),
pens AS (
    SELECT gm.season, gm.team, SUM(own.penalties) AS penalties, SUM(own.penalty_yds) AS penalty_yds,
           SUM(oth.penalties) AS opp_penalties
    FROM gm LEFT JOIN pen_game own ON own.game_id = gm.game_id AND own.team = gm.team
            LEFT JOIN pen_game oth ON oth.game_id = gm.game_id AND oth.team = gm.opp
    GROUP BY 1, 2
),
g AS (
    SELECT season, CASE home_team WHEN 'OAK' THEN 'LV' WHEN 'SD' THEN 'LAC' WHEN 'STL' THEN 'LA' ELSE home_team END AS team, home_score AS pf, away_score AS pa FROM raw_games
    WHERE game_type = 'REG' AND home_score IS NOT NULL
    UNION ALL
    SELECT season, CASE away_team WHEN 'OAK' THEN 'LV' WHEN 'SD' THEN 'LAC' WHEN 'STL' THEN 'LA' ELSE away_team END, away_score, home_score FROM raw_games
    WHERE game_type = 'REG' AND home_score IS NOT NULL
),
rec AS (
    SELECT season, team, COUNT(*) AS games, SUM((pf > pa)::INT)::INT AS wins, SUM((pf < pa)::INT)::INT AS losses,
           SUM((pf = pa)::INT)::INT AS ties, SUM(pf) AS pf, SUM(pa) AS pa
    FROM g GROUP BY 1, 2
)
SELECT r.season, r.team, r.games, r.wins, r.losses, r.ties,
    r.pf / r.games AS o_ppg, r.pa / r.games AS d_ppg, (r.pf - r.pa) / r.games AS point_diff_pg,
    o.yds / r.games AS o_ypg, d.yds / r.games AS d_ypg,
    o.pass_yds / r.games AS o_pass_ypg, d.pass_yds / r.games AS d_pass_ypg,
    o.rush_yds / r.games AS o_rush_ypg, d.rush_yds / r.games AS d_rush_ypg,
    o.giveaways::INT AS o_turnovers, d.takeaways::INT AS d_turnovers, (d.takeaways - o.giveaways)::INT AS to_margin,
    o.sacks::INT AS o_sacks, d.sacks::INT AS d_sacks,
    o.first_downs / r.games AS o_fd_pg, d.first_downs / r.games AS d_fd_pg,
    o.yds / o.plays AS o_ypp, d.yds / d.plays AS d_ypp,
    o.pass_yds / o.dropbacks AS o_ny_db, d.pass_yds / d.dropbacks AS d_ny_db,
    o.rush_yds / o.carries AS o_ypc, d.rush_yds / d.carries AS d_ypc,
    pn.penalties / r.games AS o_pen_pg, pn.opp_penalties / r.games AS d_pen_pg,
    pn.penalty_yds / r.games AS o_pen_yds_pg
FROM rec r
JOIN agg o USING (season, team)
JOIN agg_d d USING (season, team)
LEFT JOIN pens pn ON pn.season = r.season AND pn.team = r.team
"""

# Week-by-week team EPA (for the team page chart) and the season/week calendar,
# so the API never needs the full play-by-play table.
TEAM_WEEKLY = """
CREATE OR REPLACE TABLE team_weekly AS
WITH t AS (
    SELECT season, week, posteam AS team, defteam AS opp, epa, 'off' AS side FROM plays WHERE season_type = 'REG'
    UNION ALL
    SELECT season, week, defteam, posteam, epa, 'def' FROM plays WHERE season_type = 'REG'
)
SELECT season, week, team, ANY_VALUE(opp) AS opp,
       AVG(epa) FILTER (WHERE side = 'off') AS off_epa,
       AVG(epa) FILTER (WHERE side = 'def') AS def_epa
FROM t GROUP BY 1, 2, 3
"""
