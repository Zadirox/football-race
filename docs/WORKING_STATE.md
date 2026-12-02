# Working State

## Current goal
2026-12-02: Emergency stabilization on Render. Rollback baseline plus safe resilience fixes for season snapshot timeout/500.

## Latest (2026-12-02)
- **Rollback deployed (a707867):** restored to `2dd6378` baseline.
- **Streaming/layout fix deployed (24c6b55):** layout and Ratings/Participants open with Suspense.
- **Render migration:** user deployed to Render (football-race.onrender.com). Logs showed `season_snapshot_timeout` causing 500s. User confirmed fix.
- **Fix implemented now:** `lib/repo/season.ts` reads precomputed `season_snapshot_cache` fast path, never throws 500 on snapshot timeout (returns stale/precomputed/degraded fallback). `lib/db.ts` adjusted for persistent server (no forced 6543 rewrite, ssl require for Supabase, persistent-friendly pool settings). `lib/types.ts` adds optional `degraded` flag. Typecheck PASS.

## Checks run (2026-12-02)
- `npx tsc --noEmit --pretty false` — PASS.

## Decisions / explicit approvals used
- Rollback point 1 confirmed.
- Option B streaming confirmed and published.
- Render migration chosen (Option A) by user.
- User confirmed implementing and publishing Render snapshot-resilience + DB connection adjustments.

## Not done / residual risks
- Precomputed cache must stay fresh; if cron/refresh doesn't update it, users see stale/degraded data.
- Render free tier sleeps; cold starts add delay.
- Logged-in personal state may be missing when serving public precomputed fallback.
- DATABASE_URL mode on Render should be verified (session pooler/direct often better than transaction pooler on persistent server); code no longer forces 6543.
- Post-deploy verification needed.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Push, verify Render deploy, check site/logs; if DB connection still slow, verify DATABASE_URL pooler mode in Render env.