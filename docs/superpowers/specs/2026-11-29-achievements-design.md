# Achievements System — Design

**Date:** 2026-11-29  
**Status:** Draft for approval  
**Scope:** Product/design shape for achievements feature. Delivery is phased (Approach A selected). This document defines v1 core and later hooks.

## Intent / Why

Achievements should give players:
- a long-term goal and reason to return;
- visible status and recognition;
- rewards for different play styles (predictions, board play, cards, lineups, activity, competition).

The user also wants the system to be “designed to ideal” before implementation, with room for future global rewards.

## Agreed Decisions (user-confirmed)

- **Delivery approach:** `A` — phased. First core achievements, then cosmetics/showcase, then personal stadium/club base.
- **Goals:** all three matter — long-term motivation, status, different play styles.
- **Reward model:** `C` (mixed) — normal progression steps give badges only; rare/hard achievements give small in-game reward.
- **Categories:** 7 categories (predictions/matches, board/events, cards/packs, lineups/bonuses, activity/season, competition/rating, secret).
- **Badge tiers:** Bronze, Silver, Gold, Diamond (`B`).
- **Tier structure:** `A` — progressive achievements go through all 4 tiers; one-off/secret achievements get one tier by rarity. When upgraded, profile shows only the highest earned tier for that achievement line.
- **Full team collection (achievement definition):** `B` — 11 cards from the same team, with all broad roles covered (GK, DEF, MID, FWD). If a team has fewer than 11 cards in game, full team = all cards of that team with all available roles covered.
- **Card position display:** `A` — show specific position on card, keep broad role group for rules/filters/achievements.
- **Reward direction:** Packs/valuable packs/points are valid base rewards. New ideas liked: profile frame/cosmetic style; season hall of fame/showcase (A+B direction) and a larger future reward: **Personal Stadium/Club Base** (`A`, liked strongly). Personal stadium is a later phase, but system should be designed to plug into it.
- **Where shown:** `C` — separate Achievements screen + profile showcase; unlock notifications.
- **Unlock presentation:** `C` — small notification for common/bronze/silver; bigger celebration for gold/diamond/very rare.
- **Visibility:** `C` — public by default, user can hide achievements or show showcase only.
- **Retroactive:** `C` — count retroactively where data is reliable; otherwise count from launch. Each achievement must declare retroactive eligibility.
- **Scope of time:** `C` — cumulative/collection mostly lifetime; rating/season goals seasonal. Each achievement must declare lifetime or seasonal.

## Goals / Non-goals / Anti-goals

### Goals
- Clear, motivating achievement progression.
- Prestige for rare achievements without breaking game economy.
- Support multiple play styles.
- Fit existing football-race systems (predictions, board, cards/packs, lineups, ratings, seasons).

### Non-goals (v1)
- Personal Stadium/Club Base full implementation (future phase).
- Complex social features (trading, guilds) as part of achievements.
- Achievement tokens/perks that directly affect gameplay balance (rejected/high risk for now).
- Full art-final cosmetics catalog; v1 can ship with minimal/placeholder badge visuals if needed by implementation plan.

### Anti-goals
- Achievements becoming the main source of packs/points.
- Confusing duplicate badges (upgraded tier replaces previous in profile).
- Hidden/unfair rules; except secret achievements, conditions should be understandable.
- Retroactive grants based on unreliable/missing data.

## Reward System (Design)

### Reward Types

| Type | Status | Use | Balance note |
|---|---:|---|---|
| Badge tier (Bronze/Silver/Gold/Diamond) | existing/new UI | All achievements | No economy impact |
| Points | existing | Gold or selected rare achievements | Small, capped |
| Regular pack | existing | Diamond/rare achievements | Limited, non-farmable |
| Valuable/special pack | existing concept | Very rare/seasonal achievements | Very limited |
| Profile frame/cosmetic style | new (later phase) | Prestigious achievements | No balance impact |
| Hall of Fame / season showcase marker | new (later phase) | Top legendary/season achievements | No balance impact |
| Personal Stadium/Club Base unlocks | new (future phase) | Very rare achievements | Cosmetic/progression, no balance impact |

### Reward Rules
- Bronze/Silver progression steps: badge only.
- Gold: badge + small reward (points or cosmetic, depending on achievement type).
- Diamond: badge + meaningful but limited reward (pack/valuable pack/cosmetic prestige).
- Rare one-off/secret: one tier by rarity, reward by rarity; one-time grant only.
- No repeat-farm rewards for the same achievement instance.
- Seasonal achievements can be re-earned in a new season only if explicitly marked seasonal-repeatable; default is seasonal-once per season.

### Proposed Reward Mapping (initial)

- Predictions/activity progress: mostly badges; Gold may give small points.
- Collection/pack rare milestones: Gold small points or regular pack; Diamond valuable pack/cosmetic.
- Competition/season top achievements: Diamond + prestige cosmetic/showcase marker.
- Secret achievements: tiered by rarity; rewards never exceed Diamond-tier limits.

*Exact reward amounts are implementation-plan decisions, but must follow “small and limited”.*

## Achievement Structure

### Achievement Line
A single achievement concept with tiered progress (e.g. Predictor 1/50/150/300). Profile shows highest tier earned.

### One-off Achievement
Single condition, single tier (e.g. Season Champion = Diamond).

### Secret Achievement
Hidden condition/name until unlocked. After unlock, visible in profile/achievements with its tier.

### Metadata (per achievement)
- id, category, title, description, secret flag
- scope: lifetime | seasonal
- kind: progressive | one-off
- tiers/thresholds
- tier rewards
- retroactive eligible: yes/no/partial
- visibility rules (normal/secret)
- source events/metrics used

## Categories and Initial Draft

Thresholds below are draft proposals and should be tuned during implementation planning.

### 1) Predictions & Matches
- **Predictor** (progressive, lifetime): make 1 / 50 / 150 / 300 predictions.
- **Matchday Participant** (progressive, lifetime): participate in 1 / 5 / 15 / 30 game days.
- **Sniper** (progressive, lifetime): 5 / 20 / 50 / 100 correct answers.
- **Exact Score** (progressive, lifetime): 1 / 3 / 10 / 25 exact score hits.
- **Perfect Day** (one-off, seasonal or lifetime TBD, high tier): complete a game day with no mistakes, minimum question count required.

### 2) Board & Events
- **Traveler** (progressive, lifetime): 1 / 50 / 150 / 300 moves (or cells traveled — define one metric in plan).
- **Risk Taker** (progressive, lifetime): land on risk/trap cells 3 / 10 / 25 / 50 times.
- **Survivor** (one-off, high tier): recover from a negative situation to strong outcome (define concrete rule in plan).
- **Finisher** (one-off, seasonal, Diamond): reach season finish.

### 3) Cards & Packs
- **Pack Opener** (progressive, lifetime): open 1 / 10 / 30 / 75 packs.
- **Collector** (progressive, lifetime): collect 10 / 30 / 75 / 150 cards.
- **Rare Find** (progressive, lifetime): obtain 1 / 5 / 15 / 30 epic/legendary cards.
- **Full Team** (one-off/progressive by teams, TBD): complete a team set. B rule: 11 cards from team and all broad roles covered; if team has fewer than 11 cards, all team cards + all available roles.

### 4) Lineups & Bonuses
- **Coach** (progressive, lifetime): submit/save lineup 1 / 10 / 30 / 75 times.
- **Tactician** (progressive, lifetime): receive lineup bonus 1 / 5 / 15 / 30 times.
- **Perfect Bet** (one-off, high tier): receive max lineup bonus.

### 5) Activity & Season
- **Present** (progressive, lifetime/seasonal TBD): active in 2 / 7 / 14 / 30 different game days.
- **Streak** (progressive, seasonal or lifetime TBD): active 2 / 5 / 10 / 20 game days in a row (streak rule to define).
- **Season Veteran** (one-off, seasonal, Diamond): participate in most game days of season (threshold to define).

### 6) Competition & Rating
- **Podium** (progressive, seasonal): finish top 3 in day/season 1 / 3 / 10 / 20 times (period to define).
- **Champion** (one-off, seasonal, Diamond): finish season #1.
- **Climber** (one-off, seasonal, high tier): gain significant rank positions over period (threshold to define).

### 7) Secret
- Small set of hidden achievements for rare/unexpected situations. Conditions visible only after unlock. No farmable rewards.

## UX / Surfaces

### Achievements Screen
- Full list, categories, filters (category, earned/unearned, tier, lifetime/seasonal).
- Progress bars for progressive achievements.
- Secret achievements shown as locked/hidden until earned.

### Profile Showcase
- Player-selected showcase/highlights (and/or top badges).
- Highest tier per achievement line only.
- Public by default; user can hide all or show showcase only.

### Unlock Notifications
- Bronze/Silver/common: small non-blocking notification.
- Gold/Diamond/very rare: larger celebration.
- Notification should link to achievement detail.

### Hall of Fame / Public Prestige (Phase 2)
- Season showcase for rare/legendary holders.
- Public marker/frame near nickname in selected surfaces (rating/profile/lists) — careful not to overload UI.

### Personal Stadium / Club Base (Phase 3, future)
- Rare achievements unlock stadium/base upgrades.
- Visitable by other players (privacy rules to define later).
- Designed as cosmetic/progression reward, no gameplay advantage.

## Tracking and Fairness

- Event-driven or recomputed progress from reliable existing data.
- Idempotent award: same achievement/tier cannot be granted twice.
- Upgrade replaces lower tier in profile display; history/audit may retain grant events internally.
- Retroactive eligibility per achievement:
  - **Yes:** reliable historical data exists.
  - **Partial:** can infer some tiers/conditions.
  - **No:** data not reliable; count from launch.
- Anti-abuse: ignore invalid/test/admin-granted artifacts where appropriate; do not reward actions rolled back by admin unless explicitly intended.

## Data / Architecture Notes (for planning)

*Implementation details belong in plan; key constraints here:*

- Need persistent achievement definitions (static config or DB-backed catalog).
- Need per-user achievement progress/state and grant/audit records.
- Need notification/seen state for unlock celebrations.
- Need efficient queries for profile showcase and achievements screen.
- Seasonal achievements must be keyed by season.
- Full-team achievement depends on card team + broad role coverage; uses card template data, not lineup slots.

## Phasing

### Phase 1 — Core Achievements (MVP)
- Achievement catalog/config for initial set.
- Progress tracking, retroactive where reliable.
- Grant logic, idempotency, tier upgrades.
- Achievements screen + profile showcase.
- Unlock notifications (small + big).
- Basic rewards: badges, points, regular/valuable packs (limited).
- Privacy setting.

### Phase 2 — Prestige & Cosmetics
- Frames/cosmetic styles.
- Season Hall of Fame/showcase.
- Public prestige markers in selected UI surfaces.
- Reward chest/choice reward (optional, if still wanted).

### Phase 3 — Personal Stadium / Club Base
- New visitable personal space.
- Achievement-driven upgrades/cosmetics.
- Privacy/visit rules.

## Open Questions for Implementation Plan

- Exact numeric thresholds for every achievement.
- Exact reward amounts/pack types per tier and achievement.
- “Traveler” metric: moves vs cells traveled.
- “Streak/Present/Season Veteran/Perfect Day/Survivor/Climber/Podium” precise rules.
- Which achievements are retroactive-eligible based on actual stored data.
- Personal stadium privacy and visit model (Phase 3).
- Whether seasonal achievements repeat each season and how they appear in lifetime profile.

## Approval

This design is a draft for user approval. No implementation starts until the user approves this design doc. After approval, next step is `writing-plans` for Phase 1 scope.
