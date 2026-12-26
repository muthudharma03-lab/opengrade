"""Season stats for every player, in three tiers (see api/stats_catalog.py).

Built from play-by-play so every season is covered the same way, then
checked against nflverse's official weekly stats in tests/test_stats.py.
Regular season only, matching how the NFL reports season totals.
"""

PLAYER_STATS = r"""
CREATE OR REPLACE TABLE player_stats AS
WITH p AS (SELECT * FROM raw_pbp WHERE season_type = 'REG'),
f AS (SELECT nflverse_game_id AS game_id, nflverse_play_id AS play_id, is_drop FROM raw_ftn),

-- one row per (player, play, role, value) so every stat is a simple SUM
ev AS (
    -- passing (sacks carry the passer id too)
    SELECT passer_player_id AS id, season, game_id, posteam AS team, 'pass' AS kind, p.* EXCLUDE (season, game_id)
    FROM p WHERE passer_player_id IS NOT NULL AND two_point_attempt = 0
),
passing AS (
    SELECT id, season,
        SUM(pass_attempt) FILTER (WHERE sack = 0) AS att,
        SUM(complete_pass) AS cmp,
        SUM(COALESCE(passing_yards, 0)) AS pass_yds,
        SUM(pass_touchdown) AS pass_td,
        SUM(interception) AS ints,
        SUM(sack) AS sacks_taken,
        -SUM(yards_gained) FILTER (WHERE sack = 1) AS sack_yds,
        SUM(first_down_pass) AS pass_fd,
        SUM(air_yards) FILTER (WHERE sack = 0 AND air_yards IS NOT NULL) AS pass_air_yds,
        AVG(epa) FILTER (WHERE qb_dropback = 1) AS epa_db,
        AVG(success) FILTER (WHERE qb_dropback = 1) AS pass_sr,
        AVG(cpoe) AS cpoe,
        AVG(air_yards) FILTER (WHERE sack = 0 AND air_yards IS NOT NULL) AS adot,
        COUNT(DISTINCT game_id) AS g_pass
    FROM ev GROUP BY ALL
),
rushing AS (
    SELECT rusher_player_id AS id, season,
        SUM(rush_attempt) AS car,
        SUM(COALESCE(rushing_yards, 0)) AS rush_yds,
        SUM(rush_touchdown) AS rush_td,
        SUM(first_down_rush) AS rush_fd,
        AVG(epa) FILTER (WHERE qb_kneel = 0) AS rush_epa,
        AVG(success) FILTER (WHERE qb_kneel = 0) AS rush_sr,
        AVG((rushing_yards >= 10)::INT) FILTER (WHERE qb_kneel = 0) AS rush_expl,
        AVG((rushing_yards <= 0)::INT) FILTER (WHERE qb_kneel = 0) AS stuff_rate,
        COUNT(DISTINCT game_id) AS g_rush
    FROM p WHERE rusher_player_id IS NOT NULL AND rush_attempt = 1 AND two_point_attempt = 0
    GROUP BY ALL
),
receiving AS (
    SELECT receiver_player_id AS id, p.season,
        COUNT(*) AS tgt,
        SUM(complete_pass) AS rec,
        SUM(COALESCE(receiving_yards, 0)) AS rec_yds,
        SUM(pass_touchdown) AS rec_td,
        SUM(first_down_pass) AS rec_fd,
        SUM(air_yards) FILTER (WHERE air_yards IS NOT NULL) AS rec_air_yds,
        SUM(yards_after_catch) FILTER (WHERE complete_pass = 1) AS yac,
        AVG(yards_after_catch - xyac_mean_yardage) FILTER (WHERE complete_pass = 1) AS yac_oe,
        AVG(complete_pass - cp) FILTER (WHERE cp IS NOT NULL) AS catch_oe,
        AVG(epa) AS rec_epa,
        AVG(success) AS rec_sr,
        SUM(f.is_drop::INT) AS drops,
        COUNT(f.is_drop) AS ftn_tgts,
        COUNT(DISTINCT p.game_id) AS g_rec
    FROM p LEFT JOIN f USING (game_id, play_id)
    WHERE receiver_player_id IS NOT NULL AND play_type = 'pass' AND two_point_attempt = 0 AND sack = 0
    GROUP BY ALL
),
fumbles AS (
    SELECT id, season, SUM(n) AS fum_lost FROM (
        SELECT fumbled_1_player_id AS id, season, 1 AS n FROM p WHERE fumble_lost = 1 AND fumbled_1_player_id IS NOT NULL
    ) GROUP BY ALL
),
-- defense: unnest every credited defender
d AS (
    SELECT season, game_id, play_id, unnest([
        {'id': solo_tackle_1_player_id, 'k': 'solo', 'v': 1.0::DOUBLE},
        {'id': solo_tackle_2_player_id, 'k': 'solo', 'v': 1.0::DOUBLE},
        {'id': tackle_with_assist_1_player_id, 'k': 'solo', 'v': 1.0::DOUBLE},
        {'id': tackle_with_assist_2_player_id, 'k': 'solo', 'v': 1.0::DOUBLE},
        {'id': assist_tackle_1_player_id, 'k': 'ast', 'v': 1.0::DOUBLE},
        {'id': assist_tackle_2_player_id, 'k': 'ast', 'v': 1.0::DOUBLE},
        {'id': assist_tackle_3_player_id, 'k': 'ast', 'v': 1.0::DOUBLE},
        {'id': assist_tackle_4_player_id, 'k': 'ast', 'v': 1.0::DOUBLE},
        {'id': tackle_for_loss_1_player_id, 'k': 'tfl', 'v': 1.0::DOUBLE},
        {'id': tackle_for_loss_2_player_id, 'k': 'tfl', 'v': 1.0::DOUBLE},
        {'id': qb_hit_1_player_id, 'k': 'qb_hit', 'v': 1.0::DOUBLE},
        {'id': qb_hit_2_player_id, 'k': 'qb_hit', 'v': 1.0::DOUBLE},
        {'id': sack_player_id, 'k': 'sack', 'v': 1.0::DOUBLE},
        {'id': half_sack_1_player_id, 'k': 'sack', 'v': 0.5::DOUBLE},
        {'id': half_sack_2_player_id, 'k': 'sack', 'v': 0.5::DOUBLE},
        {'id': interception_player_id, 'k': 'int', 'v': 1.0::DOUBLE},
        {'id': pass_defense_1_player_id, 'k': 'pd', 'v': 1.0::DOUBLE},
        {'id': pass_defense_2_player_id, 'k': 'pd', 'v': 1.0::DOUBLE},
        {'id': forced_fumble_player_1_player_id, 'k': 'ff', 'v': 1.0::DOUBLE},
        {'id': forced_fumble_player_2_player_id, 'k': 'ff', 'v': 1.0::DOUBLE}
    ]) AS e,
    (play_type = 'run') AS is_run, defteam
    FROM p
),
defense AS (
    SELECT e.id, season,
        SUM(e.v) FILTER (WHERE e.k = 'solo') AS solo,
        SUM(e.v) FILTER (WHERE e.k = 'ast') AS ast,
        SUM(e.v) FILTER (WHERE e.k = 'tfl') AS tfl,
        SUM(e.v) FILTER (WHERE e.k = 'qb_hit') AS qb_hits,
        SUM(e.v) FILTER (WHERE e.k = 'sack') AS sacks,
        COUNT(DISTINCT game_id || '-' || play_id::VARCHAR) FILTER (WHERE e.k IN ('sack','qb_hit')) AS pressures,
        SUM(e.v) FILTER (WHERE e.k = 'int') AS def_int,
        SUM(e.v) FILTER (WHERE e.k = 'pd') AS pd,
        SUM(e.v) FILTER (WHERE e.k = 'ff') AS ff,
        SUM(e.v) FILTER (WHERE e.k IN ('solo','ast') AND is_run) AS run_tackles,
        COUNT(DISTINCT game_id) AS g_def,
        MODE(defteam) AS def_team
    FROM d WHERE e.id IS NOT NULL GROUP BY ALL
),
pens AS (
    SELECT penalty_player_id AS id, season,
        COUNT(*) AS penalties,
        COUNT(*) FILTER (WHERE penalty_type = 'Offensive Holding') AS holding,
        COUNT(*) FILTER (WHERE penalty_type = 'False Start') AS false_starts,
        SUM(COALESCE(penalty_yards, 0)) AS penalty_yds,
        MODE(penalty_team) AS pen_team
    FROM p WHERE penalty_player_id IS NOT NULL GROUP BY ALL
),
snaps AS (
    SELECT pl.gsis_id AS id, sn.season,
        COUNT(*) FILTER (WHERE offense_snaps + defense_snaps + st_snaps > 0) AS g_snap,
        COUNT(*) FILTER (WHERE offense_pct >= 0.5 OR defense_pct >= 0.5) AS g_half,
        SUM(offense_snaps) AS off_snaps, SUM(defense_snaps) AS def_snaps, SUM(st_snaps) AS st_snaps,
        AVG(offense_pct) FILTER (WHERE offense_snaps > 0) AS off_snap_pct,
        AVG(defense_pct) FILTER (WHERE defense_snaps > 0) AS def_snap_pct,
        ARG_MAX(sn.team, week) AS snap_team
    FROM raw_snaps sn JOIN raw_players pl ON pl.pfr_id = sn.pfr_player_id
    WHERE game_type = 'REG' GROUP BY ALL
),
ids AS (
    SELECT id, season FROM snaps WHERE off_snaps + def_snaps > 0 UNION SELECT id, season FROM passing UNION SELECT id, season FROM rushing UNION
    SELECT id, season FROM receiving UNION SELECT id, season FROM defense UNION SELECT id, season FROM pens
),
team AS (
    SELECT id, season, team FROM (
        SELECT passer_player_id id, season, posteam team FROM p WHERE passer_player_id IS NOT NULL
        UNION ALL SELECT rusher_player_id, season, posteam FROM p WHERE rusher_player_id IS NOT NULL
        UNION ALL SELECT receiver_player_id, season, posteam FROM p WHERE receiver_player_id IS NOT NULL)
    GROUP BY id, season, team QUALIFY ROW_NUMBER() OVER (PARTITION BY id, season ORDER BY COUNT(*) DESC) = 1
)
SELECT ids.id AS player_id, ids.season, pl.display_name AS name, pl.position,
    CASE WHEN pl.position IN ('QB') THEN 'QB'
         WHEN pl.position IN ('RB','FB') THEN 'RB'
         WHEN pl.position = 'WR' THEN 'WR'
         WHEN pl.position = 'TE' THEN 'TE'
         WHEN pl.position IN ('OT','G','C','OL') THEN 'OL'
         WHEN pl.ngs_position = 'EDGE' OR (pl.ngs_position IS NULL AND pl.position = 'DE') THEN 'EDGE'
         WHEN pl.ngs_position = 'INTERIOR_LINE' OR pl.position IN ('DE','DT','NT','DL') THEN 'DL'
         WHEN pl.position IN ('LB','OLB','ILB','MLB') THEN 'LB'
         WHEN pl.ngs_position IN ('SAFETY','HIGH_SAFETY') OR pl.position IN ('S','SAF','FS','SS') THEN 'S'
         WHEN pl.position IN ('CB','DB') THEN 'CB'
         ELSE 'OTHER' END AS pos_group,
    COALESCE(team.team, defense.def_team, snaps.snap_team, pens.pen_team) AS team,
    COALESCE(snaps.g_snap, GREATEST(COALESCE(g_pass,0), COALESCE(g_rush,0), COALESCE(g_rec,0), COALESCE(g_def,0))) AS games,
    snaps.* EXCLUDE (id, season, snap_team),
    passing.* EXCLUDE (id, season), rushing.* EXCLUDE (id, season), receiving.* EXCLUDE (id, season),
    COALESCE(fumbles.fum_lost, 0) AS fum_lost,
    defense.* EXCLUDE (id, season, def_team), pens.* EXCLUDE (id, season, pen_team)
FROM ids
JOIN raw_players pl ON pl.gsis_id = ids.id
LEFT JOIN team USING (id, season)
LEFT JOIN passing USING (id, season) LEFT JOIN rushing USING (id, season)
LEFT JOIN receiving USING (id, season) LEFT JOIN fumbles USING (id, season)
LEFT JOIN defense USING (id, season) LEFT JOIN pens USING (id, season)
LEFT JOIN snaps USING (id, season);
"""

# Derived rate stats, computed once so the API and site never re-implement them.
DERIVED = r"""
CREATE OR REPLACE TABLE player_stats_d AS
SELECT s.*,
    cmp / NULLIF(att, 0) AS cmp_pct,
    pass_yds / NULLIF(att, 0) AS ypa,
    (pass_yds + 20 * pass_td - 45 * ints) / NULLIF(att, 0) AS ay_a,
    (pass_yds + 20 * pass_td - 45 * ints - sack_yds) / NULLIF(att + sacks_taken, 0) AS any_a,
    pass_td / NULLIF(att, 0) AS td_pct,
    ints / NULLIF(att, 0) AS int_pct,
    sacks_taken / NULLIF(att + sacks_taken, 0) AS sack_pct,
    pass_yds / NULLIF(games, 0) AS pass_ypg,
    -- NFL passer rating, each part capped 0..2.375
    100 * (LEAST(GREATEST((cmp / NULLIF(att,0) - 0.3) * 5, 0), 2.375)
         + LEAST(GREATEST((pass_yds / NULLIF(att,0) - 3) * 0.25, 0), 2.375)
         + LEAST(GREATEST(pass_td / NULLIF(att,0) * 20, 0), 2.375)
         + LEAST(GREATEST(2.375 - ints / NULLIF(att,0) * 25, 0), 2.375)) / 6 AS passer_rating,
    rush_yds / NULLIF(car, 0) AS ypc,
    rush_yds / NULLIF(games, 0) AS rush_ypg,
    rec / NULLIF(tgt, 0) AS catch_pct,
    rec_yds / NULLIF(rec, 0) AS ypr,
    rec_yds / NULLIF(tgt, 0) AS ypt,
    rec_yds / NULLIF(games, 0) AS rec_ypg,
    yac / NULLIF(rec, 0) AS yac_rec,
    rec_air_yds / NULLIF(tgt, 0) AS rec_adot,
    drops / NULLIF(ftn_tgts, 0) AS drop_rate,
    COALESCE(solo, 0) + COALESCE(ast, 0) AS tackles,
    pressures AS sacks_hits,
    pressures / NULLIF(games, 0) AS sacks_hits_pg,
    COALESCE(tfl, 0) / NULLIF(games, 0) AS tfl_pg,
    (COALESCE(solo, 0) + COALESCE(ast, 0)) / NULLIF(games, 0) AS tackles_pg,
    COALESCE(sacks,0) + COALESCE(tfl,0) + COALESCE(def_int,0) + COALESCE(pd,0) + COALESCE(ff,0) AS impact_plays,
    (COALESCE(sacks,0) + COALESCE(tfl,0) + COALESCE(def_int,0) + COALESCE(pd,0) + COALESCE(ff,0)) / NULLIF(games, 0) AS impact_pg,
    COALESCE(def_int,0) + COALESCE(pd,0) AS ball_plays,
    COALESCE(run_tackles, 0) / NULLIF(COALESCE(solo, 0) + COALESCE(ast, 0), 0) AS run_tackle_share,
    100.0 * COALESCE(pressures, 0) / NULLIF(def_snaps, 0) AS press_100,
    100.0 * (COALESCE(sacks,0) + COALESCE(tfl,0) + COALESCE(def_int,0) + COALESCE(pd,0) + COALESCE(ff,0)) / NULLIF(def_snaps, 0) AS impact_100,
    100.0 * (COALESCE(solo, 0) + COALESCE(ast, 0)) / NULLIF(def_snaps, 0) AS tackles_100,
    1000.0 * COALESCE(penalties, 0) / NULLIF(off_snaps + def_snaps, 0) AS pen_1000
FROM player_stats s;
"""

# Offensive line: individual public data is thin, so OL players also get their
# team's line-level numbers (shared by the whole unit, labeled as such).
OL_UNIT = r"""
CREATE OR REPLACE TABLE ol_unit AS
SELECT s.season, s.team,
    AVG(sack::INT) FILTER (WHERE dropback) AS unit_sack_rate,
    AVG((sack OR qb_hit)::INT) FILTER (WHERE dropback) AS unit_sack_hit_rate,
    AVG(success::INT) FILTER (WHERE designed_run) AS unit_rush_sr,
    AVG((yards_gained <= 0)::INT) FILTER (WHERE designed_run) AS unit_stuff_rate,
    ANY_VALUE(a.off_adj_rush_100) AS unit_adj_rush,
    ANY_VALUE(a.off_adj_pass_100) AS unit_adj_pass
FROM plays pl
JOIN (SELECT DISTINCT season, posteam AS team FROM plays) s ON s.season = pl.season AND s.team = pl.posteam
JOIN team_adj a ON a.season = s.season AND a.team = s.team
WHERE pl.season_type = 'REG'
GROUP BY ALL;
"""

ALL = [PLAYER_STATS, DERIVED, OL_UNIT]
