# Working State

## Current goal
2026-11-29: Task 9 verification/docs for Achievements Phase 1. Implementation (Tasks 1-8) is committed locally on `frontend-finish`; this task records verification, rollout notes, and current state. No push, no real DB migration/application.

## Completed
- **Achievements Phase 1 implemented (local commits, not pushed):** catalog/types, pure evaluation, core schema migration `supabase/migrations/0018_achievements_core.sql`, repo idempotent awards/grants/progress/privacy, server actions, achievements screen/badge/unlock toast, profile showcase/privacy control, progress hooks, retroactive backfill script `scripts/backfill-achievements.ts`. Commits: `e88dfe8`, `8cb8754`, `06e45ae`, `9fa27b7`, `1220b37`, `12768b8`, `548a689`, `dc5ab2c`, `fda8daa`, `ca8a42e`, `aab36f3`, `3693d6e`, `d769901`.
- **Feature flag:** achievements gated by `ACHIEVEMENTS_ENABLED` (opt-in, default off; see `dc5ab2c` / `lib/env.ts`).
- **Verification (this task):** focused achievements unit tests PASS; `npx tsc --noEmit` PASS; full `npm run test:run` PASS. Details below.
- **Previous recent work retained in context:** 2026-11-29 whitelist domestic scope fix (Barca/Deportivo) committed/pushed as recorded earlier; legendary reveal/live stats/club sync/Ligue 1 roster fixes remain as previously recorded.

## Decisions confirmed (user, this task/session)
- 2026-11-29: Achievements Phase 1 plan approved by user (B1 answers); user gave explicit execution permission and selected subagent-driven execution in current session (Option B commits pre-approved in plan). No push. No real DB migration/application.
- Achievements feature remains behind `achievementsEnabled` env flag, default off.

## Not done / risks / approvals pending
- **No real DB migration applied.** `supabase/migrations/0018_achievements_core.sql` exists but has not been applied to dev/prod DB.
- **No push/deploy.** All achievement commits are local on `frontend-finish`.
- **Manual smoke not run.** Dev server/DB smoke was not executed in this task (no confirmed safe dev runtime/DB context for interactive smoke; do not fabricate). Required smoke before rollout: achievements screen loads, profile showcase respects privacy, unlock notification appears once, tier upgrade replaces lower tier in display, seasonal/lifetime labels correct.
- **Rollout steps remaining:** review/apply migration in appropriate environment with explicit approval; enable `ACHIEVEMENTS_ENABLED`/`NEXT_PUBLIC_ACHIEVEMENTS_ENABLED` as needed; run backfill script only with explicit confirmation/dry-run review; smoke in dev/stage; monitor idempotency/privacy/season boundaries/reward issuance.
- **Known follow-ups/risks from spec:** double grant/duplicate upgrade protection relies on grant ledger uniqueness - validate in DB-backed smoke; retroactive unreliable data must not be granted; privacy leakage must be checked on public profile/API; seasonal boundaries must be isolated; reward economy abuse prevented by idempotent grants.
- **Pre-existing dirty/unrelated worktree items (do not touch/commit):** `docs/superpowers/specs/2026-11-22-board-phase1-pack-choice-and-new-mechanics-design.md`, `lib/game/board.ts`, `tests/unit/board.test.ts`, `.playwright-mcp/`, `tmp/`, `клубы/`, `сборные/`, `public/packs/*.orig.png`.
- **Previously noted unresolved items:** temporary test pack `00000000-0000-0000-0000-00000000a999` and grants remain in DB; remove only with explicit confirmation. Betis-Rayo sstats detailed stats may need successful sync to recover. Monitor Deportivo-Barca FD/sstats duplicate/attachment behavior.

## Checks run (actual results)
- `npm run test:run -- tests/unit/achievements-catalog.test.ts tests/unit/achievements-evaluate.test.ts tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-rewards.test.ts` — **PASS** (4 files, 13 tests, 308ms).
- `npx tsc --noEmit` — **PASS** (no output, exit 0).
- `npm run test:run` — **PASS** (42 files, 428 tests, 2.02s).

## Next step
- Get explicit approval for rollout actions: apply `0018_achievements_core.sql` to target DB, enable achievements flag in target env, deploy/push as approved.
- Run manual smoke in dev/stage with DB-backed data: achievements screen, profile privacy/showcase, unlock notification once, tier upgrade display replacement, seasonal/lifetime labels.
- Run `scripts/backfill-achievements.ts` in dry-run mode first, then real write only with explicit approval; verify idempotency.
- Update PROJECT_TRACKER/docs if rollout decisions change.