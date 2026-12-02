# Working State

## Current goal
2026-12-02: Stabilize production on Vercel (Option A: precomputed public snapshot in DB cache, pages read fast cache + small personal overlay).

## Latest (2026-12-02)
- **Live crash reported:** `/` failed with `TypeError: Cannot read properties of undefined (reading 'map')` (digest `765531091`) and `[snapshot-personal] failed` same error.
- **Root cause:** `season_snapshot_cache.payload` was stored as jsonb string (wrong format) by deployed 69e81dd; deployed reader returned it as-is, causing `.map()` on undefined in snapshot composition. Warm instances could also retain bad in-memory value.
- **Fixes applied:** DB row manually fixed to proper jsonb object (verified: object with players/cells/season). Code fix in `lib/repo/season.ts` (uncommitted before this deploy): defensive parse when payload is string, shape guard (players/matches/questions/season), write via `sql.json(...)` to prevent string-wrapping. Typecheck PASS.
- **Deployed baseline before this push:** `69e81dd` on `frontend-finish`. This change publishes the defensive cache read/write fix.

## Checks run (2026-12-02)
- DB cache row check: `jsonb_typeof=object`, has players/cells/season true.
- `npx tsc --noEmit --pretty false` — PASS.

## Decisions / explicit approvals used
- User approved Option A precompute plan including DB migration (2026-12-02).
- User explicitly approved publishing this fix to live site (2026-12-02).

## Not done / residual risks
- Cron refresh still times out sometimes (`season_snapshot_timeout` / 60s) on Vercel Hobby; cache may become stale if refresh keeps failing. Cache row is currently valid.
- Personal overlay still does per-user DB queries; if pooler is very slow, personal data may degrade/fallback.
- Need post-deploy verification on prod: `/`, `/participants`, `/ratings`, `/lineups`, `/collection`, `/achievements`, `/predictions`, `/matches`, Vercel logs for map/timeout errors.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Verify prod after deploy; if cache becomes stale/fails to refresh, investigate cron refresh path and consider manual/endpoint rewarm or lighter refresh strategy.