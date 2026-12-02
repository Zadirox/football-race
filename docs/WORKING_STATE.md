# Working State

## Current goal
2026-12-02: Fix missing Barcelona-Atletico match on live site and stabilize sync-fixtures/sync-live.

## Latest (2026-12-02)
- Prediction data bug (variant C) completed earlier: 15 scheduled questions fixed, 181 closed/past stale questions cleaned, recurrence guard committed/pushed (`2150262`, docs `48ef6c0`).
- **Manual match attachment (user-approved DB mutation):** fixed corrupted canonical_key on Real Sociedad-Real Madrid matchday_matches row in 2026-12-02 matchday (`e6815f81...`), then attached Barcelona-Atletico (`matches.id 06b61f35...`, football-data 564857, 2026-12-02 20:30:00Z, PD) to that matchday with `in_scope=true`, canonical_key `барселона::атлетико мадрид`. Next successful sync-live should generate questions/update status.
- **Sync reliability fix (user-approved):** sync-fixtures and sync-live cron routes now retry on CONNECTION_CLOSED/CONNECTION_DESTROYED in addition to CONNECTION_ENDED. Typecheck PASS. Commit/push/deploy pending in this step.

## Checks run
- Cron-job.org: sync-live succeeded 22:44:12 (16s), sync-fixtures timed out 22:44:14 (30s). Earlier failures showed HTTP errors.
- Render logs: sync connection errors CONNECTION_ENDED/CLOSED/DESTROYED to Supabase pooler.
- Supabase SQL: confirmed Barcelona-Atletico missing from matchday_matches; found corrupted canonical_key on Real Sociedad-Real Madrid row; fixed + attached Barcelona-Atletico (returning row confirmed). 
- `npx tsc --noEmit --pretty false` — PASS.

## Decisions / explicit approvals
- User chose C: manually show match + fix sync reliability.
- User explicitly approved both DB mutation and code fix/publish ("Да, делай оба").

## Not done / residual risks
- Barcelona-Atletico attached but questions/status need next successful sync-live/sync-fixtures run; verify on live.
- sync-fixtures still subject to cron-job.org 30s hard timeout and Render cold starts; connection-retry fix reduces DB-drop failures but may not eliminate all timeouts.
- Render env missing SSTATS_API_KEY (extended stats may not sync).
- Unrelated dirty/untracked files must not be touched.

## Next step
- Commit/push/deploy reliability fix, confirm Render build live, verify Barcelona-Atletico appears on live and sync jobs succeed.