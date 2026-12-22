-- HOTFIX 047.6.1 — READ-ONLY production audit (owner)
-- Purpose: find mismatches between won attempts, confirmed wins, achievement progress, and rewards.
-- Safety: READ ONLY. No INSERT/UPDATE/DELETE. Run in a read-only transaction.
-- Schema notes (verified against migrations 0018/0021/0022/0040):
--   winter_trial_attempts / winter_trial_wins have NO season_id (global per profile+trial, 8 unique trials).
--   achievement_user_state / achievement_grants use season_id NULL for lifetime Secret Hunter (winter_trials_won).
--   new_year_campaign_foundations is campaign-scoped (ny2027), not season_id.
--   "Unique trials" = COUNT(DISTINCT trial_id).

BEGIN READ ONLY;

-- 0) Schema sanity (should return rows for all listed columns)
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'winter_trial_attempts' AND column_name IN ('id','profile_id','trial_id','status','finished_at','started_at','play_at'))
    OR (table_name = 'winter_trial_wins' AND column_name IN ('profile_id','trial_id','attempt_id','won_at'))
    OR (table_name = 'achievement_user_state' AND column_name IN ('profile_id','achievement_id','season_id','progress'))
    OR (table_name = 'achievement_grants' AND column_name IN ('profile_id','achievement_id','season_id','tier','reward_kind','granted_at'))
    OR (table_name = 'new_year_campaign_foundations' AND column_name IN ('profile_id','campaign_id','foundation_key','earned_at','chest_id'))
  )
ORDER BY table_name, column_name;

-- 1) CRITICAL: won attempts with no confirmed win row (orphaned win / "not counted")
SELECT a.profile_id,
       p.nickname,
       a.trial_id,
       a.id AS attempt_id,
       a.status,
       a.started_at,
       a.finished_at,
       a.play_at
FROM public.winter_trial_attempts a
LEFT JOIN public.winter_trial_wins w
       ON w.profile_id = a.profile_id AND w.trial_id = a.trial_id
LEFT JOIN public.profiles p
       ON p.id = a.profile_id
WHERE a.status = 'won'
  AND w.profile_id IS NULL
ORDER BY a.finished_at DESC NULLS LAST, a.started_at DESC;

-- 2) Confirmed win rows whose attempt is missing/not won (data integrity mismatch)
SELECT w.profile_id,
       p.nickname,
       w.trial_id,
       w.attempt_id,
       w.won_at,
       a.status AS attempt_status,
       a.finished_at AS attempt_finished_at
FROM public.winter_trial_wins w
LEFT JOIN public.winter_trial_attempts a
       ON a.id = w.attempt_id AND a.profile_id = w.profile_id AND a.trial_id = w.trial_id
LEFT JOIN public.profiles p
       ON p.id = w.profile_id
WHERE a.id IS NULL OR a.status <> 'won'
ORDER BY w.won_at DESC;

-- 3) Snowman-specific focus (reported case)
SELECT a.profile_id,
       p.nickname,
       a.id AS attempt_id,
       a.status,
       a.finished_at,
       a.rules_version,
       w.won_at AS confirmed_won_at,
       CASE WHEN w.profile_id IS NULL THEN 'NO_CONFIRMED_WIN_ROW' ELSE 'CONFIRMED' END AS confirmation
FROM public.winter_trial_attempts a
LEFT JOIN public.winter_trial_wins w
       ON w.profile_id = a.profile_id AND w.trial_id = a.trial_id
LEFT JOIN public.profiles p
       ON p.id = a.profile_id
WHERE a.trial_id = 'snowman'
  AND a.status = 'won'
ORDER BY a.finished_at DESC NULLS LAST;

-- 4) Per-player unique trial progress (source of truth = winter_trial_wins)
-- Includes players with >=1 confirmed win; highlight 7/8 and 8/8.
SELECT w.profile_id,
       p.nickname,
       COUNT(DISTINCT w.trial_id) AS unique_confirmed_wins,
       ARRAY_AGG(DISTINCT w.trial_id ORDER BY w.trial_id) AS trials,
       MIN(w.won_at) AS first_win_at,
       MAX(w.won_at) AS last_win_at
FROM public.winter_trial_wins w
LEFT JOIN public.profiles p ON p.id = w.profile_id
GROUP BY w.profile_id, p.nickname
HAVING COUNT(DISTINCT w.trial_id) >= 1
ORDER BY COUNT(DISTINCT w.trial_id) DESC, MAX(w.won_at) DESC;

-- 5) Progress mismatch: confirmed unique wins vs Secret Hunter achievement progress (lifetime, season_id NULL)
WITH wins AS (
  SELECT profile_id, COUNT(DISTINCT trial_id)::int AS unique_wins
  FROM public.winter_trial_wins
  GROUP BY profile_id
), prog AS (
  SELECT profile_id, progress
  FROM public.achievement_user_state
  WHERE achievement_id = 'secret_hunter'
    AND season_id IS NULL
)
SELECT COALESCE(w.profile_id, pr.profile_id) AS profile_id,
       p.nickname,
       COALESCE(w.unique_wins, 0) AS unique_confirmed_wins,
       COALESCE(pr.progress, 0) AS achievement_progress,
       (COALESCE(w.unique_wins, 0) - COALESCE(pr.progress, 0)) AS delta
FROM wins w
FULL OUTER JOIN prog pr ON pr.profile_id = w.profile_id
LEFT JOIN public.profiles p ON p.id = COALESCE(w.profile_id, pr.profile_id)
WHERE COALESCE(w.unique_wins, 0) <> COALESCE(pr.progress, 0)
ORDER BY ABS(COALESCE(w.unique_wins, 0) - COALESCE(pr.progress, 0)) DESC, unique_confirmed_wins DESC;

-- 6) 8/8 confirmed wins but missing Secret Hunter diamond/cosmetic aura grant
WITH wins AS (
  SELECT profile_id, COUNT(DISTINCT trial_id)::int AS unique_wins
  FROM public.winter_trial_wins
  GROUP BY profile_id
), aura AS (
  SELECT DISTINCT profile_id
  FROM public.achievement_grants
  WHERE achievement_id = 'secret_hunter'
    AND tier = 'diamond'
    AND reward_kind = 'cosmetic'
    AND season_id IS NULL
)
SELECT w.profile_id, p.nickname, w.unique_wins
FROM wins w
LEFT JOIN aura a ON a.profile_id = w.profile_id
LEFT JOIN public.profiles p ON p.id = w.profile_id
WHERE w.unique_wins >= 8
  AND a.profile_id IS NULL
ORDER BY w.unique_wins DESC;

-- 7) 8/8 confirmed wins but missing NY2027 santa foundation (secret_hunter)
WITH wins AS (
  SELECT profile_id, COUNT(DISTINCT trial_id)::int AS unique_wins
  FROM public.winter_trial_wins
  GROUP BY profile_id
), santa AS (
  SELECT profile_id, earned_at, chest_id
  FROM public.new_year_campaign_foundations
  WHERE campaign_id = 'ny2027' AND foundation_key = 'secret_hunter'
)
SELECT w.profile_id, p.nickname, w.unique_wins, s.earned_at AS santa_earned_at, s.chest_id
FROM wins w
LEFT JOIN santa s ON s.profile_id = w.profile_id
LEFT JOIN public.profiles p ON p.id = w.profile_id
WHERE w.unique_wins >= 8
  AND s.profile_id IS NULL
ORDER BY w.unique_wins DESC;

-- 8) Santa foundation exists but no 8/8 unique confirmed wins (unexpected / review)
WITH wins AS (
  SELECT profile_id, COUNT(DISTINCT trial_id)::int AS unique_wins
  FROM public.winter_trial_wins
  GROUP BY profile_id
), santa AS (
  SELECT profile_id, earned_at, chest_id
  FROM public.new_year_campaign_foundations
  WHERE campaign_id = 'ny2027' AND foundation_key = 'secret_hunter'
)
SELECT s.profile_id, p.nickname, COALESCE(w.unique_wins, 0) AS unique_confirmed_wins, s.earned_at, s.chest_id
FROM santa s
LEFT JOIN wins w ON w.profile_id = s.profile_id
LEFT JOIN public.profiles p ON p.id = s.profile_id
WHERE COALESCE(w.unique_wins, 0) < 8
ORDER BY unique_confirmed_wins DESC;

-- 9) Duplicate/overlapping attempts sanity (should be impossible by constraints/indexes, but audit anyway)
SELECT profile_id, trial_id, COUNT(*) FILTER (WHERE status = 'active') AS active_attempts,
       COUNT(*) FILTER (WHERE status = 'won') AS won_attempts,
       COUNT(DISTINCT CASE WHEN status='won' THEN trial_id END) AS won_trial_flags
FROM public.winter_trial_attempts
GROUP BY profile_id, trial_id
HAVING COUNT(*) FILTER (WHERE status = 'active') > 1
ORDER BY active_attempts DESC;

ROLLBACK; -- read-only audit, no changes
