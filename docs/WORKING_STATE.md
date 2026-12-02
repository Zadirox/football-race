# Working State

## Current goal
2026-12-02: Stabilize production on Vercel. User chose Option A (precompute public snapshot in background, pages read ready result). Implemented DB cache table + cron refresh + fast cache read path.

## Latest (2026-12-02)
- **Live issue before this change:** pages loaded but showed degraded/fake data ("Ты зритель", wrong players) because DB was too slow and serverless couldn't fill cache in background; earlier 300s hangs fixed by removing unstable_cache and adding hard timeout guards.
- **Implemented:** `supabase/migrations/0020_snapshot_cache.sql` (table `season_snapshot_cache`) applied to DB. `lib/repo/season.ts` now reads/writes precomputed public snapshot from DB cache (single-row fast read), falls back to heavy build with timeouts. Cron routes (`sync-live`, `sync-fixtures`) refresh cache after sync. Cache manually primed locally (`ok`).
- **Deployed commits on branch:** up to `79dd305` was deployed earlier; this batch pending commit/push.

## Checks run (2026-12-02)
- `npx tsc --noEmit --pretty false` — PASS.
- Migration 0020 applied to DB — OK.
- `tmp/refresh-cache.mjs` — `ok` (snapshot cache primed).

## Decisions / explicit approvals used
- User approved Option A precompute plan including DB migration (2026-12-02).

## Not done / residual risks
- Need commit/push/deploy and verify on prod.
- Personal overlay still does small per-user DB queries; if pooler is very slow, personal data may be empty/fallback.
- Cache freshness depends on cron (every few min) and on mutations not yet triggering refresh.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Commit/push/deploy, verify all tabs show real data, check Vercel logs for 300s/CONNECTION_DESTROYED.