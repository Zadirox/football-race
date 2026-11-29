# Working State

## Current goal
2026-11-29: Post-final-review risk fixes for Achievements Phase 1 (user-confirmed A/B1b/B2b/B3b). Implementation and verification are done locally on `frontend-finish`; rollout actions (migration apply, DB-backed smoke, push, backfill write) remain blocked pending explicit user confirmation.

## Completed
- **Achievements Phase 1 implemented (local commits, not pushed):** catalog/types, pure evaluation, core schema migration `supabase/migrations/0018_achievements_core.sql`, repo idempotent awards/grants/progress/privacy, server actions, achievements screen/badge/unlock toast, profile showcase/privacy control, progress hooks, retroactive backfill script `scripts/backfill-achievements.ts`. Commits: `e88dfe8`, `8cb8754`, `06e45ae`, `9fa27b7`, `1220b37`, `12768b8`, `548a689`, `dc5ab2c`, `fda8daa`, `ca8a42e`, `aab36f3`, `3693d6e`, `d769901`, `d7a6e33`.
- **Post-review fixes applied (uncommitted, local):** confirmed decisions `B1b, B2b, B3b` and related risks C1/I2/I3/I4/I6.
  - **C1 fail-open/tx safety:** `recordAchievementProgressSafe` isolates achievement writes in savepoint when available, catches/logs storage errors, and avoids opportunistic reconciliation inside tx savepoints. `getAchievementsStateForProfile`, `markAchievementUnlocksSeen`, and `setAchievementPrivacy` catch/log storage failures (privacy setter rethrows after log for explicit action feedback).
  - **B1b pending rewards:** added `supabase/migrations/0019_achievement_reward_pending.sql` with `achievement_grants.reward_status/reward_issued_at/reward_error`, pending index, and `pack_grants.reward_ref_id` unique guard. Pack/points rewards are marked pending when no active pack/season context is available and can be reconciled idempotently via `reconcilePendingAchievementRewards`.
  - **B3b retroactive reward issuance:** `scripts/backfill-achievements.ts` now issues retroactive rewards idempotently on inserted grants and reconciles pending reward grants; write mode still requires `--write --confirm BACKFILL_ACHIEVEMENTS`. Backfill insert conflict now upgrades `highest_tier/unlocked_at` (I3).
  - **B2b/I5 locked secrets:** locked secret achievements hide title/description/progress/tiers/thresholds/unlocked state/metric in repo view; UI shows locked secret placeholder without progress/tier leakage.
  - **I2 pack reward idempotency:** achievement-issued pack grants use `reward_ref_id + grant_index` unique guard (`pack_grants_reward_ref_uidx`).
  - **I4 non-farmable lineups_saved:** lineup save records `lineups_saved` as absolute `count(*)` of `lineup_slots` for profile (idempotent, not +1 per save).
  - **I6 privacy helper:** `visibleAchievementsForPrivacy` now filters `showcase_only` by selected ids (safe default empty).

## Decisions confirmed
- 2026-11-29: Achievements Phase 1 plan approved; subagent-driven execution selected; commits inside approved plan pre-approved (B). No push / no real DB migration/application without separate explicit confirmation.
- 2026-11-29: Achievements remain behind `ACHIEVEMENTS_ENABLED` / `NEXT_PUBLIC_ACHIEVEMENTS_ENABLED` (opt-in, default off).
- 2026-11-29: User confirmed post-review fix direction A with `B1b, B2b, B3b`.

## Not done / risks / approvals pending
- **No real DB migration applied.** `0018_achievements_core.sql` and new `0019_achievement_reward_pending.sql` exist locally but are not applied to dev/prod DB.
- **No push/deploy.** Achievement commits and post-review fixes are local only.
- **No DB-backed/manual smoke.** Required before rollout: achievements screen load, privacy (owner/non-owner), unlock notification once, tier upgrade display replacement, seasonal/lifetime labels, reward issuance/pending reconciliation, B2b secret hiding, and flag-off/flag-on behavior in schema-ready env.
- **Backfill not executed.** `scripts/backfill-achievements.ts` write mode not run. Any real write requires explicit approval, dry-run review, and safe DB target.
- **0019 dependency:** code paths for pack/points reward status/reconciliation assume `0019` columns/indexes. Do not enable achievements in an environment missing `0018+0019`.
- **Remaining residual risks:** showcase selection UI is still absent (privacy-safe but UX-poor); backfill issues rewards idempotently but should be validated in DB-backed rehearsal; core actions are fail-open for achievement storage errors (logged), so achievement progress can lag if storage unavailable/misconfigured.
- **Pre-existing dirty/unrelated worktree items (do not touch/commit):** `docs/superpowers/specs/2026-11-22-board-phase1-pack-choice-and-new-mechanics-design.md`, `lib/game/board.ts`, `tests/unit/board.test.ts`, `.playwright-mcp/`, `tmp/`, `клубы/`, `сборные/`, `public/packs/*.orig.png`.

## Checks run (actual results)
- `npx tsc --noEmit` — **PASS** (exit 0, after fixing PS-mangled template literals introduced during patching).
- `npx vitest run tests/unit/achievements-catalog.test.ts tests/unit/achievements-evaluate.test.ts tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-rewards.test.ts tests/unit/achievements-ui.test.ts` — **PASS** (5 files, 17 tests).
- `npm run test:run` — **PASS** (42 files, 428 tests).

## Next step (requires explicit confirmation before rollout actions)
- Review and apply `supabase/migrations/0018_achievements_core.sql` and `0019_achievement_reward_pending.sql` in approved target DB (in order).
- Run DB-backed smoke in safe dev/stage with achievements flag enabled only after schema is ready.
- Run `scripts/backfill-achievements.ts` dry-run, review output, then write only with explicit approval; verify idempotency and reward reconciliation.
- Decide commit/push/deploy scope for post-review fixes; commits inside the approved achievements plan were pre-approved earlier, but this is post-review remediation - get explicit confirmation if user wants a separate commit/checkpoint.
