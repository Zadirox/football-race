# Working State

## Current goal
2026-12-02: Stabilize Render deploy + fix cron/sync setup + urgent prediction data bugs (variant C chosen).

## Latest (2026-12-02)
- Render live; login/guest loop fixed (`4644f07`).
- Cron-job.org: all 4 jobs were pointing to old Vercel URL (404). Updated all 4 to Render URLs with same auth. Observed: close-matchday OK, sync-live OK, sync-fixtures hit 30s timeout once (cold start, will retry), expire-pending pending next run.
- Prediction bug root cause: baked question prompt/options had stale team names after match identity/name drift; sync inserts questions only when missing (no prompt refresh). 15 scheduled questions across 3 matches affected; 10 already had player answers (keys unchanged).
- **DB fix applied (user-approved):** updated prompt/options text+labels for those 15 questions only; rules/kinds/option keys/answers untouched. Invalidated `season_snapshot_cache` key `season:public:v1`. Live verification: Real Sociedad-Real Madrid now shows correct question text.
- **Code guard added (user-approved, variant A):** sync now refreshes stale prompt/options when match team names drift, only if option keys stay identical. Typecheck PASS. Committed `2150262`, pushed to `frontend-finish`, manual deploy triggered on Render (building at report time).

## Checks run
- Supabase SQL: pre-fix scope query, post-fix verification select (15 rows correct), cache delete returning 1 row.
- Live browser check on Render /predictions: Real Sociedad-Real Madrid questions show correct team text after DB fix+cache invalidation.
- `npx tsc --noEmit --pretty false` — PASS after code guard.

## Decisions / explicit approvals
- User chose C: fix 15 scheduled now + add recurrence guard + clean closed old matches later after confirmation.
- User explicitly approved DB mutation for the 15 scheduled questions.
- User explicitly approved implementing recurrence guard and publishing it.

## Not done / residual risks
- Render deploy of `2150262` was in progress at last check; needs live confirmation when build finishes.
- 25+ other affected question groups in closed/past matchdays (last 30 days heuristic) not cleaned yet; awaiting confirmation.
- Render env missing SSTATS_API_KEY (extended stats may not sync). User must add.
- sync-fixtures cron hit 30s timeout once; monitor.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Confirm Render deploy `2150262` is live, then get confirmation on whether to clean stale question text in closed/past matches (DB mutation, separate approval).