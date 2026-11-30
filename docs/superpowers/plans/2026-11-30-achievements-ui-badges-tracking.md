# Achievements UI, Badges, Copy, and Tracking Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make achievements user-friendly and correct by rewriting copy, showing rewards clearly, adding generated badge art, polishing UI, and implementing missing tracking for currently unearnable achievements.

**Architecture:** Keep the existing achievements core (catalog + pure evaluation + repo + actions + UI) and extend it in-place. Catalog becomes the single source for user-facing copy and reward labels; repo gains missing metric computation/sync; UI renders badge images and reward-per-tier details. Badge assets are static PNGs in `public/badges/achievements/` referenced by achievement id.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, Tailwind/CSS in `app/globals.css`, Supabase/Postgres via `lib/db`/repo layer, existing `experimental_image_generate` tool for badge generation.

**Spec:** `docs/superpowers/specs/2026-11-30-achievements-ui-badges-tracking-design.md`

## Global Constraints

- No commit/push/deploy/DB mutation without explicit user approval; do not revert unrelated user changes.
- Do not touch unrelated dirty files: `docs/superpowers/specs/2026-11-22-board-phase1-pack-choice-and-new-mechanics-design.md`, `lib/game/board.ts`, `tests/unit/board.test.ts`, `.playwright-mcp/`, `tmp/`, `клубы/`, `сборные/`, `public/packs/club-pack.orig.png`, `public/packs/national-pack.orig.png`.
- Achievements remain behind `ACHIEVEMENTS_ENABLED` / `NEXT_PUBLIC_ACHIEVEMENTS_ENABLED` opt-in flags.
- No fake retroactive awards where data is unreliable; mark/defer explicitly.
- Reward kinds stay within existing system: `badge`, `points`, `pack`, `valuable_pack`, `cosmetic`, `showcase`.
- Secret achievements: locked state hides name/condition/progress/reward details as already enforced; unlocked state shows real name/condition/reward.
- UI text must be plain Russian, user-friendly, no `draft`/internal notes.

## Review Focus

- **Unlocked secret leakage:** locked secret cards/toasts/profile must not expose real secret title/condition/reward/progress; unlocked must show real copy.
- **False-positive tracking:** newly implemented metrics must not award on incomplete/ambiguous data (especially perfect day, survivor, series, podium/champion, climber).
- **Reward display mismatch:** UI reward labels must match catalog reward kind/amount exactly, including packs/valuable packs/points/cosmetics.
- **Badge missing/fallback:** missing badge image must degrade gracefully (no broken layout/icon-only fallback).
- **Privacy/showcase honesty:** "showcase only" mode must not imply per-achievement selection exists if it does not.

## File Structure

- `lib/achievements/catalog.ts` — source of truth for achievement copy, thresholds, reward notes removed from user-facing UI; add badge path helper or keep convention by id.
- `lib/achievements/types.ts` — add optional badge/image field if needed by view model (prefer deriving from id to avoid schema churn).
- `lib/achievements/ui.ts` — labels, reward formatting, badge path helpers, filter/group helpers.
- `lib/repo/achievements.ts` — metric computation/sync for missing achievements; view-model mapping includes badge/reward display data.
- `lib/types.ts` — extend achievement view types only if necessary for UI (badge path, reward label fields).
- `components/achievements/AchievementsScreen.tsx` — main achievements UI redesign.
- `components/achievements/AchievementUnlockToast.tsx` — badge + clearer reward/condition display.
- `components/achievements/AchievementPrivacyControl.tsx` — honest copy for showcase-only limitation.
- `components/achievements/AchievementsBadge.tsx` — no major logic change; keep behavior.
- `app/(game)/profile/[id]/page.tsx` — profile achievement showcase polish.
- `app/globals.css` — achievement/badge/card styles, responsive layout, tier visuals.
- `public/badges/achievements/*.png` — 22 generated badge assets.
- `tests/unit/achievements-*.test.ts` — update/add coverage for copy, reward labels, metric computation, privacy/secret masking.

## Task 1: Audit baseline and lock test targets

**Files:**
- Read: `lib/achievements/catalog.ts`, `lib/repo/achievements.ts`, `components/achievements/AchievementsScreen.tsx`, `components/achievements/AchievementUnlockToast.tsx`, `app/(game)/profile/[id]/page.tsx`
- Test: `tests/unit/achievements-catalog.test.ts`, `tests/unit/achievements-evaluate.test.ts`, `tests/unit/achievements-repo-helpers.test.ts`, `tests/unit/achievements-rewards.test.ts`, `tests/unit/achievements-ui.test.ts`

- [ ] **Step 1: Run existing achievement tests**

Run: `npx vitest run tests/unit/achievements-catalog.test.ts tests/unit/achievements-evaluate.test.ts tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-rewards.test.ts tests/unit/achievements-ui.test.ts`  
Expected: PASS (baseline before changes).

- [ ] **Step 2: Record baseline gaps in plan notes / working state during execution**

Capture: draft strings in user-visible descriptions, no reward-per-tier UI, no badge assets, 12 untracked metrics, showcase-only selection missing.  
Expected: clear gap list used by subsequent tasks.

- [ ] **Step 3: Commit**

No commit unless user explicitly requests a checkpoint.

## Task 2: Rewrite catalog copy and reward clarity

**Files:**
- Modify: `lib/achievements/catalog.ts`
- Modify: `lib/achievements/ui.ts`
- Test: `tests/unit/achievements-catalog.test.ts`, `tests/unit/achievements-ui.test.ts`

- [ ] **Step 1: Write failing tests for user-facing copy/rules**

Add tests asserting:
- no user-visible description contains `draft`/`Draft`/`чернов`/`TODO`.
- secret catalog entries have real post-unlock titles/descriptions (locked masking remains in repo/view layer).
- reward formatter returns clear Russian labels: `Значок`, `+N очков`, `Обычный пак`, `Ценный пак`, `Косметика`, `Витрина`.
- every achievement has non-empty title/description and each tier has reward kind/amount consistency.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/achievements-catalog.test.ts tests/unit/achievements-ui.test.ts`  
Expected: FAIL on new copy/reward expectations.

- [ ] **Step 3: Implement catalog copy cleanup**

Update `ACHIEVEMENTS_CATALOG` descriptions to plain user-friendly Russian. Remove draft phrasing from descriptions. Keep reward notes internal only if not shown; preferably remove/neutralize notes. Ensure thresholds and rewards match approved rules.

- [ ] **Step 4: Add reward formatting helpers in `lib/achievements/ui.ts`**

Add helpers like `formatAchievementReward(reward)` and `formatAchievementTierTarget(...)` used by UI/toast/profile. Keep them pure and tested.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/unit/achievements-catalog.test.ts tests/unit/achievements-ui.test.ts`  
Expected: PASS.

- [ ] **Step 6: Commit**

Checkpoint commit only if user explicitly requests it.

## Task 3: Define and generate badge assets (22 images)

**Files:**
- Create: `public/badges/achievements/predictor.png`
- Create: `public/badges/achievements/matchday_participant.png`
- Create: `public/badges/achievements/sniper.png`
- Create: `public/badges/achievements/exact_score.png`
- Create: `public/badges/achievements/perfect_day.png`
- Create: `public/badges/achievements/traveler.png`
- Create: `public/badges/achievements/risk_taker.png`
- Create: `public/badges/achievements/survivor.png`
- Create: `public/badges/achievements/finisher.png`
- Create: `public/badges/achievements/pack_opener.png`
- Create: `public/badges/achievements/collector.png`
- Create: `public/badges/achievements/rare_find.png`
- Create: `public/badges/achievements/full_team.png`
- Create: `public/badges/achievements/coach.png`
- Create: `public/badges/achievements/tactician.png`
- Create: `public/badges/achievements/perfect_bet.png`
- Create: `public/badges/achievements/present.png`
- Create: `public/badges/achievements/streak.png`
- Create: `public/badges/achievements/season_veteran.png`
- Create: `public/badges/achievements/podium.png`
- Create: `public/badges/achievements/champion.png`
- Create: `public/badges/achievements/climber.png`
- (Secret achievements: use ids as in catalog; if catalog ids include `secret_*`, file names follow them.)
- Modify: `lib/achievements/ui.ts` (badge path helper)
- Test: `tests/unit/achievements-ui.test.ts`

- [ ] **Step 1: Write failing tests for badge path convention**

Add `achievementBadgeSrc(id)` (or equivalent) returning `/badges/achievements/${id}.png` and tests for known ids/fallback behavior.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/achievements-ui.test.ts`  
Expected: FAIL because helper missing.

- [ ] **Step 3: Generate badges with consistent style**

Use `experimental_image_generate` with consistent prompt base:
- flat isometric achievement badge icon, single centered object, game UI style
- dark navy outline `#0b141c`, lime `#c8f25a` accent, slate `#8fa6b8`, amber `#ffc46b`/terracotta `#e4573d` only when semantically useful
- soft light top-left, transparent/clean background, no text, no watermark, 512x512
- one image per achievement id, saved to `public/badges/achievements/<id>.png`

Generate in small batches and visually sanity-check consistency. Re-generate outliers.

- [ ] **Step 4: Implement badge path helper/fallback**

In `lib/achievements/ui.ts`, add `achievementBadgeSrc(achievementId: string): string`. UI should use `onError` fallback to existing emoji/icon rendering.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/unit/achievements-ui.test.ts`  
Expected: PASS.

- [ ] **Step 6: Commit**

Checkpoint commit only if user explicitly requests it.

## Task 4: Redesign achievements UI and show rewards per tier

**Files:**
- Modify: `components/achievements/AchievementsScreen.tsx`
- Modify: `components/achievements/AchievementUnlockToast.tsx`
- Modify: `components/achievements/AchievementPrivacyControl.tsx`
- Modify: `app/(game)/profile/[id]/page.tsx`
- Modify: `app/globals.css`
- Modify: `lib/achievements/ui.ts`
- Test: `tests/unit/achievements-ui.test.ts`

- [ ] **Step 1: Write failing UI/helper tests for reward labels and filters**

Add tests for:
- reward label formatting per kind/amount.
- filter/group helpers (all/earned/in progress/locked secrets as appropriate).
- profile/showcase visibility helper still respects privacy.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/achievements-ui.test.ts`  
Expected: FAIL for new helpers/expectations.

- [ ] **Step 3: Implement AchievementsScreen redesign**

Update `components/achievements/AchievementsScreen.tsx`:
- show badge image per card.
- show clear condition and progress.
- show each tier with threshold, earned state, and reward label.
- add filters/tabs and improved summary stats.
- keep locked secret masking (no condition/progress/tier leakage).
- make "showcase only" messaging honest.

- [ ] **Step 4: Update toast and profile showcase**

Update `AchievementUnlockToast.tsx` to show badge and clear reward text. Update profile achievements block in `app/(game)/profile/[id]/page.tsx` to show badge, tier, and reward/short status clearly.

- [ ] **Step 5: Add CSS styles**

Add/adjust styles in `app/globals.css` for achievement cards, badge sizes, tier ladder, filters, responsive layout, and accessible contrast/focus. Reuse existing design tokens (`--lime`, `--kg-*`, panel/card styles) where possible.

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/unit/achievements-ui.test.ts`  
Expected: PASS.

- [ ] **Step 7: Manual UI smoke**

Run app and check `/achievements` and profile page with flag on. Verify desktop/mobile layout, locked secrets, earned/in-progress states, reward labels, badge fallback.  
Expected: no broken layout, readable Russian copy, rewards visible.

- [ ] **Step 8: Commit**

Checkpoint commit only if user explicitly requests it.

## Task 5: Implement missing tracking metrics

**Files:**
- Modify: `lib/repo/achievements.ts`
- Modify: `lib/achievements/catalog.ts` (if metric ids/rules need alignment)
- Modify: sync/hook call sites only if needed: `lib/repo/sync.ts`, `lib/repo/game-tx.ts`, `lib/repo/cards.ts`, `lib/actions/lineups.ts`, `lib/repo/admin-tools.ts`
- Test: `tests/unit/achievements-repo-helpers.test.ts`, `tests/unit/achievements-evaluate.test.ts`, new targeted tests as needed

- [ ] **Step 1: Write failing tests for each new metric rule**

Add tests for metric computation/award decisions:
- `perfect_matchdays`: matchday has >=5 answers and all correct.
- `full_teams_completed`: 11 same-team cards covering GK/DEF/MID/FWD, or all team cards+available roles when <11.
- `max_lineup_bonus_received`: all selected lineup slots awarded in one match.
- `consecutive_active_matchdays`: consecutive by matchday/game_date order in season.
- `season_participation_majority`: participated matchdays > 50% of season matchdays.
- `top3_finishes` / `season_first_place`: based on season standings/points; only when season finalized or defensible final state.
- `negative_recoveries` (survivor): has risk/negative cell event in season and season finished.
- `rating_climb`: only if defensible with available data; otherwise return 0/mark deferred in catalog copy and do not award.
- Secrets: define 3 concrete, trackable conditions; test locked/unlocked behavior.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-evaluate.test.ts`  
Expected: FAIL for missing metrics.

- [ ] **Step 3: Implement metric computation in repo**

Extend `lib/repo/achievements.ts` with helpers for missing metrics. Prefer absolute snapshot computation in sync paths for deterministic results. Use existing DB tables (`answers`, `questions`, `matchdays`, `card_instances`, `cards`, `lineup_card_results`, `cell_events`, `season_players`, `score_events` as needed). Keep queries bounded and indexed where possible.

- [ ] **Step 4: Wire sync/hook points**

Call new sync/computation from `syncResolvedMatchdayAchievementMetrics`, season-finalization/resolve paths, or specific safe hooks. Avoid double-award by relying on existing idempotent grant constraints.

- [ ] **Step 5: Handle ambiguous metrics honestly**

If `rating_climb` or any secret condition cannot be made reliable with existing data, do not fake it: set copy to "скоро"/deferred state in UI only if approved, or keep hidden from earnable active set by explicit catalog flag. Document decision in WORKING_STATE and plan deviation note.

- [ ] **Step 6: Run tests to verify they pass**

Run: `npx vitest run tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-evaluate.test.ts`  
Expected: PASS.

- [ ] **Step 7: Commit**

Checkpoint commit only if user explicitly requests it.

## Task 6: Verification, docs, and rollout notes

**Files:**
- Modify: `docs/WORKING_STATE.md`
- Modify: `docs/PROJECT_TRACKER.md` (only if project status summary needs update)
- Modify: `.superpowers/sdd/...` not required; use plan/spec docs.
- Test: achievement unit tests, typecheck, build

- [ ] **Step 1: Run targeted tests**

Run: `npx vitest run tests/unit/achievements-catalog.test.ts tests/unit/achievements-evaluate.test.ts tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-rewards.test.ts tests/unit/achievements-ui.test.ts`  
Expected: PASS.

- [ ] **Step 2: Run typecheck**

Run: `npx tsc --noEmit`  
Expected: PASS.

- [ ] **Step 3: Run broader tests as appropriate**

Run: `npm run test:run`  
Expected: PASS, or document pre-existing unrelated failures with evidence.

- [ ] **Step 4: Run build**

Run: `npm run build`  
Expected: PASS.

- [ ] **Step 5: Manual smoke checklist**

Check with achievements flag enabled in safe env:
- `/achievements` loads, badges render, filters work.
- card shows condition, progress, tier rewards.
- locked secret hides details; unlocked secret shows real details.
- profile showcase shows badges/tiers; privacy modes behave.
- unlock toast shows badge and correct reward.
- newly trackable achievements progress/award correctly in test scenario.

- [ ] **Step 6: Update docs**

Update `docs/WORKING_STATE.md` with what changed, checks run, remaining rollout steps, and any deferred ambiguous metrics. Update tracker only if status materially changed.

- [ ] **Step 7: Commit**

No commit/push without explicit user confirmation (post-plan implementation commits/checkpoints follow user instruction; repo has dirty unrelated files).

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-11-30-achievements-ui-badges-tracking.md`. Please review the plan. Does it capture what you want?

If you confirm, I can start implementation in this session (native execution) and report progress by tasks. Before any commit/push/deploy/DB mutation, I’ll ask for explicit confirmation. Also, during implementation I’ll ask you to confirm any meaningful product choice that comes up (for example, exact secret-achievement conditions or whether to add showcase selection now).