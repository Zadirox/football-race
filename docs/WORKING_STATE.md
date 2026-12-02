# Working State

## Current goal
2026-12-02: Stabilize production on Vercel (Option A: precomputed public snapshot in DB cache, pages read fast cache + small personal overlay).

## Latest (2026-12-02)
- **Crash fix deployed (bdddcbc):** Fixed `season_snapshot_cache` payload shape bug causing `TypeError: Cannot read properties of undefined (reading 'map')` on `/`. Added defensive cache read + shape guard + `sql.json` write. DB row was corrected manually.
- **Auth/viewer flip issue:** User reported intermittent false logout to "Ты зритель" and actions stopping. User chose Option C (fast local session check + no flip to viewer on transient failure). Implemented in `lib/auth/session.ts`: getSession() fast path, getUser() fallback, profile cache, stale-cache fallback, minimal authenticated fallback when profile temporarily unavailable. Typecheck PASS. Publishing in this step.

## Checks run (2026-12-02)
- DB cache row check: `jsonb_typeof=object`, has players/cells/season true.
- `npx tsc --noEmit --pretty false` — PASS (after both fixes).

## Decisions / explicit approvals used
- User approved Option A precompute plan including DB migration (2026-12-02).
- User explicitly approved publishing crash fix (2026-12-02).
- User chose Option C for auth/viewer flip resilience (2026-12-02) and approved publishing.

## Not done / residual risks
- Cron refresh still times out sometimes (`season_snapshot_timeout` / 60s) on Vercel Hobby; cache may become stale if refresh keeps failing.
- Personal overlay does per-user DB queries; if pooler is very slow, personal data may degrade.
- Auth fallback returns minimal viewer (nickname "Игрок", role "player") only when authenticated session exists but profile unavailable and no cache - rare, temporary degradation.
- Need post-deploy verification on prod: false viewer flip, actions, all main tabs, Vercel logs.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Verify prod after deploy for false logout/viewer flip and general tab stability; monitor Vercel logs.