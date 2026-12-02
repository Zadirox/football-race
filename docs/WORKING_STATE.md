# Working State

## Current goal
2026-12-02: Emergency rollback to get production working today. User chose rollback to point 1 (2026-11-30, after Vercel dub1 region setup, before the long snapshot/timeout fix chain).

## Latest (2026-12-02)
- **Rollback performed:** code restored to commit `2dd6378` ("chore: redeploy with dub1 function region", 2026-11-30) as a new commit on `frontend-finish`. All snapshot/cache/auth timeout-fix chain commits after 2dd6378 are removed from the working tree state (history preserved).
- **DB note:** additive migration `0020_snapshot_cache.sql` remains in the database but is not used by rolled-back code. Harmless.
- **Unrelated dirty files preserved in worktree (not committed):** `docs/superpowers/specs/2026-11-22-board-phase1-pack-choice-and-new-mechanics-design.md`, `lib/data/team-names.ts`, `lib/game/board.ts`, `tests/unit/board.test.ts`.

## Checks run (2026-12-02)
- No typecheck/build run after rollback in this step (rollback is a tree restore to a previously committed state).

## Decisions / explicit approvals used
- User chose Option A rollback, point 1 (2026-12-02).
- User explicitly confirmed rollback: "Да, откатываем" (2026-12-02).

## Not done / residual risks
- Rolled-back version may still have issues under current Supabase pooler/Vercel Hobby conditions; it predates many stability attempts.
- Post-deploy verification needed on prod.
- Unrelated dirty/untracked files must not be touched.

## Next step
- Push/deploy this rollback (with user confirmation already given), verify prod tabs, then decide if further fixes needed from this baseline.