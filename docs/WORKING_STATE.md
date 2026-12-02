# Working State

## Current goal
2026-12-02: Stabilize Render deploy - site loads, login works, no false guest state.

## Latest (2026-12-02)
- **Rollback deployed (a707867)** to 2dd6378 baseline.
- **Streaming/layout fix deployed (24c6b55)**.
- **Render snapshot resilience deployed (f066fd9)**: precomputed cache fast path, degraded fallback, persistent DB settings.
- **Viewer resilience deployed (090eda8, 81cb1a0)**.
- **Current fix (not yet published):** overlay logged-in viewer onto precomputed/public snapshot so login/guest state is correct on Render; clear viewer-specific personal fields when serving public fallback. Typecheck PASS.

## Checks run
- `npx tsc --noEmit --pretty false` — PASS (after overlay fix).

## Decisions / explicit approvals
- User chose Option A: overlay viewer info on fast cached snapshot (accepted tradeoff: personal pending/day-result may be delayed on fallback).

## Not done / residual risks
- Precomputed/public fast path now returns pending/myLastClosedDayResult as null for viewers; acceptable short-term, but personal data should be restored when full DB load is healthy.
- Render free tier cold starts.
- DATABASE_URL should be session pooler/direct on Render.
- Need publish + live verification of login.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Get publish approval, push, verify login and guest state on Render.