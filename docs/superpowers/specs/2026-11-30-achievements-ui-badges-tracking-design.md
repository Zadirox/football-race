# Achievements UI, Badges, Copy, and Tracking Fixes — Design

**Date:** 2026-11-30  
**Status:** Approved by user ("подтверждаю")  
**Scope:** Achievements Phase 1 polish + correctness pass (Option B)  

## Approved decisions

- **Scope B:** Improve achievements UI/copy and fix tracking for achievements that currently cannot be earned.
- **Badges A:** Generate separate badge image for each achievement (22 images total).
- **Badge quantity A:** One badge per achievement; tier (bronze/silver/gold/diamond) is shown by UI framing/color/label, not separate images.
- **Style:** Match existing game visual language — flat isometric feel, dark navy outline, lime/amber/slate accents, transparent background, no text in image. Friendly, readable, game-native.

## Goals

- Make achievements clear and pleasant to use.
- Show what each achievement requires and what each tier gives.
- Replace draft/internal copy with user-friendly Russian copy.
- Generate and integrate badge art for all achievements.
- Make currently untracked achievements earnable where data supports it; be explicit where rules/data are ambiguous.

## Non-goals

- Full showcase selection UI (unless explicitly added later; current "showcase only" mode should be explained honestly).
- New economy systems; rewards stay within existing reward kinds.
- Retroactive invention of data that does not exist.

## UI/UX

- Achievements screen: clearer hero/stats, category sections, filters (all/earned/in progress/secret unlocked as applicable), better card layout.
- Achievement card: badge, title, status, category+scope, clear condition, progress, tier ladder with reward per tier.
- Locked secret: hidden name/condition/progress, but clear "secret" styling.
- Unlock toast: include badge and clearer reward text.
- Profile showcase: use badges and clearer tier/reward presentation; keep privacy behavior.

## Copy

- Remove all `draft-*`/internal notes from user-visible text.
- Each achievement gets clear title, short condition, and explicit reward labels.
- Secret achievements get real post-unlock names/descriptions; pre-unlock remain masked.

## Tracking fixes (proposed)

Implement reliable rules for currently untracked achievements:

| Achievement | Proposed rule | Notes |
|---|---:|---|
| Идеальный день | Matchday with >=5 answered questions and all correct | Define by answers in matchday |
| Выживший | Reach season finish after landing on a risk/trap/negative cell event in same season | Requires event+finish data |
| Полная команда | Own 11 cards of same team covering GK/DEF/MID/FWD; if team has <11 cards in game, all team cards + all available roles | Based on card ownership |
| Идеальная ставка | All selected lineup slots in a match awarded bonus | Based on lineup results |
| Серия | N consecutive active matchdays in season | Based on matchday order/activity |
| Ветеран сезона | Participated in majority of season matchdays | Based on season matchdays |
| Подиум | Finish season in top 3 | Based on final season standings |
| Чемпион | Finish season in 1st place | Based on final season standings |
| Скалолаз | Climb >=10 places in season standings from first recorded appearance | Needs standings snapshots or defensible approximation; if unreliable, mark as deferred/coming soon |
| Secret 1 | Real hidden condition, revealed on unlock | Product copy needed |
| Secret 2 | Real hidden condition, revealed on unlock | Product copy needed |
| Secret 3 | Real hidden condition, revealed on unlock | Product copy needed |

Any rule that cannot be made reliable with existing data will be explicitly marked deferred in UI/copy and not falsely awarded.

## Badges

- 22 PNG assets in `public/badges/achievements/`.
- File names match achievement ids.
- Generated via image generation tool/workflow; prompts recorded for reproducibility.
- UI uses image with graceful fallback.

## Verification

- `tsc --noEmit`
- targeted achievement unit tests
- full `npm run test:run` as needed
- `npm run build`
- manual UI smoke for achievements page, profile showcase, unlock toast, privacy, secret locked/unlocked states.