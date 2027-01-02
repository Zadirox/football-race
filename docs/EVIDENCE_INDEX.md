## Диагностика обновлений матчей

GitHub Actions run `53327456496`, sync job `165150006391`, live-impact job `165150006749`. Локальная проверка загрузки CLI без БД и API подтвердила причину ошибки импорта.

## QUICK PICK 0.3.1

`scripts/squad-expansion/browser-e2e.mjs` проверен на изолированной БД с реальным GoTrue. Скриншоты в `.tmp/squad-ux031-evidence`, метрики окна и CTA в `layout-metrics.json`. Для мобильных есть дополнительный снимок запаса и подтверждения после прокрутки штатной панели. Текущий статус и ограничения в [WORKING_STATE](WORKING_STATE.md#текущая-итерация--quick-pick-031).

## Составы 5+2

Поле и автоподбор: `tests/squad52-auto-fill.test.ts` (3/3), Chrome с локальными GoTrue и PostgreSQL проверил переходы между старым форматом и зачётным 5+2, прямой вход в протокол, F5 и отсутствие автосохранения. Разметка проверена на 1440, 390 и 320 px. Скриншоты находятся рядом с рабочей копией в `.tmp/squad52-winter-evidence`.

[Отчёт, доказательства и план выпуска](squad-expansion/REPORT.md). [Покрытие исторической выборки](squad-expansion/HISTORICAL_COVERAGE.json).

# EVIDENCE_INDEX — Stage 02 Owner Acceptance Fixes

Date: 2026-12-15

## Control point
- Branch/worktree: `codex/winter-final` / `C:/Users/shahm/.codex/worktrees/winter-final/football`
- Baseline HEAD: `b257e598d7b723756dde787b71c79994e25926e1`
- Integrated immersive staged tree (verified before commit): `2f4179255f9f3b39fc2005c4d116272430fb8aaf`
- Control commit: `ac02e8f` (`feat(stage02): integrate immersive experience delivery (control point)`)

## Automated checks (after fixes)
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02` — PASS, 101 files / 621 tests / 0 skipped.

## FR-OWNER-001 evidence
- Code audit: `components/map/GameHud.tsx` (own chapter default, local chapter switch only, no URL param), `components/map/MapChapterNavigation.tsx` (UI switch only), `lib/repo/winter-board.ts` (`loadVisibleWinterBoard` server gate by `season_chapter_entries`), `lib/repo/season.ts` (snapshot includes winterBoard only when visible), `lib/game/season-route.ts` (chapter boundaries), `lib/repo/season-progression.ts` (chapter entry persistence).
- New regression test: `tests/unit/season-route-chapter-access.test.ts`.

## FR-OWNER-002 evidence
- Code fix: `components/winter-promotions/final-reward-draft.module.css` (opaque aperture, anchored scan line, clean scan end).
- Visual evidence (headless capture): `E:\topprojects\FootballRace-Handoff\final-review\evidence\draft_reveal_after_fix\01_intro.png`, `02_choice.png`, `03_picked.png`, `04_exposure_00.png`…`04_exposure_09.png`, `05_confirmed.png`, `draft_reveal_after_fix.gif`.

## FR-OWNER-003 evidence
- Code fix: `components/map/MapAtlasOverlay.tsx` (commit after animation end; overlay cover retained while destination mounts; destination art pre-warm).
- Headless before/after metrics (Playwright CDP/PerformanceObserver): before `C:\Users\shahm\AppData\Local\Temp\opencode\atlas_perf.json`; after `C:\Users\shahm\AppData\Local\Temp\opencode\atlas_perf_after.json`.
- Real GPU/browser/device smoothness: NOT claimed (headless only).

## Stands
- Restarted via `E:\topprojects\FootballRace-Handoff\final-review\START_TEST_ENV.ps1` after mirror from worktree.
- Acceptance panel: `E:\topprojects\FootballRace-Handoff\final-review\STAGE_02_ACCEPTANCE_PANEL.html`.

## Stage 03 (2026-12-16)

- Control point: base HEAD `ceae083d5cb97552ba102cd8d7d9b6b3fa34cda8`, tag `stage03-start-ceae083`.
- Code: migrations 0028-0030; `lib/repo/game-updates.ts`; `lib/repo/winter-arrival.ts`; `lib/game/winter-arrival-contract.ts`; `lib/actions/game-updates.ts`; `components/game-updates/*`; `components/map/GameHud.tsx`; `lib/repo/season.ts`.
- Automated: `npm run typecheck` PASS; `npm run build` PASS; `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02` PASS (103 files / 626 tests / 0 skipped).
- New tests: `tests/unit/stage03-update-arrival-contracts.test.ts`, `tests/integration/stage03-updates-arrival.postgres.test.ts`.
- Acceptance assets: `scripts/stage03-local-publish.mjs`, `scripts/stage03-acceptance-seed.mjs`, `E:\topprojects\FootballRace-Handoff\final-review\STAGE_03_ACCEPTANCE_PANEL.html`, `docs/winter-capital/STAGE_03_SERVER_INTEGRATION_HANDOFF.md`.
- Not evidenced: real-auth browser e2e, Playwright click-through, physical GPU/audio/reduced-motion.


## Stage 03.1 (2026-12-16)

- Baseline: `78704bb7c04f02bfd28b3ec97482eb62d3a60e45` (tree `b707415054f0c870e4b2c0840047e982ac8107e7`).
- Isolated contour: DB `footballrace_stage03_auth` @ 127.0.0.1:55459 (migrations 0001-0031 applied), GoTrue 32391, PostgREST 32393, gateway 32390, normal Next 32396, QA Next 32394. Config: `E:\topprojects\FootballRace-Handoff\final-review\stage03-auth-vars.json`.
- Accounts/seeds: `scripts/stage03-auth-seed.mjs` (synthetic owner + e2e accounts). Owner accounts left in prepared states (unread/read/ch2-closed/pre-a/pre-b/arrival-pending/arrival-done).
- Code fixes: `lib/repo/season.ts` (preserve personal arrival), `components/map/GameHud.tsx` (arrival retry), `lib/repo/game-updates.ts` + `lib/actions/game-updates.ts` + `components/game-updates/UpdateCenter.tsx` (auto-show claim), migration `0031_game_update_auto_show_claim.sql`.
- Automated: typecheck PASS; build PASS; `npm run test:run` with WINTER_CAPITAL_TEST_DB=...footballrace_regression_stage02 PASS (103 files / 627 tests / 0 skipped).
- Browser E2E (Playwright MCP, real UI, DB assertions): update auto-show/close/no-mark-before-close/mark-after-close/reload/relogin/clear-storage/manual-reopen/independent users/next-release publish/history/no-old-unread-autoshow/no-drafts-future-withdrawn; real dice roll UI -> chapter II entry -> ArrivalScene -> skip ack -> no repeat; promotion after arrival no deadlock/overlap/no double reward; double visual auto-show across two isolated contexts fixed.
- Screenshots: `C:\Users\shahm\AppData\Local\Temp\opencode\arrival_a_after_roll.png`, `arrival_b_view_ch2.png`, `arrival_b_own_transition.png`, `arrival_after_promo_closed.png`, `arrival_fix_check2.png`, `after_arrival_promotion.png`.
- Not evidenced: physical GPU/audio/reduced-motion on real device, subjective sound quality, real mobile touch device pass.



## Stage 03.2 owner acceptance fixes (2026-12-16)

- Checks (PASS):
  - `npm run typecheck` PASS.
  - `npm run build` PASS.
  - `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02` PASS (105 files / 635 tests / 0 skipped).
  - New regression contract tests: `tests/unit/stage03-owner-acceptance-contracts.test.ts` (5 tests) PASS.
- Playwright (normal local stand http://127.0.0.1:32396, isolated auth contour, no production):
  - FR-OWNER-006 desktop: owner-arrival-done login -> dismiss promotion "Позже" -> trigger toggle sequence `false/true -> click -> false`, open/Escape->false, open/outside click->false, open/current chapter->false. No console errors.
  - FR-OWNER-006 mobile (390x800, hasTouch): tap toggle open/close/open/current-select close. PASS.
  - FR-OWNER-005 manual journal open (owner-read): journal opened, sound button `aria-pressed=true`, disabled=false, label "Звук включён", `fg.muted=null`, no console errors. Screenshot: `C:\Users\shahm\AppData\Local\Temp\opencode\journal_sound_open.png`. Instrumental state only (not subjective audio quality).
- Promotion reward audit evidence (code/DB): `components/map/PromotionReward.tsx` only racer option; `lib/actions/promotion-rewards.ts` accepts only `reward='racer_pack'`; `lib/repo/promotion-rewards.ts` only `claimRacerPack`; migration `0023_season_promotion_claims.sql` enum includes all 6 reward IDs but no claim/issuance flows for other 5.
- Fresh manual-check account (not used by automated tests): `owner-soundcheck@example.test` / `Stage03!Local#2026` (created in isolated auth contour; no seen/auto-show claim rows at creation).
- Stands rebuilt/restarted after fixes: normal http://127.0.0.1:32396, QA http://127.0.0.1:32394.
- Not claimed PASS: subjective audio loudness/quality, physical GPU/mobile device, real-device reduced-motion.


## Stage 03.3 audio & atlas transition fixes (2026-12-16)

- Checks (PASS):
  - `npm run typecheck` PASS.
  - `npm run build` PASS.
  - `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02` PASS (106 files / 641 tests / 0 skipped).
  - New regression contract tests: `tests/unit/stage03-3-owner-audio-atlas-contracts.test.ts` (6 tests) PASS.
- Playwright (normal local stand http://127.0.0.1:32396, fixed build):
  - FR-OWNER-005 muted-button repro/fix: with fg.muted='1' before open, journal sound button was enabled (`disabled=false`, label off). Click unmuted (`fg.muted` -> '0'), play() resolved for `winter-bed.ogg` and `journal-open.ogg`, button became on.
  - FR-OWNER-005 auto-show (disposable owner-soundtest2): journal auto-opened; winter-bed play() resolved, paused=false, vol=0.0798, currentTime 7.93s->9.43s after 1.5s, readyState=4, webkitAudioDecodedByteCount 132233; journal-open play() resolved.
  - FR-OWNER-005 manual open + toggle (owner-read): winter-bed advanced 2.41s->3.62s (decoded 37073->53324); toggle off paused; toggle on played new winter-bed 1.44s->2.65s (decoded 23857->40229); close paused. No console/page errors.
  - FR-OWNER-007 I->II DOM trace: overlay remained visible at animation end while chapter committed to winter; overlay removed only after readiness (no source chapter shown after reveal). 30-switch alternating stress: badCount=0, final correct, no console/page errors. Reduced-motion mobile viewport switch smoke passed.
- Fresh manual owner account (not used by automated tests): `owner-journal-033@example.test` / `Stage03!Local#2026` (seen=0, auto-show claims=0).
- Not claimed PASS: subjective loudness/quality, physical device/browser autoplay quirks outside Playwright runtime, physical GPU/mobile device, real-device reduced-motion.


## Stage 03.4 atlas/audio/copy pass (2026-12-16)

- Code fixes:
  - `components/map/atlas-paper.ts`: `drawAtlasTurn` now draws destination as base layer, then source only on turning page.
  - `components/map/MapAtlasOverlay.tsx`: prints destination card, waits boundedly for destination decode before turn, passes destination+source to draw, keeps opaque destination cover until readiness.
  - `components/map/atlas-motion.ts`: `ATLAS_TURN_MS` 1240 -> 1600.
  - `lib/winter-capital/immersion-audio.ts`: `winter-bed` 0.76 -> 0.608 (-20%); journal Foley coefficients -10%; atlas/other scenes unchanged.
  - `components/game-updates/UpdatePresentation.tsx`: removed "Выставочная иллюстрация" caption (neutral "Иллюстрация").
  - `lib/game/update-releases.ts`: removed banned technical caption phrases (`Утверждённое оформление...`, `Закрытая модель из игры`).
- Checks:
  - `npm run typecheck` PASS.
  - `npm run build` PASS.
  - `npx vitest run tests/unit/map-atlas-motion.test.ts tests/unit/stage03-3-owner-audio-atlas-contracts.test.ts tests/unit/stage03-4-owner-audio-atlas-contracts.test.ts` PASS (3 files / 14 tests).
  - `npx vitest run tests/unit/immersion-audio.test.ts` PASS (1 file / 4 tests) after updating expected page-turn-1 gain for 10% Foley reduction.
  - Full `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:5432/footballrace_regression_stage02` (PGPASSWORD=postgres) could NOT be completed against the intended 55459 regression DB because 55459 cluster was not running; run against 5432 failed DB auth for 12 integration PG files (14 tests). 95 files / 630 tests passed in that run; only real unit failure was immersion-audio expectation updated in this pass.
- Atlas frame evidence (programmatic, Playwright + system Chrome, isolated harness using actual atlas code, no DB/app auth needed):
  - Frames: `C:\Users\shahm\AppData\Local\Temp\opencode\atlas_frames\forward_0p1.png` ... `forward_1p0.png`, `back_0p1.png` ... `back_1p0.png` (10/25/50/75/90/100%).
  - Videos/GIFs: `C:\Users\shahm\AppData\Local\Temp\opencode\atlas_frames\atlas_forward.gif`, `atlas_back.gif`.
  - Pixel analysis (opened region vs destination/source refs): forward 50/75/90/100 MSE_vs_dest=0.0, MSE_vs_source~2852 (closer dest). Back 50/75/90/100 MSE_vs_dest=0.0, MSE_vs_source~3426. Forward 25% right side opened=dest, left side still covered=source.
- Completion pass (same day):
  - Restored isolated stage03 contour (PG 55459 cluster started; GoTrue/PostgREST/Gateway/Next normal+QA started on 32391/32393/32390/32396/32394). GoTrue required local migration-repair on isolated stage03 auth DB (dropped already-existing constraints that blocked embedded migrations; set `search_path=auth,public` for postgres on `footballrace_stage03_auth`) to recover from migration-state mismatch. No other DBs modified.
  - Full PG regression PASS: `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02` => **107 files / 645 tests / 0 skipped**.
  - Journal live QA (Playwright, normal stand, disposable e2e-034-auto5): auto-opened journal, sound on (winter-bed play resolved, currentTime advanced 10.41->11.92, decoded bytes grew), toggle off/on worked (on again advanced 1.48->2.49, decoded grew), close paused, reopened from history, reload no auto-show (`fgMuted=null`). New letter text present. 8 sections present with new titles. Exhibits show "Пак повышения/Чемодан" and neutral "Иллюстрация". Page/console errors: none captured.
  - Cover fix verified after rebuild: `h1=Зимняя столица`, intro matches provided copy, label `Большое новогоднее обновление FootballRace` (`C:\Users\shahm\AppData\Local\Temp\opencode\stage034_qa\05_cover_fixed.png`).
  - Atlas live runtime QA (Playwright, normal stand, e2e-034-auto6): I->II and II->I end screenshots (`atlas_live_forward_end.png`, `atlas_live_back_end.png`), 30-switch run completed (no exception) after rebuild; mobile reduced-motion 390x800 I->II/II->I state change confirmed (`atlas_mobile.json` from null->true). No Playwright video (ffmpeg binary not installed in Playwright runtime); harness GIF/frame evidence from isolated harness retained.
  - Fresh owner manual account created (not used by automated tests): `owner-journal-034@example.test` / `Stage03!Local#2026` (seen=0, claims=0).
- Remaining limitations: no Playwright ffmpeg video of live app (only harness GIFs + live screenshots); atlas 30-switch "badCount" not persisted due script import bug but run completed without error and end states/mobile checks passed; GoTrue migration state on local stage03 auth DB was repaired manually (local isolated contour only).

## Stage 03.5 header responsiveness and chapter-switcher stability (2026-12-16)

- Baseline: `c3d1aecb084b0dcc0577383d01bcf3a4d7650603` (tree `9960031caae36c7684d8f01239297d1e188c7c5c`), 107 files / 645 tests / 0 skipped.
- Code:
  - `components/map/MapChapterNavigation.tsx` — resilient portal host sync (MutationObserver + rAF retry + timed fallback; no disconnect-on-first-find).
  - `app/globals.css` — explicit topbar grid areas; responsive maps-present layout (>=1900 single row, 901-1899 three rows, <=900 four rows) + <=420px compact actions/brand.
  - `tests/unit/stage03-5-header-chapter-contracts.test.ts` — regression contract for portal resilience and responsive map-switch layout.
- Checks:
  - `npm run typecheck` PASS.
  - `npm run build` PASS.
  - `npm run test:run` with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02` PASS (107 files / 645 tests / 0 skipped).
  - `npx vitest run tests/unit/stage03-5-header-chapter-contracts.test.ts` PASS (3 tests).
- Playwright runtime evidence (normal stand http://127.0.0.1:32396, headless Chrome, isolated local auth/DB; disposable e2e accounts only):
  - FR-008 reloads (e2e-arrival-a, chapter-2 context, 1400x900): 20 sequential F5 + 5 hard reloads (cache disabled) => triggerPresent/Visible true, winter=true after every reload. Switch sequences I->II->F5 and II->I->F5 => triggerPresent/Visible true, winter=true. Same-context new tab + fresh re-login => trigger present/visible. Toggle open/close/repeat/Escape/outside-click all behaved correctly.
  - FR-009 responsive matrix (e2e-034-auto6, chapter II globally opened): sizes 2560x1440,1920x1080,1895x941,1680x1050,1600x900,1536x864,1440x900,1366x768,1280x720,1024x768,390x844,360x800 — triggerVisible true, no overlaps, no tab overflow, `scrollW==clientW` for all. 360x800 follow-up after small-phone CSS tweak: no overlaps (`C:\Users\shahm\AppData\Local\Temp\opencode\stage035_final\f5_toggle.json` m360).
  - Zoom simulation (DPR/viewport): 100/110/125/150% no overlaps/no overflow; "Достижения" label visible at 100/110%, icon-only compact at 125/150% with icon visible.
  - Element accessibility (1440x900/390x844/2560x1440): trigger and all action buttons visible/in-view; `elementFromPoint` hit trigger itself. "Достижения" tab present (label visible on desktop/wide, icon visible on compact/mobile).
- Artifacts: `C:\Users\shahm\AppData\Local\Temp\opencode\stage035_final\post_table.json`, `f5_toggle.json`, `extra.json`, screenshots `post_*.png`, `zoom_*.png`, `detail_*.png`.
- Not reproduced/claimed: original owner-observed switcher disappearance (not reproduced in automated runs); physical device/GPU/browser-specific confirmation.


## Stage 04.2.1 / 04.2.2 (2026-12-16, local control)

- Branch/worktree: `codex/winter-final` / `C:/Users/shahm/.codex/worktrees/winter-final/football`
- Baseline for 04.2.2: `40d0c14cd9e479b8e583b8650c71b0bc408304b0` (tree `84cfdcd9401df839aff6ce0023cbc4ea60b2fc9f`).
- Specs: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_STAGE_04_2_1_OPENCODE.md` (copied to `docs/winter-capital/FOOTBALLRACE_STAGE_04_2_1_OPENCODE.md`), user 04.2.2 correction message (this session).
- Code evidence:
  - `lib/repo/triumph-chests.ts`: racer_pack source-agnostic (kept); individuality voluntary 24/24 blocked (no compensation); packs granted but not auto-opened; scout draft requires collection, pool saved once, re-entry no reroll/change; embedded promotion pack right preserved on exhausted collections (CONFLICT, pending_choice kept); mojibake error strings replaced in touched paths.
  - `lib/game/triumph-chests.ts`: placeholder rarity catalog guarded as test-only in `assertTriumphChestConfig()`.
  - `tests/integration/triumph-chests-issuance.postgres.test.ts`: updated for 04.2.2 (no auto-open, individuality blocked, 23/24 race, scout collection choice/no reroll, embedded-pack exhaustion preserves pending_choice, old promotion reward unavailable while pending embedded, achievement_threshold queue F before racer_pack, pack-open-after-grant / ownership change / multi-grant open concurrency).
- Automated checks (PASS, 2026-12-16):
  - `npm run typecheck` PASS.
  - `npm run build` PASS.
  - `npx vitest run tests/unit/triumph-chests-config.test.ts tests/unit/triumph-chest-queue.test.ts tests/unit/triumph-chests-random.test.ts tests/integration/triumph-chests.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts tests/integration/triumph-chests-issuance.postgres.test.ts tests/integration/winter-roll.postgres.test.ts` PASS (7 files, 17 tests) on isolated local DB `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh`.
- DB proof contour: isolated disposable DB only (`127.0.0.1:55459/footballrace_regression_s041fresh`), migrations applied up to 0034; no existing DBs deleted; no production/real DB.
- Not evidenced: Playwright/browser/mobile/GPU/reduced-motion, full regression, live achievement sources, Santa, UI/Phase C, Stage 04.3.

## 2026-12-16 — Stage 04.2.3 (local)

- Spec: `docs/winter-capital/FOOTBALLRACE_STAGE_04_2_3_OPENCODE.md`.
- Code: `lib/game/winter-cosmetic-catalog.ts` (new, approved catalog v1), `lib/game/triumph-chests.ts` (catalog split/guards), `lib/repo/triumph-chests.ts` (catalog-error family isolation), `lib/repo/winter-cosmetics.ts` (`grantMandatoryCosmeticBonus` + source kind control), `supabase/migrations/0035_mandatory_cosmetic_bonus_receipts.sql`.
- UI labels (approved names sync, no new UI/VFX): `components/winter-cosmetics/catalog.ts`, `components/winter-cosmetics/effects.ts`.
- Tests: `tests/unit/triumph-chests-config.test.ts` (approved catalog exact match/no placeholder guard), `tests/integration/triumph-chests-issuance.postgres.test.ts` (mandatory bonus 22/24/23/24/24/24, repeat, concurrency, rollback).
- Migration 0035 applied only to isolated local test DB `footballrace_regression_s041fresh` (127.0.0.1:55459).
- Commands/results (actual):
  - `npx vitest run tests/unit/triumph-chests-config.test.ts` — PASS (1 file, 6 tests).
  - `npx vitest run tests/integration/winter-cosmetics.postgres.test.ts tests/integration/triumph-chests.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts tests/integration/triumph-chests-issuance.postgres.test.ts tests/integration/winter-roll.postgres.test.ts` (with `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh`) — PASS (5 files, 7 tests) after fixing 04.2.3 test schema/setup.
  - `npx vitest run tests/unit/triumph-chests-config.test.ts tests/unit/triumph-chest-queue.test.ts tests/unit/triumph-chests-random.test.ts tests/integration/winter-cosmetics.postgres.test.ts tests/integration/triumph-chests.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts tests/integration/triumph-chests-issuance.postgres.test.ts tests/integration/winter-roll.postgres.test.ts` — PASS (8 files, 21 tests).
  - `npm run typecheck` — PASS.
  - `npm run build` — PASS.
- Not run (by scope): full regression, Playwright, mass simulations, visual checks.


## Stage 04.3 (2026-12-16, local)
- `git status --short` (before work) = clean; `git rev-parse HEAD` = `afdd7b0c424e52867f23b2753197372103a40a10`; `git rev-parse HEAD^{tree}` = `a31647c888e51323ec07ec82d266b68c19f03c50`.
- Migration applied to isolated test DB only: `0036_triumph_achievement_accounting.sql` -> `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh` (node/postgres script). No 5432 / no prod.
- `npm run typecheck` - PASS.
- `npm run build` - PASS.
- `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh'; npx vitest run tests/integration/triumph-achievements.postgres.test.ts` - PASS (1/1).
- `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh'; npx vitest run tests/integration/triumph-chest-queue.postgres.test.ts` - PASS (1/1).
- Not run: Playwright, full regression, simulations, prod migration, deploy.


## 2026-12-16 — Stage 04.3.1 v2 (local)

- Spec: `docs/winter-capital/FOOTBALLRACE_STAGE_04_3_1_OPENCODE_v2.md`.
- Code: `lib/repo/triumph-achievements.ts`, `lib/repo/cards.ts`, `lib/repo/triumph-chests.ts`.
- Migration: `supabase/migrations/0037_triumph_day_award_finalize.sql` (applied only to `footballrace_regression_s041fresh`).
- Tests: `tests/integration/triumph-achievements.postgres.test.ts` (updated), `tests/integration/triumph-full-team.postgres.test.ts` (new).
- Checks (PASS): `npm run typecheck`; `npm run build`; `npx vitest run tests/integration/triumph-achievements.postgres.test.ts` (1/1, separate); `npx vitest run tests/integration/triumph-full-team.postgres.test.ts` (1/1); `npx vitest run tests/integration/triumph-chest-queue.postgres.test.ts` (1/1). Env: `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh`.
- Limitation: achievements integration run in the dirty debug DB showed a queue-subcase failure in combined run, but isolated reproduction passed and queue/full-team/achievements-separate targeted runs passed.

## Stage 04.3.2 (2026-12-16, local)

- Branch/worktree: `codex/winter-final` / `C:\Users\shahm\.codex\worktrees\winter-final\football`
- Base: `854fa46eac05b405932e1a69b5536dc95811b982` (tree `532ab1c63d94041134f644664e4d443ef62a670d`)
- Spec: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_STAGE_04_3_2_OPENCODE.md`
- Code: `lib/repo/full-team.ts` (new), `lib/repo/achievements.ts`, `lib/repo/triumph-achievements.ts`, `lib/repo/triumph-chests.ts`, `lib/repo/cards.ts`, `app/api/cron/expire-pending/route.ts`, `app/api/cron/triumph-maintenance/route.ts` (new)
- Tests: `tests/integration/triumph-achievements.postgres.test.ts` (added same-day I->III day-boundary maintenance case; fixed queue subcase ID isolation), `tests/integration/triumph-full-team.postgres.test.ts` (added old-metric + chest shared-path case: club+national, old full, 10->11, duplicate, missing 4th role)
- Clean local test DB: `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1` (template `footballrace_regression` + migrations applied in order up to `0037_triumph_day_award_finalize.sql`)
- Commands/results:
  - `npm run typecheck` — PASS
  - `npm run build` — PASS
  - `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1'; npx vitest run tests/integration/triumph-achievements.postgres.test.ts tests/integration/triumph-full-team.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts` — PASS (3 files, 4 tests)
  - same command, same DB, no manual cleanup — PASS (3 files, 4 tests)
- Not run: full regression, Playwright, mass simulations, prod migration, deploy, push.

## Stage 04.3.3 (2026-12-17, local)

- Branch/worktree: `codex/winter-final` / `C:\Users\shahm\.codex\worktrees\winter-final\football`
- Base: `174dc6e7e95ee5ab26ed958aac3a22ca43ca1dcc` (tree `ed711e8781120d1f23341213b8ec92b2d10f6897`)
- Spec: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_STAGE_04_3_3_AND_04_4_OPENCODE.md` (copied to `docs/winter-capital/FOOTBALLRACE_STAGE_04_3_3_AND_04_4_OPENCODE.md`)
- Migration: `supabase/migrations/0038_triumph_matchday_ingest_jobs.sql` (applied to local test DB)
- Code: `lib/repo/triumph-achievements.ts`, `lib/repo/triumph-chests.ts`, `lib/repo/sync.ts`
- Tests: `tests/integration/triumph-achievements.postgres.test.ts` (added 04.3.3 recovery + 09:00 MSK boundary case; adjusted existing same-day expectations to project calendar boundary)
- Clean local test DB: `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1` (migrations applied in order up to 0038)
- Commands/results:
  - `npm run typecheck` — PASS
  - `npm run build` — PASS
  - `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1'; npx vitest run tests/integration/triumph-achievements.postgres.test.ts tests/integration/triumph-full-team.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts` — PASS (3 files, 5 tests)
  - same command, same DB, no manual cleanup — PASS (3 files, 5 tests)
- Not run: Playwright, mass regression, prod migration, deploy, push.

## Stage 04.4 — tactical application (local, 2026-12-17)

- Code/migration: `supabase/migrations/0039_tactical_application.sql`, `lib/env.ts`, `lib/repo/tactical-applications.ts`, `lib/actions/tactical.ts`, `lib/actions/game.ts`, `lib/repo/game-tx.ts`, `lib/repo/pending.ts`, `lib/game/pending-expiry.ts`, `lib/game/engine.ts`, `lib/game/roll.ts`, `lib/game/dice.ts`, `lib/types.ts`, `lib/repo/mappers.ts`, `lib/repo/season.ts`, `components/map/GameHud.tsx`, `components/map/TacticalInventory.tsx`, `components/map/TacticalRealPanel.tsx`.
- Tests: `tests/integration/tactical-application.postgres.test.ts` (synthetic isolated DB) covers auto-shield setting/cancel/no-op, cleanse (freeze-only-while-frozen, removable negative), trip (apply/immunity/interval), manual limits (24h + between completed rolls), second chance keep/reroll/timeout, feature-off rejection.
- Commands (PASS): `npm run typecheck`; `npm run build`; `npx vitest run tests/unit` (98 files, 644 tests); `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1'; npx vitest run tests/integration/tactical-application.postgres.test.ts tests/integration/triumph-achievements.postgres.test.ts tests/integration/triumph-full-team.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts` (4 files, 6 tests).
- Not run: Playwright (no prepared isolated stand with synthetic game login/roll flow). No production/real DB migration.

## 2026-12-17 — Stage 04.5 local control point

- Spec: `docs/winter-capital/FOOTBALLRACE_STAGE_04_5_OPENCODE.md` (copied into repo).
- 04.4 gap closure commit: `b3e43cd` (profile tactical stats + tactical notification highlight + fx CSS).
- 04.5 code: migration `supabase/migrations/0040_new_year_2027_campaign.sql`; `lib/repo/new-year-2027.ts`; `lib/actions/new-year-2027.ts`; `components/new-year/NewYearCampaignPanel.tsx`; env flag `WINTER_NEW_YEAR_2027_ENABLED`; hooks in `lib/repo/tactical-applications.ts` and `lib/repo/cards.ts`; santa_gift bonus hook in `lib/repo/triumph-chests.ts`.
- Checks (actual): `npm run typecheck` PASS; `npm run build` PASS; `npx vitest run tests/unit/new-year-2027.test.ts` PASS (3 tests).
- DB: migration 0040 applied to isolated `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1` (PASS).
- Not run: targeted PostgreSQL integration tests for 04.5 flows, Playwright UI smoke (no isolated synthetic stand confirmed).


## 2026-12-17 — Stage 04.5.1 v2

- Typecheck: `npm run typecheck` PASS (несколько прогонов после A1-A5/B5 fixes; последний прогон перед коммитами PASS).
- Build: `npm run build` PASS подтверждён ранее (до блока B; после B не перезапускался) — требуется подтверждение в финальной приёмке.
- Unit: `npx vitest run tests/unit/new-year-2027.test.ts` PASS (3 tests, ранее).
- PostgreSQL: `tests/integration/new-year-2027.postgres.test.ts` написан; запуск против `postgres://postgres:postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1` завершился `connect ECONNREFUSED 127.0.0.1:55459` (БД недоступна в среде запуска). Статус: не выполнен по причине недоступности БД.
- UI smoke: изолированный UI-стенд не подтверждён; визуальный PASS не заявляется. Маршрут ручной проверки: включить локально `WINTER_NEW_YEAR_2027_ENABLED=true` и `WINTER_TRIUMPH_CHESTS_ENABLED=true`, включить `new_year_campaign_config.enabled` для тестового профиля, открыть `/profile/{id}` (панель/письмо/диагностика), `/collection` (подарок Санты → открыть → выбор → квитанция), `/new-year-2026`.


## 2026-12-17 — Stage 04.5.2

- PG restore: `pg_ctl -D E:\topprojects\FootballRace-Handoff\final-review\pg -o "-h 127.0.0.1 -p 55459" -w start` (только PG). Проверка: `current_database=footballrace_regression_s0432_fix1`, server 127.0.0.1:55459, data_directory=E:/topprojects/FootballRace-Handoff/final-review/pg. Таблицы 0040 присутствуют.
- Migration applied (isolated DB only): `0041_triumph_chests_details.sql` -> `footballrace_regression_s0432_fix1@127.0.0.1:55459`.
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- `npx vitest run tests/unit/new-year-2027.test.ts` — PASS (3 tests).
- `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1'; npx vitest run tests/integration/new-year-2027.postgres.test.ts` — PASS (1 test). Покрывает: visit+repeat, visits_5 реальные даты, holiday_week start block direct call, 8/8 transition + no duplicate, old 8/8 no retroaward, reverse open bonus bound to first RECEIVED gift, flag off.
- Не выполнялось: полный PG набор P2/P3 (22/24,23/24,24/24,max4,4/6→5/6→6/6 все 6 источников, late exact_2 recovery, packs_3/tactics_2 real op, конкурентные race/чужой доступ), UI smoke.

## 2026-12-17 — Stage 04.5.3 A (local)

- Код: `lib/repo/winter-cosmetics.ts` (Santa bonus level II selector, test_uniform запрещён для santa_gift_bonus); `lib/repo/new-year-2027.ts` (durable obligation + savepoint delivery + recovery-only mode); `lib/repo/winter-trial-progress.ts` (убран внешний savepoint вокруг award).
- Тесты: `tests/unit/santa-mandatory-bonus-selector.test.ts` (новый), `tests/integration/new-year-2027.postgres.test.ts` (расширен A2/A3/A4).
- Команды/результаты:
  - `npx vitest run tests/unit/santa-mandatory-bonus-selector.test.ts` PASS (7).
  - `npx vitest run tests/unit/new-year-2027.test.ts tests/unit/santa-mandatory-bonus-selector.test.ts` PASS (10).
  - `npm run typecheck` PASS.
  - `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1 npx vitest run tests/integration/new-year-2027.postgres.test.ts` PASS (2).
  - `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1 npx vitest run tests/integration/triumph-chests-issuance.postgres.test.ts` PASS (2).
- Ограничения: ручной browser smoke B не выполнялся; external cron не проверялся; exact_2 recovery при отключённой Triumph-очереди подтверждён кодовым путём, без тяжёлого PG fixture.

## 2026-12-17 - Stage 04.5.3 B

- Code: lib/repo/trials/football.ts, gift.ts, passenger.ts, *-attempt.ts, *-master.mjs/d.mts; lib/actions/winter-trials.ts; lib/repo/trials/cooldown.ts; components/winter-eggs/trial-adapters/MasterModuleTrial.tsx; components/winter-eggs/WinterEggsLayer.tsx; components/winter-scenes/DecorativeMasterEggs.tsx; components/winter-eggs/trial-adapters/MasterTrialHotspot.tsx; components/winter-eggs/trial-adapters/protocol.ts.
- Unit: 
px vitest run tests/unit/winter-trial-engines-b.test.ts PASS (4).
- Build/typecheck: 
pm run typecheck PASS; 
pm run build PASS.
- PG proof (isolated postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1): fan real handler (eginFanAttempt/ctOnFanAttempt) produced server-confirmed win; winter_trial_wins row attempt_id matched real attempt; distinct progress count became 8 after 7 synthetic confirmed wins; repeated call left progress at 8.
- PG proof (isolated same DB): gift real handler repeat begin returned same attempt_id; forced-expired attempt resolved to loss; next begin returned cooldown with numeric vailableAt.
- Not run: manual browser smoke on ordinary winter map (B4).

## 2026-12-17 - Stage 04.6

- Source: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_STAGE04_TRIUMPH_CHESTS_PHASE_C2.zip` (SHA-256 `8362022b...34f5`). Spec: `docs/winter-capital/FOOTBALLRACE_STAGE_04_6_OPENCODE.md`.
- Code: `public/triumph-cinema/` (runtime + LICENSE, очищен от docs/QA/demo/tests; добавлен `cinema/index.app.js`; патчи импортов в 3 vendored-файлах; восстановлен `three.core.js`), `components/winter-chests/TriumphChestCinema.tsx`, `components/winter-chests/TriumphChestChoicePanel.tsx`, `components/new-year/SantaGiftCollection.tsx`, `components/map/PromotionReward.tsx`, `lib/actions/triumph-chests.ts` (`ensureAndOpenPromotionTriumphChestAction`), `lib/game/triumph-chests.ts` (`levelEarned/levelFinal` в public view), `app/(game)/layout.tsx`, `components/map/GameHud.tsx`.
- Acceptance infra: DB `footballrace_stage046_acceptance` на `127.0.0.1:55459` (создана `scripts/stage046-create-acceptance-db.mjs`, 41 миграция). Сид: `scripts/stage046-acceptance-seed.mjs` (PASS после исправления схемы). Auth contour stage03: gateway `127.0.0.1:32390`, GoTrue `127.0.0.1:32391`, vars `E:\topprojects\FootballRace-Handoff\final-review\stage03-auth-vars.json`. App: http://127.0.0.1:32396. C2 demo: http://127.0.0.1:8764/demo/.
- Checks: `npm run typecheck` PASS. `npm run build` PASS. Unit: 14 PASS (3 files). PG (WINTER_CAPITAL_TEST_DB=regression 55459): 8 PASS (5 files: triumph-chests/queue/achievements/issuance/full-team).
- Playwright smoke (msedge headless, isolated stand): login `chest-lvl1@example.test` -> `/collection` -> открыть сундук -> C2 диалог -> открыть в сцене -> пропустить -> панель выбора «1 из 6» + «Подтвердить выбор» + 6 кнопок выбора видны. Скриншоты `%TEMP%\s046_*.png`.
- 04.6.1 blocker fix: подтверждена причина (dev pid 20588 + `.next` от production build -> 404 CSS/JS). После restart (только pid 20588, clean `.next`, dev 32396) Playwright+computed styles: `/login`, `/`, `/collection` на 1895x941 и 1920x1080 — CSS применён (body `rgb(11,20,28)`, Jost, panel border/radius/shadow), 404 CSS/JS отсутствуют. Скрины: `%TEMP%\s046_fix_login_1895x941.png`, `%TEMP%\s046_fix_login_1920x1080.png`, `%TEMP%\s046_fix_map_1895x941.png`, `%TEMP%\s046_fix_map_1920x1080.png`, `%TEMP%\s046_fix_collection_1895x941.png`, `%TEMP%\s046_fix_collection_1920x1080.png`.
- DB check (acceptance): 11 profiles, 8 triumph chests (1 earned/4 available/1 completed/1 pending_choice/santa available), 2 card_sets, `cards` count = 0.
- Not run manually: все 6 прямых повышений по карте, Santa, X/сохранение права, F5/reopen/pending, выбор каждого из 6 семейств до финальной выдачи, экипировка косметики в гардеробе после получения, ручная приёмка владельцем.

## 2026-12-17 — Stage 04.6.1-01 (workspace handoff)

- База: HEAD `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5`, tree `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`, tag `stage04.6.1-01-base`.
- Export copy build: `next build` PASS в `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace` (после `npm install --prefer-offline --no-audit --no-fund`).
- ZIP: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace.zip` (630.1 MB, SHA256 `72dba67ec2d1447ac913a7e909e494bba4bb5a4d9d1488cb9325038e275fb7bf`, 3058 файлов). Скан owner paths/ports (`C:\Users\shahm`, `E:\topprojects\FootballRace-Handoff`, `32390/32391/32396/55459`) = 0.
- Unpacked smoke (Windows, Playwright+Edge headless, распакованная копия `.../_unpack_check/FootballRace_Visual_Workspace`, порт 32398): `/` (map) открылся (`vw9_map.png`); `/collection` scenario `chest-iv-upgrade` — открыт сундук, cinema, выбор, подтверждение, результат (`vw8_cinema1.png`, `vw8_cinema2.png`, `vw8_after_skip.png`, `vw8_result.png`); scenario `history` — история и повтор сцены (`vw9_history.png`, `vw9_history_replay.png`).
- Ограничение: «открытие находки» как полный server discovery-flow в mock не автоматизировано; карта показана. S4 пункты частично покрыты (см. `SCENARIOS.md` в ZIP).

## 04.6.1-01 D1-D5 (2026-12-17) — доработка пакета для Шмакадека
- База: `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tree `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`, tag `stage04.6.1-01-base`).
- Export-copy mock S4: chest-i..iv; upgrade-1-2..3-4; reward-* (6) + rewards-all; arrival-80-81/arrival-deferred; santa-gift/santa-a-b/santa-bonus-8of8; egg-grinch/snowman/gift/fan/passenger/magic/chimneySanta/manholeUltra + eggs-all; slow-response/error-response/error-asset; history/pending-draft.
- Проверки: `npx tsc --noEmit -p tsconfig.json` (export-copy) PASS; `npm ci` PASS в восстановленной копии (Windows, exit 0); restore SHA256 совпал; `node visual-workspace/start.mjs --scenario chest-iv-upgrade --port 32399` -> HTTP 200 `/` (198255 bytes), marker `Visual Workspace`.
- Linux фактический запуск не выполнялся (ограничение зафиксировано).
- ZIP SHA256 `fec41dbed1cafe4e6e55848f075f07cbadd162212b6b343e93d733f05a2d0b50` (660680357 B). Parts: 001 `d983813f941b22fcaabc3fc71d54162c1c8307ea3578b0ef5335b393fe8a9602`, 002 `9349ce9de74d16ba744153a7b57ad670728ffbab0f0e2adbd4c2127568d46fc1`, 003 `e1a2c4651cee1985acf715f12a4f4db6a24cca75f6632be46f392dd08b5f24b6`.
- Аудит-доки рядом с архивом: README_RU.md, SCENARIOS.md, ASSET_INDEX.md, MISSING_MATERIALS.md, OWNERSHIP.md, CONTRACTS.md, SHA256SUMS.txt.

## 04.6.1-01 audit-fix (2026-12-17) — ревизия Шмакадека
- Запрос: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_04_6_1_INITIAL_VISUAL_AUDIT\OPENCODE_REQUESTS.md` (6 пунктов).
- Причина 9 SHA-256 расхождений подтверждена скриптом: includes self=True, 9 mismatches = GameHud.tsx, actions/triumph-chests.ts, 3x visual-workspace, README_RU.md, SCENARIOS.md, MISSING_MATERIALS.md, SHA256SUMS.txt.
- Контракт сверён с реальным кодом: `lib/game/triumph-chests.ts` (TriumphChestPublicView/ReceiptView/toPublicChestView), `lib/repo/triumph-chests.ts` (open/listOptions/select/confirm/resolve), `lib/actions/triumph-chests.ts`.
- Фикс (export-copy only): `lib/visual-workspace/{scenario,triumph-mock,snapshot}.ts`, `lib/actions/triumph-chests.ts` (collection passthrough), docs README/SCENARIOS/CONTRACTS/MISSING_MATERIALS. GameHud и другие визуальные компоненты не трогались.
- Проверки: tsc в restore-copy после применения патча (ошибки только pre-existing tests/unit/winter-approved-art.test.ts); smoke `node visual-workspace/start.mjs --scenario upgrade-1-4 --port 32401` HTTP 200.
- Патч: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace_patch_04_6_1_01_auditfix.zip` (166703 B, SHA256 `1c2dd21f7bec8b1445dca32c31f40e20b1c4f5f7d43ac92bd40e5bbe59e9d278`). PATCH_SHA256SUMS внутри.

## 04.6.1-03 (server v2, reward-details) — 2026-12-18
- PG 55459 восстановлен user-authorized (`pg_ctl start ... -o "-h 127.0.0.1 -p 55459"`), проверка БД/addr/port/data_dir/version OK. 5432 не тронут.
- P1 DB evidence (footballrace_stage046_acceptance@55459): active season large-season-v1; eligible pos=83 player => eligible=true, dry-run insert+rollback PASS; chapter1 pos=10 => position restriction. Фикс: discovery non-spoiler message + UI показывает server error.message. Browser proof на изолированном стенде не выполнен.
- K1 main repo: scout draft pending sanitized (optionKey only), confirm pickOptionKeys+legacy pickCardIds, server validation, receipt.details.pickedCards/collection; open/getResult pending for pending_choice; open santaBonus additive. tsc PASS.
- Reward details 6x4: `lib/game/triumph-chest-details.ts`, options[].publicContents/publicDetails (versioned). `vitest tests/unit/triumph-reward-details.test.ts` PASS 28/28. Table `docs/winter-capital/REWARD_DETAILS_6x4_TABLE.md`.
- PG test: `WINTER_CAPITAL_TEST_DB=...55459/footballrace_regression_s0432_fix1 vitest tests/integration/triumph-chests.postgres.test.ts` PASS 1/1.
- Export-copy adapter sync (no visual components): snapshot wood/routeVersion/winterBoard 81..160/equipment revision shape; triumph-mock pending sanitize/contentResults/real-shaped individuality id.
- K3 cumulative patch: `FootballRace_04_6_1_03_server_patch_cumulative.zip` sha256 `bdcd8c83c4f2837e4164f69d52dd128b146141e9a4d60f6451bacd1b4d1576d7` (53158 B) in temp + copied to transfer dir.
## 04.6.1-03 adapter patch for Shmakadek (2026-12-18, continuation)
- Corrected adapter patch ZIP: E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_04_6_1_03_adapter_patch_for_shmakadek.zip (SHA256 765268ec808b95bd9776b608013e8365965f295c65cea93eed94b90ced092ca, 19018 B). Contents: lib/visual-workspace/triumph-mock.ts, lib/visual-workspace/snapshot.ts, lib/actions/triumph-chests.ts, lib/game/triumph-chest-details.ts, CONTRACT_DELTA.md, PATCH_README.md. No visual components.
- Adapter fixes: confirm draft accepts pickOptionKeys + legacy pickCardIds; pending sanitized (optionKey only); receipt has pickedCards+collection; IV draft 5 options/picks 2; options expose publicContents/publicDetails (	riumph-reward-details-v1) via server-truth builder.
- Cumulative v2 ZIP: E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_04_6_1_03_server_patch_cumulative_v2.zip (SHA256 e2dcbdc313692fc234c5bbfd74d50e5d3966ff5a8780166a4e5d9c4876a830ba, 84432 B).
- Isolated build: 
pm run build PASS (Next 15.5.29). Original .next backed up/restored; isolated build kept as .next.0461_03check.
- Isolated stand smoke (separate run dir, .next.0461_03check, port 32411, DB=ootballrace_stage046_acceptance@127.0.0.1:55459, WINTER_* enabled): / 200 (200624), /login 200 (202319), /collection 200 (202590), /ratings 200 (210417). /season 404 (route absent), /leaderboard 404 (route absent). 8/8 sampled _next/static CSS/JS assets 200. Server stopped after smoke.
- Tests: 
px vitest run tests/unit --reporter=verbose PASS (102 files, 686 tests). WINTER_CAPITAL_TEST_DB=...55459/footballrace_regression_s0432_fix1 npx vitest run tests/integration/triumph-chests.postgres.test.ts --reporter=verbose PASS (1/1).
- Not done: auth-contour browser P1 egg click (32390/32391 not running); full A0/A1/C1/B2 browser+PG synthetic scenarios; all 03 parameterized PG cases.

## HOTFIX 047.3 (2026-12-20)

- Код: `lib/repo/sync.ts` (fuzzy exact/substring both-sides + общий advisory lock fixtures/live на одной зарезервированной DB-сессии с unlock+release в `finally` + безопасный выбор имён question refresh/generate), `lib/data/match-identity.ts` (pure evaluator + нормализация + блок squad-marker youth/reserve различий), `lib/repo/season.ts` (tie-breaker `order by m.kickoff_utc, m.id`), `tests/unit/match-identity.test.ts` (regression tests).
- Воспроизведение первопричины: old fuzzy logic давала false match для Deportivo vs Real Madrid / Celta vs Atletico Madrid (homeScore=0 awayScore=1 total=12). Новый evaluator блокирует one-sided token и same-city collisions (Real/Atletico, Man United/Man City, Real Betis/Real Sociedad, AC/Inter Milan), а также молодёжные/резервные составы (B/II/U21/Castilla/Jong/2).
- Prod read-only audit (2026-12-20, BEGIN READ ONLY / ROLLBACK, psql 18.6, DB postgres): подтверждены 3 повреждённых вопроса / 2 матчдэя / 19 ответов / 9 score_events prediction_hit / 90 points. Идентификаторы:
  - q `1d77e7c8-1b41-432c-b447-9621eb6a4d9c`, match `de93f756-8e63-4018-9ef7-63bf880bb17d` (Man City vs Hull, sstats 1557524), matchday `c98e1388-7f99-4435-9237-f97d6ce3d12c` (2026-12-19 closed), 7 answers/7 resolved.
  - q `0889f027-4b28-4ab6-8d7c-4f68b31141fe`, match `53d76340-7ae2-42b7-94fb-a6b499816450` (Arsenal vs Real Madrid, sstats 1635610), matchday `4ed7df31-ab8a-4d83-ae6c-e000f372e7f3` (2026-12-09 closed), 6 answers/6 resolved.
  - q `a02d42bf-0b22-4001-88cd-255446443efd`, same match/matchday, 6 answers/6 resolved.
- Проверки (финальный проход): `npx --no-install tsc --noEmit -p tsconfig.json` PASS; `npx --no-install vitest run tests/unit/match-identity.test.ts` 17/17 PASS; `npx --no-install vitest run tests/unit` 841 PASS / 2 FAIL pre-existing (`tests/unit/triumph-cinema-static-assets.test.ts` hash mismatch); `npm run build` PASS на финальном коде перед публикацией.
- Smoke (2026-12-20, prod DB env, фиксированный код, без close-matchday): fixtures ok=true fetched=107 kept=33 matchdays=3 questions=10 duration=57469ms; live ok=true fetched=64 kept=5 matchdays=1 questions=0 duration=14578ms.
- Финальный повторный smoke после redeploy d87ab27 (2026-12-20): fixtures ok=true fetched=108 kept=33 matchdays=3 questions=0 duration=56557ms; live ok=true fetched=64 kept=4 matchdays=1 questions=0 duration=13412ms. name-mismatch/cross-match corruption нет. suspicious:sstats:1584505:unknown_team:away:Alanyaspor (качество данных, не corruption).
- Lock-проверка (2 DB-сессии, pg_try_advisory_xact_lock 918273645): first=true, second_while_held=false, after_release=true.
- Post-run read-only аудит (BEGIN READ ONLY): новых cross-match повреждений вопросов (prompt/options команды не соответствуют матчу) не найдено; 3 исторических кейса на месте без изменений (те же question_id/ответы/correct_option); live-матчи 2026-12-20 (Сельта-Атлетико, Арсенал-МЮ, Riviera-Монако, Аталанта-Наполи, Ланс-Reipertswiller, Atalanta BC U23-Dolomiti Bellunesi) имеют согласованные prompt/options/match names.
- Обнаружен P0 в e843362: `sql.begin is not a function` на reserved connection postgres.js 3.4.9. Локально исправлено (xact lock внутри tx). Требуется redeploy.
- Не проверено: live браузер на prod UI, Render service URL/health (URL не найден в репо/env), реальный GitHub Actions URL нового Render (в workflow URL не используется — cron запускает scripts напрямую).

## HOTFIX 047.7 (2026-12-23)
- Worktree/ветка: E:\topprojects\football\tmp\worktrees\hotfix-0477-lineup-eligibility, hotfix/0477-lineup-eligibility, base 6e0cff62 (origin/frontend-finish).
- Кодовые доказательства причины: pp/(game)/lineups/page.tsx фильтрует матчи по canLineupCardPlayMatch; lib/game/lineup-eligibility.ts возвращал null для клубных карточек на нераспознанном клубном кубке; lib/data/club-phase.ts на production HEAD не содержит TRC/внутренних кубков.
- Изменения: lib/data/club-phase.ts, lib/game/lineup-eligibility.ts, lib/repo/sync.ts, 	ests/unit/lineup-eligibility.test.ts, docs/WORKING_STATE.md, docs/BUG_REGISTER.md, docs/DECISION_LOG.md, docs/EVIDENCE_INDEX.md, HANDOFF.md.
- RED: 	ests/unit/lineup-eligibility.test.ts — 4 failed / 4 passed (TRC не клубный контест, карточка Галатасарая не допущена, FAC не распознан, unknown-cup fallback отсутствует). Лог: E:\topprojects\football\tmp\hotfix-0477-red.txt.
- GREEN: 	ests/unit/lineup-eligibility.test.ts — 8/8 PASS. Лог: E:\topprojects\football\tmp\hotfix-0477-green.txt.
- Targeted regression: lineup-rules.test.ts + lineups-autosave.test.ts + lineup-eligibility.test.ts — 3 files / 12 tests PASS. Лог: E:\topprojects\football\tmp\hotfix-0477-targeted.txt.
- Typecheck: 
px tsc --noEmit --pretty false — PASS. Лог: E:\topprojects\football\tmp\hotfix-0477-tsc.txt.
- Build: 
pm run build — PASS (Next 15.5.9). Лог: E:\topprojects\football\tmp\hotfix-0477-build.txt.
- Не выполнялось: push/deploy, SQL-аудит prod, полная регрессия (по ограничению задачи).

## HOTFIX 047.8 (2026-12-23)
- Worktree/ветка: `E:\topprojects\football\tmp\worktrees\hotfix-0478-winter-reward-recovery`, `hotfix/0478-winter-reward-recovery`, base `f5d96b2`.
- Root cause evidence: `lib/repo/trials/attempt.ts` `finalizeWonAttemptAtomically()` inserts `winter_trial_wins` in CTE then calls `creditWonAttemptIfNeeded()`; `lib/repo/winter-trial-progress.ts` awarded Santa foundation only when `isNewWinTransition` (self-inserted win row). => aura granted, santa skipped.
- Code changes: `lib/repo/winter-trial-progress.ts`, `lib/actions/winter-trials.ts`, `tests/integration/winter-trial-santa-8of8.postgres.test.ts`, `scripts/recover-winter-8of8-rewards.ts`, docs.
- Tests: `vitest run tests/unit/winter-trial-progress-read.test.ts tests/integration/winter-trial-santa-8of8.postgres.test.ts` PASS (3 passed, 2 skipped; integration skipped no local PG). Log: `E:\topprojects\football\tmp\hotfix-0478-vitest.txt`.
- Typecheck: `npx tsc --noEmit --pretty false` PASS. Log: `E:\topprojects\football\tmp\hotfix-0478-tsc.txt`.
- Build: `npm run build` PASS. Log: `E:\topprojects\football\tmp\hotfix-0478-build.txt`.
- Prod DB audit not executed (no credentials). Recovery script prepared, not executed.

### PG integration tests (047.8)
- Env: local PostgreSQL 18.6, cluster `E:\topprojects\FootballRace-Handoff\final-review\pg`, port 55459 (started with `-o "-p 55459"`). Isolated regression DB: `footballrace_regression_hotfix0478` (created from template `footballrace_regression_hotfix0476`).
- Command: `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_hotfix0478'; node node_modules/vitest/vitest.mjs run tests/integration/winter-trial-santa-8of8.postgres.test.ts --reporter=verbose`
- Result: PASS (2/2).
  - `active Santa campaign: 7/8->8/8 creates exactly one santa gift right/foundation` PASS
  - `HOTFIX 047.8: 8/8 where win row already inserted by 047.6 atomic CTE still awards santa chest (idempotent recovery)` PASS (includes no-duplicate check after already received gift)
- Log: `E:\topprojects\football\tmp\hotfix-0478-pg-vitest4.txt`
- Production DB not used.
ART-11.1 • Манифест и результаты PostgreSQL, Chromium, TS/build в docs/art-11.1/RELEASE.md. Нативный прогон локальный, без production.

- ART-12, самостоятельное использование наград: [проверки PostgreSQL, Chrome и карта доступа](art-12/REWARD_ACCESS.md). Только синтетическая выдача, production-каталог в READ ONLY.
