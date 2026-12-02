# Working State

## Current goal
2026-12-02: Emergency stabilization after rollback. User chose Option B (pages open immediately, data loads in browser/streamed) for Ratings/Participants and layout.

## Latest (2026-12-02)
- **Rollback deployed (a707867):** restored code to `2dd6378` (2026-11-30, after Vercel dub1 setup, before timeout-fix chain). Rollback worked partially; Ratings and Participants still failed to open due to heavy server-side DB loads.
- **Option B implemented:** `app/(game)/layout.tsx` now renders shell immediately; Header/Hud/DayResultsSummary load snapshot in Suspense. `app/(game)/ratings/page.tsx` and `app/(game)/participants/page.tsx` now show loading fallback and load data inside Suspense. Typecheck PASS. Publishing in this step.

## Checks run (2026-12-02)
- `npx tsc --noEmit --pretty false` — PASS.

## Decisions / explicit approvals used
- User chose rollback A/point 1 and confirmed publish.
- User chose A for diagnosis, then B for fix (streaming/client-loading approach) and confirmed publish.

## Not done / residual risks
- Heavy snapshot/DB queries still run on server; if DB/pooler is slow, data may arrive late or fail after shell loads. Streaming may cut off on hard timeout.
- Other tabs may still block on their own data loads; layout shell now non-blocking.
- DB cache table 0020 exists in DB but rolled-back code doesn't use it.
- Post-deploy verification needed.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Verify prod after deploy; if data still fails to load, consider targeted cache-read (Option A from prior choice) or further per-page streaming.