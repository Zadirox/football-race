# Working State

## Current goal
2026-12-02: Stabilize production on Vercel by reworking data-reading path (Option A) after Option C showed env/pooler type were not root cause. Approach A implemented in code: split public/personal snapshot loading; resilience fixes for lineups/collection/achievements.

## Latest (2026-12-02)
- **Site is live** (maintenance removed, then fixes deployed). Production shows mixed results from last check: Matches/Predictions/Ratings/Participants/Effects/Rules worked at the time; Lineups returned “Данные сезона не загрузились”; Admin stuck loading; Collection/Achievements had odd login/encoding messages. Fresh Vercel logs showed `CONNECTION_DESTROYED` on `/admin`, `/lineups`, and cron timeouts.
- **Code changes (not yet deployed from this session’s implementation):** `lib/repo/season.ts` now builds a cached public snapshot and merges a small personal overlay (me, pending, my choices/answered counts, my last closed day result). `app/(game)/collection/page.tsx` mojibake fixed and DB-error handling improved. `app/(game)/lineups/page.tsx` made resilient to DB/getActiveSeason errors. `lib/actions/achievements.ts` avoids false “log in” on DB errors when a viewer is known.
- **Typecheck:** `npx tsc --noEmit --pretty false` passed.

## Checks run (2026-12-02, actual results)
- `npx tsc --noEmit --pretty false` — PASS.
- Production browser check earlier today showed residual instability (CONNECTION_DESTROYED on some pages, cron timeouts). No post-change production verification yet.

## Decisions / explicit approvals used
- Option A chosen: stay on Vercel, rework data-reading path. Approach A chosen: split public (shared cache) + personal overlay.
- User confirmed plan to implement approach A.

## Not done / residual risks
- Changes above not committed/pushed/deployed in this sequence yet (need to commit and deploy).
- Public snapshot cache and personal overlay still hit DB on misses; pooler connection issues can persist if Supabase is unstable, but load is reduced and shared. Further work may include lighter queries, durable shared cache, or host move if still unstable.
- Unrelated dirty/untracked files must not be touched (see prior notes).

## Next step
- Commit and push changes, redeploy, then re-test all tabs and check Vercel logs for CONNECTION_DESTROYED/timeouts.