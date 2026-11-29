# Achievements Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Phase 1 achievements core: catalog, progress tracking, idempotent grants, retroactive backfill where reliable, achievements screen, profile showcase, unlock notifications, and privacy setting.

**Architecture:** Add an achievements domain with a static catalog (code/config) for Phase 1 definitions and DB tables for user progress, grants, and seen notifications. Compute progress from existing game data via explicit event hooks and recompute/backfill jobs; keep awards idempotent. Expose read/mutation through repo + server actions, render in a new achievements route and profile showcase, and mount a lightweight header/badge notification similar to existing card bonus reports.

**Tech Stack:** Next.js 15 App Router, TypeScript, Supabase/Postgres (SQL migrations + RLS), Vitest, existing `db()`/repo/action/UI patterns.

**Spec:** `docs/superpowers/specs/2026-11-29-achievements-design.md`

## Global Constraints

- **No commit/push/deploy/DB mutation without explicit user approval.** Plan steps include commits for execution flow; executor must pause for approval before any git commit/push and before applying migrations or running mutating scripts against real DB.
- **Phase 1 only (Approach A):** core achievements, progress, grants, notifications, screen/profile showcase, basic rewards (badges, points, regular/valuable packs limited). No personal stadium implementation; no full cosmetics hall-of-fame UI beyond hooks/minimal placeholders.
- **Tier model:** Bronze/Silver/Gold/Diamond. Progressive lines go through all 4 tiers; one-off/secret get single tier by rarity. Profile shows highest earned tier per achievement line.
- **Reward model:** Bronze/Silver progression steps badge only; rare/hard may give small reward. Rewards must be small, limited, non-farmable, idempotent.
- **Visibility/privacy:** public by default; user can hide all achievements or show showcase only (Option C).
- **Retroactive:** count where reliable; otherwise from launch. Each achievement declares retroactive eligibility.
- **Scope:** cumulative/collection mostly lifetime; competition/season goals seasonal. Each achievement declares scope.
- **Full team achievement:** 11 cards from same team with all broad roles covered (GK/DEF/MID/FWD); if team has fewer than 11 cards, all team cards + all available roles.
- **Card position display:** specific position shown on card; broad role group kept for rules/filters/achievements (already agreed; Phase 1 should not regress this).
- **No secrets/tokens in docs/tests/logs.** Do not commit `tmp/`, `.playwright-mcp/`, `клубы/`, `сборные/`, `.env.local`.

## Review Focus

- **Double grant / duplicate upgrade:** awarding same tier twice (retry, concurrent request, retroactive + live event) must not duplicate points/packs or regress tier. Expected: idempotent no-op.
- **Retroactive unreliable data:** achievements marked no/partial must not be granted from guessed data. Expected: counted from launch or only reliable inferred tiers.
- **Privacy leak:** hidden/private user achievements must not appear in public profile/showcase or public APIs. Expected: own full view only; others see allowed showcase/public view.
- **Season boundary:** seasonal achievements/progress keyed to wrong season leak across seasons. Expected: season key isolates seasonal state; lifetime remains lifetime.
- **Reward economy abuse:** repeated event replay grants extra packs/points. Expected: grant ledger/audit prevents duplicate reward issuance.

---

## File Structure

### New files (planned)
- `supabase/migrations/0018_achievements_core.sql` — achievement catalog/state/grants/seen/privacy schema, indexes, RLS.
- `lib/achievements/catalog.ts` — Phase 1 achievement definitions, tiers, thresholds, reward metadata, retroactive/scope flags.
- `lib/achievements/types.ts` — domain types for catalog/progress/grants/views.
- `lib/achievements/evaluate.ts` — pure progress/tier evaluation helpers.
- `lib/repo/achievements.ts` — DB reads/writes: progress, grants, seen, privacy, showcase, recompute hooks.
- `lib/actions/achievements.ts` — server actions for my achievements state, mark seen, privacy/showcase updates.
- `components/achievements/AchievementsScreen.tsx` — full achievements screen UI.
- `components/achievements/AchievementsBadge.tsx` — header badge + unseen notification/open behavior.
- `components/achievements/AchievementUnlockToast.tsx` or modal component — tier-based unlock presentation.
- `app/(game)/achievements/page.tsx` — achievements route.
- `tests/unit/achievements-catalog.test.ts` — catalog invariants.
- `tests/unit/achievements-evaluate.test.ts` — pure tier/progress/upgrade rules.
- `tests/unit/achievements-repo-helpers.test.ts` — idempotency/privacy/season-scope helpers.
- `tests/unit/achievements-rewards.test.ts` — reward mapping/limits.

### Modified files (planned)
- `lib/types.ts` — achievement view/types for UI/actions.
- `lib/env.ts` — optional `ACHIEVEMENTS_ENABLED` flag (default off in prod until rollout, if used).
- `components/shell/Header.tsx` — add Achievements nav/badge.
- `app/(game)/layout.tsx` — mount achievement unlock/badge provider if needed.
- `app/(game)/profile/[id]/page.tsx` — profile showcase section.
- `lib/repo/season.ts` or relevant snapshot loaders — avoid heavy loads; prefer lightweight client fetch like existing badges.
- Integration points for progress events (exact files confirmed during implementation): predictions submit/resolve, board move/cell resolve, pack open, lineup save/bonus award, matchday close/season finalize, login/activity tracking. Use existing repo/service functions; do not duplicate business logic.

## Task 1: Achievement Domain Types and Catalog

**Files:**
- Create: `lib/achievements/types.ts`
- Create: `lib/achievements/catalog.ts`
- Create: `tests/unit/achievements-catalog.test.ts`
- Modify: `lib/types.ts`

- [ ] **Step 1: Write failing catalog invariant tests**

```ts
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS_CATALOG } from '@/lib/achievements/catalog';

describe('achievements catalog', () => {
  it('has unique ids and valid tiers', () => {
    const ids = new Set(ACHIEVEMENTS_CATALOG.map((a) => a.id));
    expect(ids.size).toBe(ACHIEVEMENTS_CATALOG.length);
    for (const a of ACHIEVEMENTS_CATALOG) {
      for (const t of a.tiers) expect(['bronze','silver','gold','diamond']).toContain(t.tier);
    }
  });

  it('progressive achievements define 4 tiers in order', () => {
    const progressive = ACHIEVEMENTS_CATALOG.filter((a) => a.kind === 'progressive');
    for (const a of progressive) {
      expect(a.tiers.map((t) => t.tier)).toEqual(['bronze','silver','gold','diamond']);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-catalog.test.ts`  
Expected: FAIL because catalog/types files do not exist.

- [ ] **Step 3: Implement minimal types and catalog**

Create `lib/achievements/types.ts` with exact exported types used by catalog/tests/UI:

```ts
export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'diamond';
export type AchievementScope = 'lifetime' | 'seasonal';
export type AchievementKind = 'progressive' | 'one_off';
export type AchievementCategory = 'predictions' | 'board' | 'cards' | 'lineups' | 'activity' | 'competition' | 'secret';
export type AchievementRewardKind = 'badge' | 'points' | 'pack' | 'valuable_pack' | 'cosmetic' | 'showcase';

export type AchievementReward = { kind: AchievementRewardKind; amount?: number; note?: string };
export type AchievementTierDef = { tier: AchievementTier; threshold: number; reward: AchievementReward };
export type AchievementDef = {
  id: string;
  category: AchievementCategory;
  kind: AchievementKind;
  scope: AchievementScope;
  secret: boolean;
  title: string;
  description: string;
  tiers: AchievementTierDef[];
  retroactive: 'yes' | 'no' | 'partial';
  metric: string;
};
```

Create `lib/achievements/catalog.ts` exporting `ACHIEVEMENTS_CATALOG: AchievementDef[]` with the Phase 1 draft set from spec (thresholds marked as draft constants in one place). Keep rewards within Global Constraints.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- tests/unit/achievements-catalog.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add lib/achievements/types.ts lib/achievements/catalog.ts tests/unit/achievements-catalog.test.ts lib/types.ts
git commit -m "feat(achievements): add phase 1 catalog and types"
```

## Task 2: Pure Evaluation and Upgrade Rules

**Files:**
- Create: `lib/achievements/evaluate.ts`
- Create: `tests/unit/achievements-evaluate.test.ts`

- [ ] **Step 1: Write failing evaluation tests**

```ts
import { describe, expect, it } from 'vitest';
import { highestTierForProgress, shouldReplaceTier } from '@/lib/achievements/evaluate';

describe('achievement evaluation', () => {
  it('returns highest reached tier for progressive progress', () => {
    expect(highestTierForProgress([1,50,150,300], 75)).toBe('silver');
  });

  it('replaces lower tier with higher tier only', () => {
    expect(shouldReplaceTier('bronze', 'silver')).toBe(true);
    expect(shouldReplaceTier('gold', 'silver')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-evaluate.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement minimal pure helpers**

Export from `lib/achievements/evaluate.ts`:

```ts
export function highestTierForProgress(thresholds: number[], progress: number): AchievementTier | null;
export function shouldReplaceTier(current: AchievementTier | null, next: AchievementTier): boolean;
export function tierRank(tier: AchievementTier): number;
```

Implement with deterministic ordering bronze<silver<gold<diamond. No DB.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:run -- tests/unit/achievements-evaluate.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add lib/achievements/evaluate.ts tests/unit/achievements-evaluate.test.ts
git commit -m "feat(achievements): add pure tier evaluation helpers"
```

## Task 3: Database Schema, RLS, and Indexes

**Files:**
- Create: `supabase/migrations/0018_achievements_core.sql`
- Test: `tests/unit/achievements-repo-helpers.test.ts` (helper-level shape/guards; DB integration optional if env available)

- [ ] **Step 1: Write failing helper tests for idempotent grant keys**

```ts
import { describe, expect, it } from 'vitest';
import { achievementGrantKey } from '@/lib/achievements/evaluate';

describe('achievement grant key', () => {
  it('is stable for same user, achievement, tier, season scope', () => {
    expect(achievementGrantKey({ profileId:'p', achievementId:'a', tier:'gold', seasonId:'s' })).toBe('p:a:gold:s');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-repo-helpers.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Add grant key helper and migration**

Add `achievementGrantKey(...)` to `lib/achievements/evaluate.ts` (or a small helper module, but keep one responsibility clear). Create migration `0018_achievements_core.sql` with tables:

- `achievement_user_state` — per profile+achievement(+season nullable for lifetime) progress, highest_tier, unlocked_at, updated_at.
- `achievement_grants` — append-only grant ledger with unique idempotency key `(profile_id, achievement_id, tier, coalesce(season_id,'00000000-0000-0000-0000-000000000000'))`; reward fields; granted_at.
- `achievement_unlock_seen` — profile sees unlocks.
- `achievement_privacy` — profile visibility mode (`public`, `hidden`, `showcase_only`) and optional showcase selection.

Include indexes for profile lookups, unseen unlocks, season+profile. Enable RLS: user reads own state/grants/seen/privacy; public can read only allowed showcase/public projection via view or repo-controlled query (prefer repo-controlled server reads; do not expose private rows directly). Admin read/write as needed for support.

- [ ] **Step 4: Run tests**

Run: `npm run test:run -- tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-evaluate.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add supabase/migrations/0018_achievements_core.sql lib/achievements/evaluate.ts tests/unit/achievements-repo-helpers.test.ts
git commit -m "feat(achievements): add core schema and grant idempotency helpers"
```

## Task 4: Repo Read/Write and Idempotent Awarding

**Files:**
- Create: `lib/repo/achievements.ts`
- Create: `tests/unit/achievements-rewards.test.ts`
- Modify: `lib/types.ts`

- [ ] **Step 1: Write failing reward/idempotency helper tests**

```ts
import { describe, expect, it } from 'vitest';
import { rewardForTier } from '@/lib/achievements/evaluate';

describe('achievement rewards', () => {
  it('gives badge-only for bronze/silver progression', () => {
    expect(rewardForTier({ kind:'progressive', tier:'bronze' }).kind).toBe('badge');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-rewards.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement repo API**

In `lib/repo/achievements.ts`, implement:

```ts
export async function getAchievementsStateForProfile(profileId: string, seasonId: string, viewerId?: string | null): Promise<AchievementsStateView>;
export async function markAchievementUnlocksSeen(profileId: string, ids?: string[]): Promise<void>;
export async function setAchievementPrivacy(profileId: string, mode: 'public'|'hidden'|'showcase_only'): Promise<void>;
export async function recordAchievementProgress(input: { profileId: string; seasonId: string | null; metric: string; value: number; absolute?: boolean }): Promise<AchievementGrantView[]>;
```

`recordAchievementProgress` must: load relevant catalog defs, compute highest tier, insert grant ledger with unique key/on conflict do nothing, update user state highest tier only if higher, return newly granted tiers. Reward issuance hooks (points/pack) must be called only when grant insert actually happened.

- [ ] **Step 4: Run tests**

Run: `npm run test:run -- tests/unit/achievements-rewards.test.ts tests/unit/achievements-evaluate.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add lib/repo/achievements.ts lib/types.ts tests/unit/achievements-rewards.test.ts
git commit -m "feat(achievements): add repo state and idempotent awards"
```

## Task 5: Server Actions and Privacy

**Files:**
- Create: `lib/actions/achievements.ts`
- Modify: `lib/env.ts` (optional flag)

- [ ] **Step 1: Write failing action-level tests or type-level checks**

Add/extend unit tests for action payload shaping/guards (no DB required) in `tests/unit/achievements-repo-helpers.test.ts` or new `tests/unit/achievements-actions.test.ts`:

```ts
expect(parseAchievementPrivacyMode('public')).toBe('public');
expect(() => parseAchievementPrivacyMode('nope')).toThrow();
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-repo-helpers.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement actions**

In `lib/actions/achievements.ts`:
- `getMyAchievementsStateAction(): Promise<AchievementsStateView>`
- `markMyAchievementUnlocksSeenAction(ids?: string[])`
- `setMyAchievementPrivacyAction(mode)`
- `getProfileAchievementsShowcaseAction(profileId)` for public/profile view respecting privacy.

Use `getViewer`, `hasDatabase`, active season lookup pattern. Revalidate relevant paths on mutation.

- [ ] **Step 4: Run tests**

Run: `npm run test:run -- tests/unit/achievements-repo-helpers.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add lib/actions/achievements.ts lib/env.ts tests/unit/achievements-repo-helpers.test.ts
git commit -m "feat(achievements): add server actions and privacy controls"
```

## Task 6: Achievements Screen and Header Badge

**Files:**
- Create: `app/(game)/achievements/page.tsx`
- Create: `components/achievements/AchievementsScreen.tsx`
- Create: `components/achievements/AchievementsBadge.tsx`
- Create: `components/achievements/AchievementUnlockToast.tsx`
- Modify: `components/shell/Header.tsx`
- Modify: `app/(game)/layout.tsx`

- [ ] **Step 1: Write failing UI smoke/unit tests for view-model helpers**

Add tests for filtering/grouping helpers in `tests/unit/achievements-evaluate.test.ts` or `tests/unit/achievements-ui.test.ts`:

```ts
expect(groupAchievementsByCategory(items)[0].category).toBeTruthy();
expect(visibleAchievementsForPrivacy(items, 'hidden')).toEqual([]);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-ui.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement screen, badge, notification**

- Achievements page: server fetches initial state for viewer; renders `AchievementsScreen`.
- `AchievementsScreen`: categories, progress bars, earned/unearned, lifetime/seasonal labels, secret locked state before unlock.
- `AchievementsBadge`: lightweight polling/focus refresh like existing card bonus badge; unseen count; opens history/screen or modal.
- Unlock presentation: small notification for bronze/silver, bigger celebration for gold/diamond/rare. Reuse existing modal/toast style patterns.
- Add nav entry in Header and mount badge in layout/header as appropriate.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm run test:run -- tests/unit/achievements-ui.test.ts`  
Run: `npx tsc --noEmit`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add app/(game)/achievements/page.tsx components/achievements components/shell/Header.tsx app/(game)/layout.tsx
git commit -m "feat(achievements): add screen, badge, and unlock notifications"
```

## Task 7: Profile Showcase and Privacy Behavior

**Files:**
- Modify: `app/(game)/profile/[id]/page.tsx`
- Modify: `lib/actions/achievements.ts`
- Modify: `lib/repo/achievements.ts`
- Test: `tests/unit/achievements-repo-helpers.test.ts`

- [ ] **Step 1: Write failing privacy/showcase tests**

```ts
expect(canViewerSeeAchievements({ ownerId:'u1', viewerId:'u2', mode:'hidden' })).toBe(false);
expect(canViewerSeeAchievements({ ownerId:'u1', viewerId:'u2', mode:'showcase_only' })).toBe(true);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-repo-helpers.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement profile showcase**

- Add achievements showcase section on profile page: highest tier per achievement line, selected showcase/public view.
- Owner sees privacy control; others see only allowed view.
- Keep query lightweight; do not load heavy unrelated data.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm run test:run -- tests/unit/achievements-repo-helpers.test.ts`  
Run: `npx tsc --noEmit`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add app/(game)/profile/[id]/page.tsx lib/actions/achievements.ts lib/repo/achievements.ts tests/unit/achievements-repo-helpers.test.ts
git commit -m "feat(achievements): add profile showcase and privacy"
```

## Task 8: Progress Event Integration and Retroactive Backfill

**Files:**
- Modify: integration points in `lib/repo/*`, `lib/actions/*`, or `lib/game/*` (exact files confirmed by search during execution)
- Create: `scripts/backfill-achievements.ts` (or equivalent admin/repo job; no auto-run)
- Test: `tests/unit/achievements-evaluate.test.ts`

- [ ] **Step 1: Write failing tests for metric mapping**

```ts
expect(metricForEvent('prediction_submitted')).toBe('predictions_made');
expect(metricForEvent('pack_opened')).toBe('packs_opened');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:run -- tests/unit/achievements-evaluate.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement minimal event hooks**

Add narrow hook calls after successful existing actions:
- prediction submit/resolve -> predictions/correct/exact metrics.
- board move/cell resolve -> moves/risk/finish metrics.
- pack open -> packs/cards/rarity metrics.
- lineup save/bonus -> lineup/bonus metrics.
- active day/season results -> activity/competition metrics.

Each hook must be best-effort for side-effecting UI? No: grant ledger must be consistent; do not silently swallow DB errors that lose award state. For non-critical notification fanout, failures may be logged but grant state must remain correct.

Add `scripts/backfill-achievements.ts` with dry-run mode and explicit confirmation/flag for real writes. It only awards achievements marked retroactive yes/partial where data is reliable.

- [ ] **Step 4: Run tests**

Run: `npm run test:run -- tests/unit/achievements-evaluate.test.ts tests/unit/achievements-repo-helpers.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit (requires explicit user approval before execution)**

```bash
git add lib/achievements scripts/backfill-achievements.ts lib/repo lib/actions lib/game
git commit -m "feat(achievements): wire progress hooks and retroactive backfill"
```

## Task 9: Verification, Docs, and Rollout Notes

**Files:**
- Modify: `docs/WORKING_STATE.md` (after implementation work, if doing execution)
- Modify: `docs/PROJECT_TRACKER.md` if feature status needs tracking
- Modify: `docs/superpowers/specs/2026-11-29-achievements-design.md` only if decisions change during execution

- [ ] **Step 1: Run focused tests**

Run: `npm run test:run -- tests/unit/achievements-catalog.test.ts tests/unit/achievements-evaluate.test.ts tests/unit/achievements-repo-helpers.test.ts tests/unit/achievements-rewards.test.ts`  
Expected: PASS.

- [ ] **Step 2: Run typecheck**

Run: `npx tsc --noEmit`  
Expected: PASS.

- [ ] **Step 3: Run broader tests if scope touched shared areas**

Run: `npm run test:run`  
Expected: PASS or document pre-existing failures with evidence.

- [ ] **Step 4: Manual smoke (dev env, no prod mutation without approval)**

Verify:
- achievements screen loads
- profile showcase respects privacy
- unlock notification appears once
- tier upgrade replaces lower tier in display
- seasonal/lifetime labels correct

- [ ] **Step 5: Commit docs/verification notes (requires explicit user approval before execution)**

```bash
git add docs/WORKING_STATE.md docs/PROJECT_TRACKER.md
git commit -m "docs: record achievements phase 1 progress"
```

## Execution Handoff

After saving and self-reviewing the plan, link it for user review. Do not start implementation until user reviews/approves the plan and chooses execution method. If user later gives explicit execution method, preserve it.
