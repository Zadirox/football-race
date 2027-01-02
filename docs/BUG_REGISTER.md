## Синхронизация матчей падает при импорте `server-only`

Открыт. Штатный `tsx` вне Next.js не разрешает импорт в серверном модуле Dream Transfers. В результате не запускаются обновление счёта, минут и статуса и закрытие тура. Устаревший статус `NS` также исключает матч из сбора индивидуальной статистики. Диагностика в `docs/WORKING_STATE.md`.

# BUG_REGISTER — Stage 02 Owner Acceptance Fixes

Date: 2026-12-15
Worktree/branch: `C:/Users/shahm/.codex/worktrees/winter-final/football` (`codex/winter-final`)
Baseline HEAD before fixes: `b257e598d7b723756dde787b71c79994e25926e1`
Control commit (integrated immersive delivery): `ac02e8f`

## HOTFIX 047.3 (2026-12-20) — P0: e843362 advisory lock ломал sync (обнаружено при smoke)

- **Статус:** обнаружено и исправлено локально; production на `e843362` потенциально не может выполнять sync (ошибка `sql.begin is not a function` на postgres.js 3.4.9 reserved connection).
- **Причина:** финальный hardening-коммит использовал `reserve()` и вызывал `begin()` на reservedSql, но в postgres.js 3.4.9 reserved sql не имеет `begin()`.
- **Фикс:** lock перенесён внутрь `sql.begin(async (tx) => { pg_try_advisory_xact_lock(...) })` — одна физическая DB-сессия (tx), авто-release при commit/rollback, совместимо с pooler. Убран reserve/begin misuse.
- **Проверка фикса:** локальный контролируемый запуск (prod DB env, без close-matchday): `fixtures` ok (fetched=107 kept=33 matchdays=3 questions=10 duration=57469ms); `live` ok (fetched=64 kept=5 matchdays=1 questions=0 duration=14578ms). Ошибок corruption/name-mismatch нет.
- **Требуется:** опубликовать фикс-коммит и ручной redeploy Render.

## HOTFIX 047.3 (2026-12-20) — P0 FootballRace: рассинхрон матч/вопрос/прогноз

- **Статус:** корневая причина подтверждена и исправлена в коде; исторические данные сохранены; SQL-ремедиация не выполнялась.
- **Симптом:** в UI прогнозов шапка матча/варианты ответов могли относиться к одному матчу, а текст вопроса — к другому.
- **Первопричина:** fuzzy dedup в `lib/repo/sync.ts` мог ошибочно связать входящий матч с чужим canonical матчом по одному общему токену названия при близком kickoff (пример коллизии: Real Madrid / Atletico Madrid). После этого sync мог перезаписать canonical `matches` и/или обновить `questions.prompt/options` именами входящего матча. Дополнительно fixtures/live sync использовали разные advisory-lock ключи, что допускало параллельную гонку мутаций.
- **Hotfix:** fuzzy merge разрешён только при однозначном совпадении обеих сторон (exact/substring, с блоком молодёжных/резервных составов); token-overlap/односторонний общий токен не объединяются автоматически. При расхождении имён вопрос не привязывается к неоднозначному матчу, refresh/generate вопросов пропускается с логом. Синхронизация fixtures/live защищена общим advisory lock на одной зарезервированной DB-сессии с гарантированным освобождением в `finally` (защита mutation-окна). Добавлены постоянные regression-тесты.
- **Масштаб подтверждённой порчи (prod read-only аудит, 2026-12-20, `BEGIN READ ONLY`/`ROLLBACK`, без изменений данных):** 3 повреждённых вопроса, 2 закрытых матчдэя, 2 матча, 19 ответов игроков (все resolved), 9 `score_events` типа `prediction_hit` (90 очков суммарно), 26 записей `dice` на эти матчдэи (начисления уровня матчдэя).
- **Подтверждённые случаи (исторический инцидент, награды сохранены):**
  1. Матчдэй `c98e1388-7f99-4435-9237-f97d6ce3d12c` (2026-12-19, closed). Матч `de93f756-8e63-4018-9ef7-63bf880bb17d` («Манчестер Сити» vs «Халл Сити», sstats 1557524, FT 2-1). Вопрос `1d77e7c8-1b41-432c-b447-9621eb6a4d9c` (`possession_more`, resolved). В тексте вопроса/опциях были «Борнмут или Ковентри Сити» (чужой матч), correct=`home`. Ответов 7, resolved 7, начисления: 7 `prediction_hit` по 10 очков. **Решение:** ответы/очки/кубики/достижения/позиции не пересчитывать и не откатывать.
  2. Матчдэй `4ed7df31-ab8a-4d83-ae6c-e000f372e7f3` (2026-12-09, closed). Матч `53d76340-7ae2-42b7-94fb-a6b499816450` («Арсенал» vs «Реал Мадрид», sstats 1635610, FT 2-4). Вопрос `0889f027-4b28-4ab6-8d7c-4f68b31141fe` (`possession_more`, resolved). В тексте вопроса/опциях были «ПСВ или Атлетико Мадрид» (чужой матч), correct=`home`. Ответов 6, resolved 6, начисления: 1 `prediction_hit` 10 очков. **Решение:** ответы/очки/кубики/достижения/позиции не пересчитывать и не откатывать.
  3. Тот же матчдэй/матч. Вопрос `a02d42bf-0b22-4001-88cd-255446443efd` (`corners_more`, resolved). В тексте вопроса/опциях были «ПСВ или Атлетико Мадрид» (чужой матч), correct=`home`. Ответов 6, resolved 6, начисления: 1 `prediction_hit` 10 очков. **Решение:** ответы/очки/кубики/достижения/позиции не пересчитывать и не откатывать.
- **Примечание:** reported screenshot-кейс (шапка «Депортиво — Реал Мадрид», текст «Сельта — Атлетико Мадрид») в текущем prod DB выглядит самовосстановленным последующим sync, но transient-окно порчи было реальным; механизм тот же.
- **Решение владельца (2026-12-20):** исторические награды сохранить. SQL-ремедиацию не выполнять. Пересчёт/замена смысла/списание/отзыв/изменение позиций запрещены.

## FR-OWNER-001 — Chapter/map routing and access
- Status: audited, no gameplay/server-contract change made.
- Findings (code audit):
  - Main page renders map via `GameHud` in game layout; initial shown chapter defaults to own chapter (`ownChapter` derived from own position >= 81 => chapter 2, else 1). `reviewChapter` resets on own chapter/season change.
  - Chapter II view is server-gated: `loadVisibleWinterBoard()` returns board only when a persisted `season_chapter_entries` row exists for chapter 2 in the active large season (`season_route = large-season-v1`). Until first authoritative entry, snapshot has no `winterBoard`.
  - `MapChapterNavigation` is rendered only when `winterBoard` is present. Chapter switching is local UI state only (`reviewChapter`); no URL/client param controls access.
  - Viewing another map does not change position/division/effects/dice/rewards: gameplay actions use server/snapshot state; map switch only changes rendered chapter.
  - “Return to own cell/chapter” button switches to own chapter (home) when viewing another chapter, otherwise resets pan/zoom.
  - Season route scenarios (79/80/81): `planSeasonAdvance(79/80,0)` stays chapter 1/no entered chapter; `planSeasonAdvance(80,1)` enters chapter 2 at 81; `planSeasonAdvance(81,0)` remains chapter 2 without re-entry. Covered by new unit test `tests/unit/season-route-chapter-access.test.ts`.
- Stage 03 note (not implemented): ArrivalScene is ready to be connected to a server event for own first chapter entry (`onEnd(reason)`; no rewards/mutations). Trigger-once-per-player server wiring remains Stage 03.

## FR-OWNER-002 — Scouting draft reveal light fragment
- Status: fixed (minimal CSS).
- Symptom (owner): rectangular light fragment inside reveal frame during scouting draft reveal.
- Root cause (confirmed by code inspection): during `exposure` phase the room `.beam` scan is animated and is visible through semi-transparent `.aperture` background (`#0b1c19b9`), creating a rectangular light artifact inside the reveal frame. The scan bar (`.aperture i`) also lacked explicit anchoring and ended with residual opacity.
- Fix: made `.aperture` background opaque (`#0b1c19`); anchored scan bar (`left/top:0`); ended scan keyframe fully transparent/outside (`translateY(430%), opacity:0`). No change to reveal sequence, sound, card layout, selection mechanics, or artistic composition.
- Evidence: screenshot sequence + GIF `E:\topprojects\FootballRace-Handoff\final-review\evidence\draft_reveal_after_fix\` (`draft_reveal_after_fix.gif`).

## FR-OWNER-003 — Atlas I -> II freeze
- Status: mitigated in code; headless evidence improved; real-GPU confirmation required.
- Symptom (owner): II->I smooth, I->II stably lags.
- Root cause (confirmed by code + headless measurement): chapter switch commit (`startTransition(setReviewChapter)`) was scheduled immediately while atlas canvas animation was running; switching to chapter 2 mounts heavy winter map/environment during animation, causing main-thread long tasks and blocking rAF.
- Fix: keep atlas animation running; do not commit destination chapter during turn. Commit at animation completion, keep finished atlas cover visible while destination mounts underneath, then remove cover after two RAFs. Also pre-warm destination atlas art decode. No animation-duration increase, no living-world disable, no quality reduction.
- Headless before/after (Playwright/Chrome, QA atlas, 4s window, same script):
  - Before: to_winter p50=4.20ms p95=29.20ms maxFrame=666.70ms longTasks=13 total=2270ms; to_amateur p50=4.30ms p95=16.70ms maxFrame=70.90ms longTasks=0. Second to_winter p95=16.60ms maxFrame=1020.80ms longTasks=8 total=1630ms.
  - After: to_winter p50=4.20ms p95=8.30ms maxFrame=704.20ms longTasks=7 total=2891ms (mount moved behind cover); to_amateur p50=4.20ms p95=4.30ms maxFrame=70.80ms longTasks=1 total=58ms. Second to_winter p50=4.20ms p95=4.30ms maxFrame=649.90ms longTasks=6 total=1003ms.
- Interpretation: p95 improved and I->II/II->I are closer in frame pacing; remaining long tasks occur with overlay cover in place (not during turn animation). Hardware GPU smoothness still requires owner confirmation.

## Stage 03 (2026-12-16)

- FR-STAGE03-001 (fixed, code): UpdateCenter used localStorage/session as authority; normal UI could not be server-synchronized across devices/reloads. Fix: server-visible releases from DB + server seen table + idempotent mark action; localStorage remains only as non-authoritative anti-nag cache.
- FR-STAGE03-002 (fixed, code): ArrivalScene existed but was not wired to real Chapter II entry. Fix: snapshot `myWinterArrival` derived from authoritative `season_chapter_entries` + ack table; GameHud shows ArrivalScene only for own-first-entry in safe state; server ack idempotent.
- FR-STAGE03-003 (fixed, code): Auto update/promotion could conflict with arrival. Fix: DOM guards `data-arrivalPending`/`data-gameBusy`, promotion autoOpen blocked while arrival pending.
- Residual (open): real Supabase-auth browser acceptance, multi-tab/device manual QA, physical GPU/audio/reduced-motion confirmation.


## Stage 03.1 (2026-12-16)

- FR-STAGE03-004 (fixed): `overlayViewer` overwrote personal `myWinterArrival` with visitor/unavailable fallback, causing own-first-entry to be lost and promotion reward modal to open before arrival (ordering/deadlock risk). Fix: preserve `base.myWinterArrival` when present.
- FR-STAGE03-005 (fixed): Arrival auto-show had no retry after temporary blocking dialog; after closing promotion, arrival never appeared. Fix: safe interval retry while pending.
- FR-STAGE03-006 (fixed): Double visual auto-show of same update in two independent browser contexts (same user) because local Web Lock/session memory are context-local and DB seen is written on close only. Fix: server-side auto-show claim table (0031), idempotent; no seen mark on claim.
- FR-STAGE03-007 (fixed): Latest-unseen selection could auto-show old unread release when newest was already seen. Fix: auto-show only when newest published release is unseen; added PG contract test.
- Residual (open): physical GPU/audio/reduced-motion/mobile real-device confirmation not performed in this session.



## Stage 03.1 owner acceptance defect (2026-12-16)

- FR-STAGE03-008 (fixed): Update journal showed garbled Cyrillic (`????` mojibake) and only 1 stop because `stage03-test-release-2` (service E2E release) was published in the acceptance DB and its registry content was mojibake-corrupted (wrong encoding when written). Root cause: mojibake Cyrillic strings in `lib/game/update-releases.ts` (and error-message strings in `lib/repo/game-updates.ts`) committed as corrupted text; service test release was left published in owner acceptance contour.
  - Fix: restored `winter-capital-2026` registry content from baseline clean source and rewrote `stage03-test-release-2` as proper UTF-8 Russian draft-only test release; fixed mojibake user-facing error messages in `lib/repo/game-updates.ts`; unpublished `stage03-test-release-2` in acceptance DB; kept `winter-capital-2026` as only published release for owner acceptance; reset only `Owner Unread` seen/auto-show-claim state for recheck.
  - Regression: added `tests/unit/stage03-update-release-registry.test.ts` (asserts winter release has 8 sections and no mojibake/`????`, test release is draft/non-published).
  - Evidence: Playwright UI login as `owner-unread@example.test` showed auto-open of "Зимняя столица / Хроники Зимней столицы" with 8 nav stops (I-VIII), Cyrillic text, no `????`; close + reload no auto-show; history reopen works. Screenshots: `C:\Users\shahm\AppData\Local\Temp\opencode\owner_fixed_autoshow_real.png`, `owner_fixed_content.png`, `owner_fixed_end.png`.


## Stage 03.2 owner acceptance fixes (2026-12-16)

- FR-OWNER-004 (audited, no reward-stub implementation): in normal authorized game only "Набор гонщика" was offered after promotion.
  - Root cause (confirmed): only `racer_pack` is implemented end-to-end (server action `choosePromotionRewardAction` accepts only `racer_pack`; repo `claimRacerPack` only; UI `PromotionReward.tsx` renders one option). Not a regression and not a local misconfiguration.
  - Evidence: `season_promotion_claims` DB schema (0023) already allows all 6 reward enum values, but no server claim/issuance/select flow exists for the other 5. `winter-promotion-rules.ts` contains config for pack/case/tactical/draft/racer families; visuals/scenes/assets exist for all 6 families; `grantWinterCosmeticItem` exists as internal primitive (promotion_reward/test_fixture source) but no random Identity Set promotion grant is wired.
  - Decision/log constraints: DECISION_LOG states "Набор гонщика" is first working variant under flag until others connected; "server-side выдача random locker reward (Stage 04 handoff)"; MASTER_GAME_RULES states "Остальные варианты добавляются отдельно". No client stubs created; no Stage 04 started.

- FR-OWNER-005 (fixed): update journal opened without music/SFX in normal authorized game.
  - Root cause (confirmed): `UpdatePresentation.tsx` started sound only on explicit sound-button click (`toggleSound`); no default auto-start on mount and no autoplay-block gesture fallback.
  - Fix: on mount attempt auto-start when not globally muted (`fg.muted`); if autoplay/playback is blocked, keep gesture unlock (pointerdown/keydown/touchstart) to start on first permissible interaction without a separate enable-sound button. Existing global mute (`lib/audio.ts`) and winter mixer levels are respected; journal still owns reward-cinematic ducking and restores map ambient on close/dispose.
  - Evidence: Playwright (normal stand, owner-read, manual open) showed `Звук включён`, `aria-pressed=true`, button enabled, `fg.muted=null`, no console errors; after close audio elements absent. Music/ambience/SFX asset files exist under `public/sounds/winter-immersion/` (`winter-bed.ogg`, `city-night.ogg`, sfx). Instrumental check only; subjective loudness/quality not claimed.

- FR-OWNER-006 (fixed): `MapChapterNavigation` ("Карта сезона") did not close on repeated click.
  - Root cause (confirmed by Playwright trace): outside `pointerdown` dismiss handler treated trigger as outside because nav ref containment was unreliable in runtime (`!nav.current?.contains(target)` became true when ref lookup failed), closing menu on pointerdown; trigger `onClick` then toggled with stale closure and reopened (`false -> true`) after the close.
  - Fix: robust containment fallback (`nav.current ?? trigger.current?.closest('nav')` + trigger contains), functional toggle `setOpen(v=>!v)`, and touch outside-dismiss suppresses same-position compatibility click to avoid map-cell retarget.
  - Evidence: Playwright desktop (owner-arrival-done) confirmed open/second-click-close/open/Escape close/outside click close/reselect current chapter closes; mobile viewport+touch confirmed tap open/close/open/current-select close. No console errors.


## Stage 03.3 audio & atlas transition fixes (2026-12-16)

- FR-OWNER-005 (REOPENED, fixed): update journal sound button was gray/disabled and journal music/SFX did not play in normal authorized game.
  - Root cause (confirmed): when global mute was set (`fg.muted='1'`), UpdatePresentation set `soundBlocked=true` and rendered the sound button as `disabled`, so it could not be pressed; auto-start also exited when muted. Secondary issues fixed in same path: mount auto-start previously set playing state optimistically (UI could show "on" before actual playback), and the window pointerdown unlock handler conflicted with the sound-toggle click (pointerdown started audio, click handler then stopped it).
  - Fix: journal sound button is always enabled (`data-journal-sound-toggle`), explicit click unmutes global mute if needed and starts playback; auto-start respects existing mute (no auto-start while muted) but does not disable control; playback state is set only after `audio.play()` resolves (`winter-bed` loop success); unlock handler ignores the sound toggle and retries/start is gesture-safe; immersion audio exposes `snapshot()/isPlaying()` for instrumental checks.
  - Evidence (instrumental, Playwright, fixed build on normal stand): fg.muted='1' case -> button disabled=false/label off before click, click unmuted fg.muted to '0', play() resolved for winter-bed + journal-open, button on. Auto-show (fresh disposable account): journal opened, play() resolved for winter-bed+journal-open, winter-bed currentTime advanced 7.93s->9.43s, paused=false, volume 0.0798, readyState=4, webkitAudioDecodedByteCount 132233. Manual open: winter-bed advanced 2.41s->3.62s decoded 37073->53324; toggle off paused audio; toggle on created/played new winter-bed (ct 1.44s->2.65s, decoded 23857->40229); close paused audio. No console/page errors in checked runs.
  - Not claimed: subjective loudness/quality on owner's physical device, real-device browser autoplay policy beyond this Playwright runtime.

- FR-OWNER-007 (fixed): after atlas page-turn completed, old map could appear for ~1s then target map appeared.
  - Root cause (confirmed by code + trace): ceae083 moved chapter commit to animation finish, but atlas draw at progress=1 is transparent (`atlasPose` opacity resolves to 0 at end). finish() drew transparent final frame, committed React state, then removed overlay after 2 RAFs; this revealed the old source map underneath until React mounted/painted the target.
  - Fix: on animation finish draw an opaque cover (destination chapter flat atlas card when destination art is ready; otherwise hold an opaque near-end frame at progress 0.72 so no source reveal), commit target chapter, then wait for readiness before removing overlay. Readiness is RAF paint + DOM readiness (chapter 1: 2 RAFs; chapter 2: winter canvas/images present) with safety timeout fallback only. WinterTerrain chunk is pre-imported on turn-to-chapter-2.
  - Evidence (Playwright DOM/frame-state traces): I->II showed overlay still visible at animation end while chapter already committed to winter, then overlay removed only after readiness (no winter->null or source chapter after reveal). II->I clean. 30-switch stress run (alternating I/II) badCount=0, final correct, no console errors. Reduced-motion mobile viewport smoke switch passed.
  - Not claimed: physical GPU frame-perfect capture on owner's hardware; subjective smoothness on real device.


## Stage 03.4 atlas rendering, audio balance, journal copy pass (2026-12-16)

- FR-OWNER-007 (REOPENED, fixed in code): during atlas page turn the opened area could still show the source map because the canvas drew only the source page (flat+curl) and left the revealed area transparent, exposing the live DOM source map underneath.
  - Fix: destination chapter is printed as a full base layer (`drawAtlasCover(ctx, destination.front)`) before drawing the turning source page; source map is drawn only on the still-unturned flat area and the curling page. Commit happens at animation end; destination cover remains until real target readiness (RAF+DOM readiness, safety timeout only). Turn duration increased to 1600ms (`ATLAS_TURN_MS=1600`).
  - Evidence (programmatic frame analysis, Playwright+PIL, isolated harness using actual atlas code): forward/back frames captured at 10/25/50/75/90/100%. Opened/revealed sampled regions matched destination (MSE 0.0 vs destination, large MSE vs source) at 50/75/90/100% in both directions; 100% frame is identical to destination cover. Forward 25%: right side revealed=destination, left side still-covered=source. GIF recordings: `C:\Users\shahm\AppData\Local\Temp\opencode\atlas_frames\atlas_forward.gif`, `atlas_back.gif`.
  - Not claimed: physical device/GPU subjective smoothness; full in-app Playwright E2E on running stand with auth (DB stand not running in this pass).

- FR-OWNER-005 (audio balance/defaults): default sound remains on when no saved preference (`isMuted()` defaults false; no stored `fg.muted` => not muted). Existing explicit mute is respected and saved. Sound button remains enabled; autoplay-blocked start retries on first permissible interaction (existing 03.3 fix preserved). Journal music/atmosphere (`winter-bed`) reduced by 20% (0.76 -> 0.608). Journal Foley reduced by 10% (`journal-open/page-turn-1/page-turn-2/document/envelope/seal-break/seal-press/stamp/wood` coefficients *0.9). Atlas/city-night/scout-office/chapter-bell/arrival-bells unchanged. No source audio re-encoded.

- FR-OWNER-008/section 3 (journal copy): completed. Integrated provided authorial winter-capital-2026 copy into registry (cover/8 sections/secret letter). Preserved stable IDs, media/GLB paths, layouts, animations/letter/nav behavior, release ID and server-state fields. Removed user-facing technical captions ("Выставочная иллюстрация" -> "Иллюстрация"; removed "Утверждённое оформление"/"Закрытая модель из игры"). Fixed cover rendering to use `update.title`/`update.intro`/`update.label` (removed old hardcoded "Хроника зимней столицы" and duplicated subtitle prefix). Updated registry test for new titles while preserving UTF-8/8-section/no-???? checks.

## Stage 03.5 header responsiveness and chapter-switcher stability (2026-12-16)

- FR-OWNER-008 (hardened; original symptom not reproduced in automated Playwright): owner reported chapter/map switcher ("Карта сезона / Сменить карту") disappearing after F5, including when Winter Capital was shown.
  - Diagnosis (code/runtime): switcher is server-gated by `snapshot.winterBoard` (`components/map/GameHud.tsx` sets `winterVisible = Boolean(snapshot.winterBoard)` and renders `MapChapterNavigation` only when true). `winterBoard` is granted by `loadVisibleWinterBoard()` when any chapter-2 entry exists in the active large season (global chapter-II visibility after first lawful entry) — this is by rule ("after opening available to others for viewing"). No client unlock was found. The only client-side disappearance mechanism is the portal mount: `MapChapterNavigation` uses `createPortal` into `#map-chapter-slot` and returned `null` until host lookup found the slot. Header and map are separate async server components in separate Suspense boundaries (`app/(game)/layout.tsx`), so after F5/hydration/streaming the slot could be missing or replaced at the moment the observer/initial lookup ran.
  - Evidence (could not reproduce): Playwright (normal stand, headless Chrome) showed trigger present/visible after 20 sequential reloads, 5 hard reloads with cache disabled, I->II->F5, II->I->F5, same-context new tab, fresh re-login, and after chapter switching for chapter-2 user `e2e-arrival-a@example.test` (position/chapter-2 context; winter=true after reloads). `e2e-034-auto6@example.test` (no personal chapter-2 entry, but chapter II globally opened) also showed switcher present — consistent with server gate.
  - Fix: `components/map/MapChapterNavigation.tsx` now continuously resyncs host (`MutationObserver` does not disconnect after first find), retries via `requestAnimationFrame` for early frames and falls back to timed retry; uses functional host update to avoid churn. This keeps portal attached when header slot mounts/re-mounts after map during hydration/streaming.
  - Residual: owner-reported exact runtime disappearance was not reproduced in this environment; physical/manual owner confirmation still required.

- FR-OWNER-009 (fixed): top header did not fit when chapter switcher was shown ("Достижения" and layout cramped/overlapped in narrow ranges).
  - Root cause (confirmed by code + Playwright layout measurements): `.topbar` had 4 grid columns but 5 DOM children (`left/center/maps/right/actions`) and no explicit grid areas for the default layout; maps-not-empty rules adjusted at 1101+/901-1100/<=900 but left a gap at 901-1499 where switcher competed with nav/actions in one row (and 901-1100 still used 4-column default), causing cramped header and label clipping/overlap risk. 1600x900 showed `.tab__label` computed `display:none` before fix due breakpoint/layout pressure; 360x800 showed `center/actions` overlap in first post-fix measurement.
  - Fix: `app/globals.css` now defines explicit grid areas for topbar children (`left brand maps right actions`) and stable `min-width:0`; with maps present uses a 3-row layout for 901-1899px (`brand maps actions` / `left` / `right`, tabs allowed to wrap) and a single-row layout at >=1900px; keeps mobile 4-row layout <=900px; adds small-phone tightening <=420px (smaller action buttons/gaps/brand padding) to avoid center/actions overlap. No global font shrink, no transform scale, no hidden tabs.
  - Evidence (Playwright, normal stand, chapter-2 account, post-fix): 2560x1440,1920x1080,1895x941,1680x1050,1600x900,1536x864,1440x900,1366x768,1280x720,1024x768,390x844,360x800 all show triggerPresent/triggerVisible, no horizontal scroll (`scrollW==clientW`), no tab overflow, no overlaps (360 fixed after small-phone tweak; verified in follow-up). Zoom simulation (effective viewport via DPR): 100/110/125/150% no overlaps/no overflow; labels remain visible at 100/110 and switch to icon-only compact mode at 125/150% (icons visible, no clipping). "Достижения" tab present and visible (label visible on wide/desktop, icon visible in compact modes), all action buttons visible/in-view and clickable by elementFromPoint.


## Stage 04.2.1 / 04.2.2 (2026-12-16)

- FR-STAGE04-001 (fixed in 04.2.1, still valid): `racer_pack` completion path was promotion-only; blocked valid extra/achievement/manual chest issuance. Fix: source-agnostic racer_pack completion; promotion legacy claim barrier preserved for promotion only.
- FR-STAGE04-002 (04.2.1 wrong assumption, corrected in 04.2.2): 04.2.1 granted 1 gold-die compensation for voluntary individuality choice when 24/24 owned. This contradicted approved spec. Fix in 04.2.2: voluntary individuality choice is BLOCKED when 24/24 owned (any source); no gold-die compensation for voluntary choice. Compensation is reserved only for mandatory guaranteed cosmetic bonus (e.g. Santa Gift), not implemented.
- FR-STAGE04-003 (04.2.1 wrong assumption, corrected in 04.2.2): 04.2.1 auto-opened guaranteed packs on chest grant. Approved spec requires grants to be saved to collection and opened later by normal interface. Fix in 04.2.2: promotion_pack / mystery_case ordinary / mystery_case embedded promotion pack create `pack_grants` only; no auto-open; opening remains via existing `openPackGrant`.
- FR-STAGE04-004 (fixed in 04.2.2): scout draft pool was formed from national cards without player collection choice and could be rerolled by re-entry semantics. Fix: server requires collection choice (club/national) before pool formation, stores pool once in offer, re-entry returns existing offer (no reroll/collection change).
- FR-STAGE04-005 (confirmed in 04.2.2): 23/24 simultaneous individuality requests - profile lock + ownership check; one gets last item, other receives CONFLICT and chest remains available for another choice.
- FR-STAGE04-006 (confirmed in 04.2.2): embedded promotion pack right preserved when both collections exhausted (resolve throws CONFLICT, chest remains pending_choice). Old promotion reward unavailable while mystery_case pending embedded choice (family lock + legacy claim marker).
- Residual (open): full Playwright/mobile/GPU/reduced-motion not run; individuality rarity mapping is PLACEHOLDER test-only (not product-confirmed); Scout draft pool uses active national/club card catalog adapter (server-only, no UI); live achievement sources/Santa/UI/Phase C/Stage 04.3 not started.


## Stage 04.2.3 (2026-12-16)

- **Closed (catalog/rules):** PLACEHOLDER rarity catalog и env-guard `WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG` убраны как рабочая зависимость; каталог 24 обычных предметов утверждён владельцем и зафиксирован в `winter-cosmetics-v1`.
- **Closed (family isolation):** ошибка каталога закрывает только `individuality_set` (без списания права и без отказа остальных пяти семейств).
- **Closed (mandatory bonus contract):** добавлена внутренняя операция `grantMandatoryCosmeticBonus` с идемпотентной квитанцией, gift binding, profile lock и 24/24 gold-die compensation в подтверждённый сезон; реальный <24 путь заблокирован до утверждённой policy весов.
- **Not a bug / intentionally not implemented:** живой Santa flow/даты/календарь/публичный action/Phase C UI/сцены — вне scope 04.2.3.


## Stage 04.3 documented forks / limits (not production bugs)
- [DOC] Late re-resolve after a direction/day award already exists does not upgrade the day winner (to avoid double-award/revoke). Full facts are used on first award pass; edge case requires owner decision only if observed.
- [DOC] If accumulative threshold was crossed while blocked by 38-day/day constraint, no guessed retro-award is issued after unblock without a fresh crossing event; progress remains capped. Needs owner confirmation if this case appears in real data.
- [DOC] Full-team collection mapping is best-effort by card templates (set+national_team_id or set+club_name); verify against product meaning of "complete team".
- [DOC] Lineup bonus live source is manual batch award path (real existing server operation). No automated bonus evaluator exists in repo.


## 2026-12-16 - Stage 04.3.1 schema/code discrepancy (not fixed outside scope)

- `lib/repo/achievements.ts::fullTeamRows` фильтрует по `c.team_name = ...`, но в текущей схеме `public.cards` нет колонки `team_name` (есть `club_name` / `national_team_id`). Это расходование кода старой ачивки «Полная команда» со схемой.
- Stage 04.3.1 не менял старую ачивку/награды; для нового учёта Triumph использован критерий по реальным полям схемы. Требуется отдельное решение владельца, трогать ли старую ачивку.

## Stage 04.3.2 (2026-12-16)

- **Fixed (code):** Old achievement `full_teams_completed` crashed/miscounted due to dependency on missing `cards.team_name`. Replaced with real-schema/stable-ID full-team calculation shared with Triumph collection II.
- **Fixed (code):** Pending Triumph day-awards for a past project game day could remain unfinalized when player had no other earned rights and no new event. Maintenance now finalizes safely past day-awards before queue advance and is reachable via existing cron/explicit maintenance endpoint.
- **Fixed (test isolation):** Existing queue integration subcase used non-deterministic UUID ordering for same-`earned_at` rights, causing occasional flake; replaced with deterministic sorted unique IDs per run (no assertion weakening).
- **Residual (open):** No automatic retry/recovery for Triumph achievement ingest after successful `rpc_resolve_matchday` when ingest fails (error logged only; matchday already resolved).
- **Residual (open):** New `/api/cron/triumph-maintenance` endpoint exists but is not wired to an external scheduler by this pass; only `expire-pending` best-effort hook is wired.

## Stage 04.3.3 (2026-12-17)

- **Fixed (code+migration):** Triumph achievement ingest could be lost when `rpc_resolve_matchday` committed but process failed before/inside ingest. Added atomic outbox job (`0038_triumph_matchday_ingest_jobs.sql`, RPC upsert in same tx) + bounded idempotent recovery in common maintenance before finalization/queue F.
- **Fixed (code):** Past game-day finalization used UTC(now-10h) cutoff (switched ~13:00 MSK), conflicting with project 09:00 MSK boundary. Replaced with project calendar `gameDateOf(now)`; added safety guard in finalization/ingest auto-finalize.
- **Residual (open):** No external scheduler configured for explicit maintenance endpoint; recovery depends on existing cron/maintenance invocations (bounded per run).
- **Residual (open):** `sync.ts` marks job done in a separate best-effort call after ingest tx commit (idempotent recovery covers crash window) — acceptable but not same-tx as ingest itself.

## Stage 04.4 (2026-12-17)

- FR-STAGE04-TACT-001 (fixed in 04.4): tactical items were inventory-only with no real apply path. Fix: server-flagged actions for cleanse/trip, auto-shield on forced backward move, second-chance pending window (10s, keep/reroll/timeout), limits, notifications/history, isolated integration tests.
- Residual (open): no prepared isolated Playwright stand for live UI clickthrough of inventory/second-chance; freeze runtime movement lock not implemented (only tactical-state handling/synthetic coverage); no external scheduler proof for expire-pending cron in production-like env; migration 0039 not applied to production.

## 2026-12-17 — Stage 04.5 local control point

- [OPEN][04.5] Missing server hooks for New Year tasks: `predictions_10`, `exact_2`, `steps_20` and automatic `secret_hunter` 8/8 foundation award are not wired to real event points. Current UI can show progress only for visits/tactics/packs.
- [OPEN][04.5] "Итоги 2026" personal story and organizer availability diagnostic (10 predictions / 2 exact / 5-of-6 feasible) are not implemented.
- [OPEN][04.4-gap] Four light tactical effects are only partially present (notification highlight / existing dice roll flows). Missing full map-level shield blink/disappear, removed-effect fade, and -1 badge on target token.
- [KNOWN] External cron schedule for `/api/cron/expire-pending` and `/api/cron/triumph-maintenance` not confirmed in repo (`vercel.json` empty). Endpoint-only evidence is insufficient.

## 2026-12-17 — Stage 04.5.1 v2 progress save (A1-A4 partial)

- [OPEN][A4][8/8] Все 8 зимних испытаний (grinch,snowman,gift,fan,passenger,magic,chimneySanta,manholeUltra) имеют серверные определения (`lib/game/winter-trials.ts`) и server-side credit (`lib/repo/winter-trial-progress.ts`), но игровые маршруты/входы в приложении найдены только в `app/winter-master-qa/*`; в `app/(game)` маршрутов испытаний нет. Достижимость 8/8 в обычной игре не подтверждена (QA-only поверхность). Hook NY2027 `secret_hunter` 7->8 подключён к server-side `creditVerifiedTrialWin`.
- [RISK][A3] `packs_3` и `tactics_2` hooks остаются best-effort (ошибка проглатывается) — возможна тихая потеря события при включённой кампании. `predictions_10`/`visits_5`/`curfew`/`exact_2`/`steps_20` записываются в tx, но для sync/exact и steps нужно подтвердить поведение при ошибке БД кампании.
- [OPEN][B1-B5] UI путь коллекции/подарка Санты, диагностика организатора, «Итоги 2026», 4 эффекта 04.4 — не реализованы.
- [OPEN][A6] Целевые PostgreSQL тесты A6 не написаны/не запускались.


## 2026-12-17 — Stage 04.5.2

- [P1] Бонус Santa Gift определялся по first-opened chest (не first-received). Исправлено: binding на `first_gift_chest_id`.
- [P1] `awardNewYearFoundation` не проверял env flag `WINTER_NEW_YEAR_2027_ENABLED` (проверял только DB config). Исправлено.
- [P1] `createSantaGiftChest` вставлял в несуществующую колонку `triumph_chests.details` и использовал ON CONFLICT не совпадающий с expression unique index. Исправлено + migration 0041.
- [P2] `grantMandatoryCosmeticBonus` блокировал runtime santa_gift bonus без selection policy. Исправлено безопасным default uniform policy.
- [P2] NY award внутри creditVerifiedTrialWin мог ломать tx при ошибке (без savepoint). Исправлено savepoint.
- [P3] P3.4: gift/fan/passenger/manholeUltra в normal map не имеют server trial begin/submit/confirm path (только decorative+discover). Не исправлялось (следующий этап).

## 2026-12-17 — Stage 04.5.3 A4 (fixed in working tree)

- Симптом/риск: при падении доставки сундука после факта 7->8 внешний savepoint вокруг award мог откатить и obligation secret_hunter вместе с попыткой доставки, оставляя право недоставленным без durable следа.
- Воспроизведение (модель): симулированная obligation row без chest_id + сбой доставки до фиксации.
- Исправление: obligation `new_year_campaign_foundations` фиксируется в основной tx; создание сундука/привязка first_gift выполняются в savepoint `ny2027_foundation_delivery`; при ошибке delivery возвращается `pendingDelivery` и obligation остаётся для идемпотентного recovery (`createObligationIfMissing=false` предотвращает ретро-выдачу).
- Проверка: `tests/integration/new-year-2027.postgres.test.ts` (recovery x2 = 1 gift; no retroaward for historical 8/8) PASS на `127.0.0.1:55459/footballrace_regression_s0432_fix1`.

## 2026-12-17 - Stage 04.5.3 B

- [fixed][B] gift-master.mjs re-export used export { default } from ... but runtime import produced a namespace-like object (default undefined for .start). Replaced with explicit default import/export. Same pattern applied to passenger/football master wrappers. Caught by PG proof script before commit.
- [open][B4] Manual browser smoke on ordinary winter map for gift/fan/passenger/manholeUltra not executed in this session (no interactive browser). Server handlers and build/typecheck pass.

## 2026-12-17 - Stage 04.6

- [fixed][A1] C2 cinema modules use bare `three` / `three/addons` specifiers; browser import failed without importmap. Fixed in public copy by adding `cinema/index.app.js` and patching 3 vendored files to relative imports. Original archive unchanged.
- [fixed][A1] `three.module.js` импортировал `./three.core.js`, но `three.core.js` отсутствовал в public-копии — добавлен из исходного архива C2.
- [fixed][stand] `scripts/stage046-acceptance-seed.mjs` падал на неверных именах таблиц (`mandatory_cosmetic_bonus_receipts`, `winter_cosmetic_ownership/profile_cosmetic_equipment`) и на отсутствующем `auth.users`/лишнем `created_at`/null `details` — исправлено под реальную схему, сид выполнен.
- [fixed][ui] Русские строки в `TriumphChestCinema.tsx` / `SantaGiftCollection.tsx` / `PromotionReward.tsx` были повреждены encoding-ом (mojibake) — переписаны корректным UTF-8.
- [fixed][blocker 04.6.1] Стенд 32396 отдавал голый HTML (CSS/JS 404). Причина: dev pid 20588 работал поверх `.next`, пересобранного production `npm run build`. Исправление: остановлен только pid 20588, удалён `.next`, dev перезапущен на 32396 с теми же env. Подтверждено Playwright+computed styles+скрины 1895x941/1920x1080 (login/map/collection).
- [fixed][ui] Убраны технические названия `WINTER_*` из пользовательского UI коллекции.
- [open][data] В acceptance DB `card_sets` есть (2), но `cards` = 0 (каталог карточек пуст). Для полной ручной проверки наград, завязанных на карточки/паки, может потребоваться загрузка каталога.
- [open][manual] Полная ручная браузерная приёмка владельцем не выполнена: 6 прямых повышений по карте, Santa, крестик/сохранение права, F5/reopen/pending, выбор каждого из 6 семейств до финальной выдачи, экипировка косметики в гардеробе после получения. Авто-smoke Playwright подтвердил только базовый путь (login->collection->open->cinema->skip->панель выбора 6 наград).

## 2026-12-17 - Stage 04.6.1-01 (workspace handoff)

- [fixed][export-copy] При smoke распакованной копии `/collection` падал client-side (`Cannot read properties of undefined (reading 'gold')` в `GameHud.firstAvailableTier`) из-за отсутствия `dice` в mock snapshot. Исправлено в export copy (`lib/visual-workspace/snapshot.ts`) и ZIP пересобран.
- [open][mock-scope] Visual-workspace mock не покрывает полный server-flow «открытие находки» на карте и не автоматизирует все подпункты S4 (80->81/прибытие/отложить/6 пар апгрейдов/Santa A/B/8 находок полный flow/медленный ответ/потерянный ответ/WebGL). Маршруты/компоненты присутствуют; реальные server-проверки — в основной репо/PG.

## BUG-04.6.1-01-panel-encoding (fixed)
- Симптом: после сборки export-copy панель Visual Workspace (`components/visual-workspace/ScenarioPanel.tsx`) содержала битую кодировку кириллицы (PowerShell Set-Content с here-string) -> Next.js build error `Expected ',', got ':'`, HTTP 500 на `/`.
- Обнаружено: smoke запуска из восстановленного архива (`_restore_test`, port 32399), 2026-12-17.
- Исправление: файл переписан UTF-8 (write tool) в export-copy, ZIP/части пересобраны, восстановленная копия пропатчена. Повторный запуск: HTTP 200.
- Остаток: предупреждение React `Received NaN for the \`children\` attribute` наблюдалось при smoke (не блокирует 200), источник не локализован в рамках 04.6.1-01 (без художественных/игровых правок).

## BUG-04.6.1-01-audit-contracts (fixed in export-copy patch)
- Симптом (по ревизии Шмакадека): mock export-copy возвращал не-контрактные формы (`open` без `state/receipt`, `select/confirm` без `state/receipt/pending`, `receipt` с лишними/не теми полями), `pending` для scout draft отсутствовал/не совпадал по форме (`options[].playerName/cardId` ожидались контрактом), option shape не совпадал с `listTriumphChestFamilyOptions`.
- Симптом: `scenario.ts`/`snapshot.ts` содержали битую кодировку (моджибейк), snapshot не давал контрактный `winterBoard` (chapter 2) и `isPlayer`.
- Симптом: `SHA256SUMS.txt` включал сам себя и имел 9 расхождений.
- Причина расхождений SHA-256: manifest был сгенерирован ранее и затем файлы export-copy были изменены (actions + 3 visual-workspace + README/SCENARIOS/MISSING_MATERIALS) без пересчёта manifest; плюс self-reference.
- Исправление: переписаны `lib/visual-workspace/{scenario,snapshot,triumph-mock}.ts`, скорректирован VW-guard в `lib/actions/triumph-chests.ts` (передача collection), обновлены docs; сгенерирован корректный SHA256SUMS без self; собран маленький ZIP-патч. Визуальные компоненты не трогались.
- Проверка: `npx tsc --noEmit -p tsconfig.json` в восстановленной копии после применения патча — наши файлы без ошибок (остались 3 pre-existing ошибки в tests/unit/winter-approved-art.test.ts, не в зоне патча). Smoke: `node visual-workspace/start.mjs --scenario upgrade-1-4 --port 32401` -> HTTP 200 `/`.

## BUG-0461-03-UI-ENCODING (проверено, ложная тревога)
- Симптом: подозрение на большое число изменённых строк в 4 UI-компонентах пасхалок.
- Факт (2026-12-18): `git diff --stat` показывает 4 файла, +9/-7 строк; diff — только замена generic ошибки на показ `error.message` сервера (P1). Массового форматирования/перекодировки/изменения художественной реализации нет.
- Статус: закрыто (ложная тревога/подтверждено).


## 2026-12-20 — 047.2 Audio Balance: голоса персонажей слишком тихие
- Симптом: голоса персонажей слишком тихие даже при увеличении общей громкости.
- Причина: фиксированное ослабление голоса пасхалок в shared-host аудиопути (мимо пользовательских ползунков) + тихие/неровные исходники (-31..-17 LUFS) + не подключён ducking музыки во время реплик пасхалок; для resident speech отсутствовал ducking.
- Исправление (вариант C): 2-pass loudnorm нормализация 27 голосовых реплик (-16 LUFS ориентир, TP <= -1.5 dBTP, длительность сохранена) + кодовый фикс gain/ducking. Оригиналы в `_ops/audio_backup_0472_originals/`.
- Статус: исправлено в hotfix/047-2-audio-balance (d777c2a base), без деплоя; требуется прослушивание в игре.

## HOTFIX 047.3 — P0 Match & Prediction Synchronization (2026-12-20)

- **Симптом (prod):** карточка матча показывает «Депортиво — Реал Мадрид», тексты вопросов — «Сельта — Атлетико Мадрид», варианты ответов — «Депортиво — Реал Мадрид». Наблюдалась постоянная смена расположения прогнозов.
- **Первопричина 1 (data corruption path):** `lib/repo/sync.ts` fuzzy-dedup выбирал canonical матч по суммарному score имён команд (`teamScore(home)+teamScore(away)`), допуская одно-стороннее совпадение токена (например общий «Madrid»). При score 0+1 и близком kickoff матч мог быть ошибочно привязан к чужому canonical матчу.
- **Первопричина 2:** при привязке к существующему canonical-матчу sync перезаписывал canonical строку `matches` входящими именами/данными (`shouldOverwriteCanonical`), а refresh вопросов использовал имена входящего матча, даже когда canonical был защищён (sstats) и не должен был переписываться. Это создавало рассинхрон: строка матча = одна команда, prompt вопросов = другая.
- **Почему проявилось после переноса Render:** изменение контура/расписания sync (возможные параллельные вызовы старый+новый cron, другой режим) увеличило вероятность прогона дедупа на конфликтных матчах. Точная конфигурация Render вне репозитория; риск параллельных cron подтверждён отсутствием lock в cron-роутах.
- **Исправление:** fuzzy-dedup требует совпадение ОБЕИХ сторон (`homeScore>0 && awayScore>0`) и минимальный суммарный score >=22; refresh/generation вопросов использует имена фактической целевой строки матча (для не-перезаписанного canonical — его собственные имена), а при расхождении имён для не-перезаписанного canonical мутация вопросов пропускается с ошибкой в отчёте sync.
- **Масштаб данных (prod read-only audit, 2026-12-20):** подтверждены 3 повреждённых вопроса (не 133, где 130 — ложноположительные alias-варианты имён). Затронуты 2 матчдэя (оба closed), 2 матча, 19 ответов игроков (все resolved), 9 score_events `prediction_hit` (90 очков суммарно), 26 записей dice на эти матчдэи (начисления матчдня). Подтверждённые кейсы:
  1. matchday `c98e1388` (2026-12-19, closed), match `de93f756` (Манчестер Сити vs Халл Сити, sstats 1557524, FT 2-1), question `1d77e7c8` (possession_more, resolved). Prompt/options показывали «Борнмут или Ковентри Сити», correct=home. 7 ответов, все correct, 7 score_events по 10 очков.
  2. matchday `4ed7df31` (2026-12-09, closed), match `53d76340` (Арсенал vs Реал Мадрид, sstats 1635610, FT 2-4), question `0889f027` (possession_more, resolved). Prompt/options «ПСВ или Атлетико Мадрид», correct=home. 6 ответов, 1 correct, 1 score_event 10 очков.
  3. Тот же матчдэй/матч, question `a02d42bf` (corners_more, resolved). Prompt/options «ПСВ или Атлетико Мадрид», correct=home. 6 ответов, 1 correct, 1 score_event 10 очков.
- **Дополнительно:** reported screenshot-кейс (Депортиво/Реал в шапке, Сельта/Атлетико в тексте) в текущем DB выглядит самовосстановленным последующим sync (строка матча/вопросы сейчас согласованы), но окно transient corruption было реальным.
- **Риск начислений:** вопросы закрыты/разрешены по фактическим данным привязанного матча, но игроки видели/отвечали на чужой текст вопроса. Очки уже начислены (90). Dice начислены на уровне матчдэя (влияние опосредованное; требует пересчёта при изменении correct/score).
- **Статус:** hotfix усилен в коде; SQL-ремедиация НЕ выполнялась. Нужны решения владельца по ремедиации и по историческим очкам/dice.


## HOTFIX 047.6 (2026-12-22) — Снеговик: незасчитанное прохождение (P0)

- Статус: кодовая причина подтверждена; prod-данные не проверены (нет доступа к prod DB/логам Render).
- Симптом (жалоба): мини-игра Снеговик успешно пройдена, но прохождение не засчиталось.
- Кодовая первопричина (shared flow, все 8 зимних испытаний): `beginTrialAttempt` распознавал только active-попытку / запись в `winter_trial_wins` / последние lost-expired для кулдауна. Если попытка уже была в статусе `won` в `winter_trial_attempts`, но соответствующая запись в `winter_trial_wins` отсутствовала (прерванный/ошибочный кредит), begin не возвращал completed и создавал новую попытку. Игроку выглядело как «не засчитано».
- Доп. риск: `creditVerifiedTrialWin` возвращал пустой результат при уже существующей win-строке без сверки прогресса; теперь при существующей win-строке выполняется идемпотентная сверка прогресса/награды.
- Связь с HOTFIX 047.5: 047.5 менял механику Снеговика (клиент/действия/движок), но не менял `attempt.ts`/`winter-trial-progress.ts`. Дефект общий; Снеговик мог проявиться как частый кейс после 047.5.
- Фикс (минимальный): repair orphaned won attempt в `beginTrialAttempt` и `updateAttempt`; идемпотентный reconcile в `creditVerifiedTrialWin`. Без изменения наград/баланса/сложности.
- Затронутые игроки: неизвестно (нужен read-only SQL аудит). Корректировка prod данных НЕ выполнялась.
- Read-only SQL для аудита (выполнять владельцем в prod READ ONLY):
  1) Победы без кредита:
     SELECT a.profile_id, p.nickname, a.trial_id, a.id AS attempt_id, a.finished_at, a.status
     FROM winter_trial_attempts a
     LEFT JOIN winter_trial_wins w ON w.profile_id=a.profile_id AND w.trial_id=a.trial_id
     LEFT JOIN profiles p ON p.id=a.profile_id
     WHERE a.status='won' AND w.profile_id IS NULL
     ORDER BY a.finished_at DESC;
  2) Все победы Снеговика:
     SELECT a.profile_id, p.nickname, a.id, a.finished_at, a.status, w.won_at
     FROM winter_trial_attempts a
     LEFT JOIN winter_trial_wins w ON w.profile_id=a.profile_id AND w.trial_id=a.trial_id
     LEFT JOIN profiles p ON p.id=a.profile_id
     WHERE a.trial_id='snowman' AND a.status='won'
     ORDER BY a.finished_at DESC;
  3) Прогресс 8/8:
     SELECT w.profile_id, p.nickname, COUNT(*) AS wins, array_agg(w.trial_id ORDER BY w.won_at) AS trials
     FROM winter_trial_wins w LEFT JOIN profiles p ON p.id=w.profile_id
     GROUP BY w.profile_id, p.nickname HAVING COUNT(*)>=7 ORDER BY wins DESC;
- Безопасный план восстановления (после подтверждения владельца): задеплоить фикс; затем для каждого подтверждённого orphaned won (из запроса 1) выполнить идемпотентное восстановление через серверный путь (открытие испытания игроком) ИЛИ вручную в транзакции READ WRITE только после согласования: вставить в winter_trial_wins из won attempt (ON CONFLICT DO NOTHING), пересчитать achievement_progress/secret_hunter и проверить santa foundation idempotently. Не выдавать дубли наград; не создавать прохождения без won-attempt.


## HOTFIX 047.6.1 (2026-12-22) — hardening

- Усилена атомарность: попытка->won и вставка winter_trial_wins выполняются одной SQL CTE в одной транзакции; прогресс/аура сверяются в той же транзакции.
- NY2027 foundation (подарок Санты) выдаётся только при новой подтверждённой вставке win (защита от retroaward старых 8/8). Сверка прогресса/ауры при существующей win-строке остаётся идемпотентной.
- Добавлен reconcileWinterTrialProgress для случая "win row есть, progress отсутствует" (repair на begin).
- Integration PG proof на реальном локальном PostgreSQL 18.6 (изоляция БД footballrace_regression_hotfix0476): 6/6 PASS + orphan repair 1/1 PASS.
- Audit SQL уточнён под реальную схему (без season_id в trial tables; COUNT DISTINCT trial_id; lifetime season_id NULL для Secret Hunter).


## HOTFIX 047.6.2 (2026-12-23) - Magic symbol visibility
- Trial: `magic` ("Сердце города", winter trial). Симптом: периодически не отображается один подсвечиваемый символ во время демонстрации.
- Первопричина (кодовая): серверная state machine раскрывает символ только в фазе `show` текущего `shown`; клиент опрашивал сервер только по одному edge-таймеру (deadline+35ms) и на visibilitychange. При задержке таймера (background throttling/джанк/нагрузка), задержке ответа или возврате вкладки сервер мог пройти окно show, а клиент получить уже gap/следующий show/input без рендера пропущенного символа. Дополнительно при приходе show уже после deadline клиент сразу рисовал gap (терял символ). Движок не генерирует одинаковые символы подряд (adjacent duplicate невозможен), но любой пропущенный reveal выглядел как "символ не показался".
- Исправление (минимальное, без изменения правил/интервалов): частый resync demo-фаз (250ms + edge + немедленный resync на возврат вкладки), безопасный hold при позднем приходе show (не дропать reveal), ledger фактически показанных индексов + детектор пропуска, при техническом пропуске — остановка с сообщением о прерванной демонстрации (без ввода/без ложного завершения). QA-диагностика только в изолированном режиме `?magicQa=1`/localStorage.
- Проверки: unit 100 seeds (no adjacent dup; все 18 reveal наблюдаемы при edge+250ms polling) PASS; targeted trial tests PASS; tsc PASS; production build PASS (E:). Browser DOM/visibility проверка: 18/18 показов видимы, повтор символа после gap видим.


## HOTFIX 047.6.3 (2026-12-23) - Magic final release gate
- Polling 250мс (047.6.2): проверено на race/queue — `inflight` исключает параллельные запросы, stale ответы отбрасываются по ticket/liveRef, после close опрос останавливается (request++/liveRef=false + cleanup). Успешный real e2e: 56 ok / 0 fail server actions.
- Техническое прерывание демо: при tab hidden + jank + сетевой задержке recovery сработал без пропуска символов (0 missed) и без поражения/кулдауна/потери попытки; победа засчитана. Last-resort missed-reveal путь переведён в некарательное уведомление+sync (без forced loss).
- QA-диагностика: доступ только на защищённом `/winter-master-qa/*` (winterPresentationEnabled fail-closed); URL/localStorage-триггеры убраны.
- Реальный e2e (Next/React UI + server actions + DB): 3 кольца 4/6/8, 18/18 показов, 18/18 вводов, ПОБЕДА, PostgreSQL win подтверждён (`winter_trial_wins.magic`, attempt `d350d941...`, won). Скрин: `C:\Users\shahm\.cache\opencode\browser-exports\c0901e4ed777560204ed18111bfba0ff29bec267bc964e3b0365325e86ea1332\faaf14d8-d45d-4016-b970-995c4690da3b\0\screenshot.png`.
- QA-инфра (protected, fail-closed): `getViewer()` local QA bypass by `FOOTBALLRACE_QA_PROFILE_ID` only under `winterPresentationEnabled()`; guarded page `app/winter-master-qa/magic-live/*`.


## RELEASE 047.6 (2026-12-23) - clean release commit prep
- Чистый релизный коммит собран от `f634ac1` (ветка `release/047.6`) без QA bypass `lib/auth/session.ts` и без `app/winter-master-qa/magic-live/*`.
- Реальный missed-reveal (фактический пропуск символа): подтверждён на изолированном стенде с принудительной сетевой задержкой — символы пропущены, попытка аннулирована как технически повреждённая demo-попытка (без кулдауна/поражения/награды), UI показал безопасное сообщение и «Начать снова», новая попытка создана и запущена; записей в `winter_trial_wins` нет. Сценарий 0 missed не используется как доказательство этого случая.
- Production/push/deploy не выполнялись.

## HOTFIX 047.7 (2026-12-23) — Кубок Турции не виден в составах
- Симптом: матч «Галатасарай — Muş Sport Klübü» (Кубок Турции, 23.12, 20:30 МСК) виден в прогнозах, но отсутствует в составах у владельца подходящей клубной карточки Галатасарая.
- Статус: fixed in code (hotfix/0477-lineup-eligibility, не задеплоено).
- Первопричина: на production HEAD внутренние кубки (в т.ч. Türkiye Kupası / TRC) отсутствуют в списке клубных соревнований; проверка допуска клубной карточки считает такой матч не клубным и отклоняет карточку. Страница составов дополнительно скрывает матч, если у пользователя нет ни одной допустимой карточки.
- Фикс: добавлены внутренние кубки в список клубных соревнований + защитный fallback: клубная карточка допускается на ненародном матче при фактическом совпадении клуба (для неизвестных/ручных кодов). Sync: разрешена привязка tracked-club матча с неизвестным соперником.
- Риск остатка: фактический league_code матча в prod БД не подтверждён SQL (нет доступа); fallback покрывает ненародные нестандартные коды.
- Перенос в B12: обязательно перенести коммит/изменения в Competitive Balance 2.0 checkpoint B12 перед выпуском.

## HOTFIX 047.8 (2026-12-23) — 8/8 winter trials: missing Santa chest / personalization bonus recovery
- Симптом: игрок прошёл 8 зимних испытаний, получил достижение, финальную сцену и новогоднюю ауру, но не получил сундук Санты и бонус персонализации.
- Статус: fixed in code (hotfix/0478-winter-reward-recovery, не задеплоено, prod DB не менялась).
- Первопричина: HOTFIX 047.6 в `finalizeWonAttemptAtomically()` вставляет win row в CTE до вызова `creditVerifiedTrialWin()`. `creditVerifiedTrialWin()` выдавал Santa foundation только если сам вставил win row (`isNewWinTransition`). Поэтому на атомарном 047.6 пути 8/8: win+аура записывались, а Santa foundation/chest пропускались. Reconcile/aura-path не восстанавливали сундук.
- Фикс: `creditVerifiedTrialWin` выдаёт/доделывает Santa foundation для любой подтверждённой выигранной попытки при progress>=8 (идемпотентно). Добавлен `ensureSecretHunterSantaReward()`; `reconcileWinterTrialProgress()` теперь также доделывает Santa для 8/8. `getMyWinterTrialProgressAction()` self-heal при pending/missing Santa на 8/8.
- Восстановление: self-heal после деплоя при открытии прогресса/повторном входе в испытания; подготовлен `scripts/recover-winter-8of8-rewards.ts --dry-run/--apply` для массового идемпотентного восстановления (только с разрешения владельца).
- Дубликаты: нет (idempotent foundation/chest/receipt).
- Перенос в B12: обязательно.
ART-11.1 • Базовые четыре FAIL и два дополнительных исходных сбоя воспроизведены, см. docs/art-11.1/RELEASE.md. Интеграционный ENOENT устранён переносом поставленного SQL отката.

## ART-12 • Доступ к наградам

P0: «Набор скаута» от ART-12 отображался в «Коллекции» как сундук и требовал сцену сундука. Исправлен локально прямым входом в штатные досье. [Проверки](art-12/REWARD_ACCESS.md).

Граница действующей тактической очереди: после 24 часов при заполненных слотах возможна отметка доставки без помещения предмета в инвентарь. Зафиксировано по факту чтения действующего обработчика; правила очереди не менялись.
