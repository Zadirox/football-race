# Winter Capital - Implementation Status (Stage 04.2.2 local control)

Date: 2026-12-16
Branch: `codex/winter-final`
Checkpoint base before 04.2.1: `32e198056e9da52dcc69138abeaff11152438078` (Stage 04.2)

## Delivered
- Stage 04.1 closure proof: fresh disposable DB migration chain to 0034 applied on isolated 127.0.0.1:55459; 0032 sanity checks; existing 04.1 integration rerun on fresh DB; rollback+retry covered.
- Stage 04.2 server core for all 6 Triumph Chest families behind `WINTER_TRIUMPH_CHESTS_ENABLED=false`.
- Migrations: `0033_triumph_chest_pack_support.sql`, `0034_tactical_pending_queue.sql`.
- Queue advancement path (0.3): transactional profile-locked F-queue advancement with idempotent rerun and two-worker race proof.
- Stage 04.2.1 (valid parts kept): racer_pack source-agnostic for any chest source_kind (promotion legacy barrier preserved for promotion only); tx-safe openPackGrant refactor.
- Stage 04.2.2 corrections:
  - Individuality 24/24 voluntary choice BLOCKED for any source; no gold-die compensation for voluntary choice (compensation reserved only for mandatory guaranteed cosmetic bonus, e.g. Santa Gift - not implemented).
  - 23/24 race: one request gets last item, other gets CONFLICT and chest remains available for another reward.
  - Packs from chest rewards are NOT auto-opened: promotion_pack, mystery_case ordinary, mystery_case embedded promotion pack create `pack_grants` only; opening later via normal `openPackGrant`.
  - Embedded promotion pack right preserved when both collections exhausted (pending_choice preserved, CONFLICT on resolve).
  - Old promotion reward unavailable while mystery_case waits for embedded reward.
  - Scout draft server-only: collection choice required before pool formation; pool saved once; re-entry/refresh/repeat no reroll/collection change.
  - PLACEHOLDER rarity catalog guarded as test-only in `assertTriumphChestConfig()`.

## Not delivered (explicit)
- Public UI/issuance wiring, Phase C, art/copy, live achievement source wiring, Santa, shop/crafting/news/badge effects.
- Real-product individuality rarity catalog confirmation (IDs/names exist; rarity mapping placeholder/test-only).
- Stage 04.3.
- Production apply/push/deploy.
- Full Playwright/mobile/GPU/reduced-motion regression.

## Evidence
- typecheck PASS
- build PASS
- vitest targeted PASS: 7 files / 17 tests on `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh`
- see `docs/winter-capital/STAGE_04_HANDOFF.md`, `docs/EVIDENCE_INDEX.md`, `docs/BUG_REGISTER.md`

## Stage 04.2.3 — approved cosmetic catalog + mandatory bonus contract (local)

- Approved 24 ordinary cosmetic items (ID/RU name/rarity) fixed in versioned catalog `winter-cosmetics-v1` (`lib/game/winter-cosmetic-catalog.ts`). No ID/asset conflicts with `winter-equipment-contract`.
- PLACEHOLDER catalog/env-guard removed as runtime dependency. Catalog validation error closes only `individuality_set` family.
- Internal mandatory cosmetic bonus operation added (`grantMandatoryCosmeticBonus`, server-side only): gift-bound trusted source, idempotent receipt key, profile lock, 24/24 => exactly 1 gold die to confirmed season (no season context => right preserved), <24 => cosmetic only via explicit test policy (real path unavailable until approved weights/policy).
- Additive migration `0035_mandatory_cosmetic_bonus_receipts.sql` applied to isolated local test DB only.
- UI cosmetic labels synced to approved RU names (no new UI/VFX/scenes/models).
- Audit completed for item-show paths (CaptainLocker / winter-identity / winter-cosmetics / confirmedCosmeticId / repeat screens) — no implementation.
- Checks: typecheck PASS, build PASS, targeted vitest PASS (8 files, 21 tests) on isolated fresh DB `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh` (fixture + migrations to 0035).
- Still not done: live Santa flow/calendar/badge/real source binding/public action, Phase C opening/item reveal UI, achievement scanning/backfill, store/craft, Stage 04.3, push/deploy/prod.


## Stage 04.3 - server-side achievement accounting (local, flag off)

- Added additive migration `0036_triumph_achievement_accounting.sql` (launch boundary, progress, events, day awards; RLS on; service_role only). Applied only to isolated local test DB `footballrace_regression_s041fresh`.
- Added server accounting engine: `lib/game/triumph-achievements.ts`, `lib/repo/triumph-achievements.ts`.
- Real server hooks (gated by `WINTER_TRIUMPH_CHESTS_ENABLED` + launch boundary): matchday resolve/re-resolve in `lib/repo/sync.ts`; real pack card receipt in `lib/repo/cards.ts`; scout draft confirmed receipt in `lib/repo/triumph-chests.ts`; manual batch lineup bonus award in `lib/repo/admin-tools.ts`.
- Queue handoff reuses existing `advanceEarnedTriumphQueueForProfile` / planner. Added callable server operation `advanceDueTriumphChestQueues` (no cron) for due earned rights without new achievement.
- Mandatory example verified on synthetic PostgreSQL: two exact scores on two consecutive days => 1 accuracy right (I) and progress 4/15.
- Not enabled: flag default false, no launch boundary set, no UI/Santa live flow/Phase C/Stage 04.4, no production apply/push/deploy.


## Stage 04.3.1 v2 - achievement accounting clarifications (local, flag off)

- Реализованы решения А/Б (v2) и независимые исправления same-day priority finalization.
- Миграция `0037_triumph_day_award_finalize.sql` применена только к `footballrace_regression_s041fresh`.
- Код: `lib/repo/triumph-achievements.ts`, `lib/repo/cards.ts`, `lib/repo/triumph-chests.ts`; тесты: `tests/integration/triumph-achievements.postgres.test.ts`, `tests/integration/triumph-full-team.postgres.test.ts`.
- Проверки: typecheck PASS, build PASS, целевые vitest PASS (см. WORKING_STATE/EVIDENCE_INDEX).
- Не включено: flag default false, launch boundary не ставился, нет UI/prod/push/deploy/Stage 04.4.

## Stage 04.3.2 — full-team metric fix + day finalization maintenance (local)

- Status: local code+tests done on `codex/winter-final`; flag off (`WINTER_TRIUMPH_CHESTS_ENABLED=false`); no launch boundary set; no prod/push/deploy.
- Fixed old achievement `full_teams_completed`: removed dependency on missing `cards.team_name`; uses real schema + stable IDs and shared full-team calculator (`lib/repo/full-team.ts`).
- Shared full-team criterion now used by both old achievement metric and Triumph collection chest II. Historical complete teams count in old metric; chest only on first legal incomplete->complete transition after boundary.
- `advanceDueTriumphChestQueues` now finalizes pending day-awards for safely past project game days before queue advance (conservative `now-10h` UTC cutoff). Wired best-effort into existing `expire-pending` cron; explicit internal endpoint `app/api/cron/triumph-maintenance` added (external scheduler not configured).
- Evidence: typecheck PASS; build PASS; clean local DB `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1` (fixture + migrations to 0037) — two repeated joint Vitest runs (3 files: triumph-achievements/full-team/chest-queue) PASS on same DB without manual cleanup.
- Residual: no automatic retry/recovery for triumph achievement ingest after successful `rpc_resolve_matchday` but failed ingest (logged only). New maintenance endpoint not scheduled externally.

## Stage 04.3.3 — matchday ingest recovery + MSK game-day boundary (local)

- Status: local code+migration+tests done on `codex/winter-final`; flag off (`WINTER_TRIUMPH_CHESTS_ENABLED=false`); no launch boundary set; no prod/push/deploy.
- Added additive migration `0038_triumph_matchday_ingest_jobs.sql`: outbox table + `rpc_resolve_matchday` replacement that atomically upserts pending ingest job in same transaction as result fixation.
- Added `recoverPendingTriumphMatchdayIngests()` (bounded, idempotent, matchday/job scan only) and wired into `advanceDueTriumphChestQueues()` before day finalization and F-queue (both maintenance paths). `sync.ts` marks job done/failed after ingest attempt.
- Finalization guard: matchday-driven directions blocked while pending/failed ingest job exists for same season/game day; collection independent; current matchday excluded inside ingest auto-finalize.
- Calendar fix: removed UTC(now-10h) shortcut; uses project `gameDateOf(now)` (Europe/Moscow, 09:00 MSK) in queue maintenance, finalization guard, and ingest auto-finalize.
- Evidence: typecheck PASS; build PASS; clean local DB `footballrace_regression_s0432_fix1` (migrations to 0038) — two repeated joint Vitest runs (triumph-achievements/full-team/chest-queue) PASS on same DB without manual cleanup (3 files, 5 tests).
- Residual: no external scheduler; no prod migration; recovery is bounded (default 50 jobs/run).

## Stage 04.4 — tactical item application (local, flag off)

- Status: code+migration+tests+docs done locally; `WINTER_TACTICALS_ENABLED=false` by default; migration 0039 applied only to isolated local test DB; no production apply/push/deploy.
- Implemented: cleanse/trip/second-chance/auto-shield server actions and engine integration, manual limits (2/24h + 1 between completed rolls), open-second-chance guard, pending expiry timeout=keep, notifications/history, minimal UI wiring in existing map inventory/HUD.
- Not done: Stage 04.5, public chest issuance, Santa live flow, freeze-runtime movement lock, production migration/scheduler proof, Playwright on isolated stand.

## Stage 04.5 — New Year 2027 campaign (local control point, 2026-12-17)

- Status: PARTIAL (server core + migration + minimal UI + targeted checks). Not production-enabled.
- Commits: `d9b8ff6` (04.4), `b3e43cd` (04.4 gap closure), Stage 04.5 commit pending in this pass.
- Migration: `0040_new_year_2027_campaign.sql` applied on isolated test DB `footballrace_regression_s0432_fix1` only.
- Feature flag: `WINTER_NEW_YEAR_2027_ENABLED=false` by default.
- Implemented: santa_gift chest type (Master II, outside F queue), campaign tables/config, visit/curfew foundation, task event idempotent recording, first-gift mandatory bonus hook before options, profile campaign panel + greeting, tactics/packs hooks.
- Missing: predictions_10/exact_2/steps_20 hooks, secret_hunter 8/8 auto-award hook and full 8/8 source audit, "Итоги 2026" UI, organizer availability diagnostic UI, full 04.4 visual FX set, targeted PostgreSQL tests for race/idempotency/4-5-6.
- Checks: typecheck PASS, build PASS, `tests/unit/new-year-2027.test.ts` PASS (3).

## Stage 04.5.1 v2 (2026-12-17)

- A1: visit tracker перенесён в `app/(game)/layout.tsx` (server action, серверное время/профиль). Значок curfew — через achievement catalog.
- A2: подключены predictions_10 (game submit, insert-only), exact_2 (sync ingest из resolved predictions), steps_20 (moveAndResolve forward delta), visits_5/packs_3/tactics_2 усилены (без silent swallow).
- A4: server hook 7->8 в `creditVerifiedTrialWin`; маршруты 8 испытаний в обычной игре не подтверждены (QA-only поверхность).
- A5: bonus first-opened semantics, explicit open only (not list/get/options-list), idempotent source key.
- A6: добавлен `tests/integration/new-year-2027.postgres.test.ts`; запуск не выполнен (ECONNREFUSED 127.0.0.1:55459).
- B1: `components/new-year/SantaGiftCollection.tsx` + секция в `/collection` (open/options/select/receipt/draft/case collection). Флаги: `WINTER_TRIUMPH_CHESTS_ENABLED=true` для открытия/выбора.
- B2: панель кампании обновлена (даты последнего зачёта, итог 5/5, безопасный показ поздравления, кнопка письма/диагностики).
- B3: `getNewYearOrganizerDiagnostics` + admin-only action + панель диагностики (5/6 sources, 8/8 availability facts).
- B4: `/new-year-2026` (только подтверждённые данные 2026 МСК, недоступные метрики скрыты, пустой профиль — поздравление).
- B5: частично — reroll replay spin в GameHud; остальные 3 визуальных эффекта 04.4 требуют ручной доработки/подтверждения.


## Stage 04.5.2 (2026-12-17)

- P1: PG 127.0.0.1:55459 восстановлен штатным pg_ctl start (только PG). Проверены адрес/порт/current_database/data_directory/таблицы 0040.
- P2: бонус santa_gift привязан к first RECEIVED gift (`first_gift_chest_id`), не к first open. PG: reverse open (B первым, A позже) => бонус только у A.
- P2: default selection policy для santa_gift_bonus в runtime (не блокирует bonus). 24/24 path в коде есть (gold die + confirmed season guard) — отдельный PG не выполнен.
- P3.2: `getHolidayWeekStartBlockReason` + блок award `holiday_week` при <5 заведомо доступных источниках. PG direct call подтверждён.
- P3.3: env flag respected in `awardNewYearFoundation`; savepoint вокруг NY award в trial progress. PG: old 8/8 без ретронаграды; 8/8 переход даёт 1 chest.
- P4/B5: `TacticalFxLayer` + CSS + dispatch (shield notif/cleanse disappear/trip confirmed). Без визуального smoke.
- P3.4 audit: normal-map server path есть для grinch/snowman/magic/chimneySanta; gift/fan/passenger/manholeUltra — decorative+discover only, нет server begin/submit/confirm-win (обрыв).
- Migration 0041_triumph_chests_details.sql применена на isolated DB.

## Stage 04.5.3 (2026-12-17, A готов к commit)

- A1: `santa_gift_bonus` использует канонический level II (Master) weighted selector 40/36/19/5 из `TRIUMPH_CHEST_CONFIG`; `test_uniform` запрещён для santa_gift_bonus; test_fixture default сохранён. Добавлены детерминированные helper-функции выбора.
- A2: подтверждены привязка к first received gift, reverse open, list/get без бонуса, прямой select без обхода, чужой профиль отклоняется, конкурентные открытия не дают второй бонус. Существующие PG-кейсы 22/24/23/24/24/24 и race/idempotency проходят.
- A3: holiday_week 4/6->5/6->6/6 подтверждён реальными repo-операциями (`recordNewYearStepsProgress`, `recordNewYearVisit`) с 0->1->1; noop/вне окна не двигают; старт holiday_week блокируется фактическим server award вызовом при недоступных источниках.
- A4: durable obligation secret_hunter фиксируется в main tx; доставка сундука в savepoint; сбой доставки оставляет obligation для идемпотентного recovery (2 вызова = 1 подарок). Историческое 8/8 до enable не создаёт obligation при recovery-only.
- Проверки: typecheck PASS; unit PASS (selector + new-year-2027); PG PASS new-year-2027 (2) + triumph-chests-issuance (2) на `127.0.0.1:55459/footballrace_regression_s0432_fix1`.
- Не сделано в A: heavy end-to-end exact_2 recovery fixture при отключённой Triumph-очереди (кодовое доказательство есть), ручной UI smoke.
- B (gift/fan/passenger/manholeUltra normal-map server path + 8/8) не начат.

## Stage 04.5.3 B (2026-12-17, local code + server proof)

- Implemented server-authoritative attempt engines/actions for gift, an, passenger, manholeUltra (begin/play/cooldown/discovery reuse). Real win credit path remains ctOnTrialAttempt -> creditVerifiedTrialWin.
- Wired normal winter map flow: decorative master scene -> training/real attempt -> result/review -> return (WinterEggsLayer + MasterModuleTrial).
- Proof (isolated PG): fan real handler credited 8th win after 7 synthetic confirmed wins (win row matched attempt id, progress 8); second call did not double-credit. Gift real handler: repeat begin returned same attempt; loss produced cooldown with vailableAt.
- Checks: 	ests/unit/winter-trial-engines-b.test.ts PASS (4), 
pm run typecheck PASS, 
pm run build PASS.
- Not proven in this session: manual browser smoke on ordinary map for all 4 UI paths.

## Stage 04.6 (2026-12-17, local code + isolated acceptance stand)

- C2 интегрирован в `public/triumph-cinema/` (runtime+LICENSE, очищен; `index.app.js` для браузера; патч 3 vendored import-путей; `three.core.js` восстановлен).
- Реальный поток: коллекция (`SantaGiftCollection`) + повышение на карте (`PromotionReward` при `WINTER_TRIUMPH_CHESTS_ENABLED`) -> server actions -> C2 -> `TriumphChestChoicePanel` (6 наград) -> серверная выдача/квитанция. Legacy promotion `racer_pack` сохранён при выключенном флаге.
- Крестик закрывает сцену с сохранением права; «Пропустить» ведёт к выбору награды.
- Проверки: typecheck PASS; build PASS; unit 14 PASS (3 файла); PG 8 PASS (5 файлов, regression 55459). Playwright smoke (msedge headless): login -> collection -> open -> cinema -> skip -> выбор 6 наград виден.
- Стенд: app http://127.0.0.1:32396, DB `footballrace_stage046_acceptance` (127.0.0.1:55459, 41 миграция), auth 32390/32391 (stage03 vars), сид `scripts/stage046-acceptance-seed.mjs`. C2 demo http://127.0.0.1:8764/demo/.
- Не подтверждено ручной приёмкой владельца: все 4 уровня/6 прямых повышений по карте, Santa, X/сохранение права, F5/reopen/pending, выбор каждого из 6 семейств до финальной выдачи, экипировка косметики после получения.


## 04.6.1-01 — Workspace handoff (visual developer)

- Статус: пакет подготовлен (partial по S4/S5 mock coverage).
- База: `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tag `stage04.6.1-01-base`).
- ZIP: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace.zip` (SHA256 `72dba67ec2d1447ac913a7e909e494bba4bb5a4d9d1488cb9325038e275fb7bf`).
- Подтверждено: export build PASS; unpacked copy smoke (Windows, Playwright+Edge) — карта, I->IV до результата, history/replay. Ограничения: open discovery full server-flow и часть S4 не автоматизированы mock.

## 04.6.1-01 (2026-12-17) — пакет для Шмакадека (доработка D1-D5)
- Статус: готово к передаче (с зафиксированным ограничением Linux-run).
- D1: mock-сценарии S4 покрыты (уровни I-IV, 6 превращений, 6 наград, 80->81/отложенное открытие, Санта A/B+бонус+8/8, 8 пасхалок, slow/error response, history/pending-draft).
- D2: `npm ci` PASS (Windows, восстановленная копия). Linux-run не выполнялся; статическая проверка импортов/путей/регистра выполнена.
- D3: ZIP+3 части <=300MB + SHA256SUMS + команды восстановления Linux/Windows.
- D4: README_RU/SCENARIOS/ASSET_INDEX/MISSING_MATERIALS/OWNERSHIP/CONTRACTS рядом с архивом.
- D5: запуск из восстановленного архива проверен (HTTP 200).
- Основной игровой код не менялся. Задание 03 не начиналось.

## 04.6.1-03 server v2 (in progress, 2026-12-18)
- Active TZ: `docs/winter-capital/FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md` + reward-details `docs/winter-capital/FOOTBALLRACE_0461_03_OPENCODE_REWARD_DETAILS.md`.
- Done (code): P1 discovery non-spoiler message + UI error surfacing; scout draft optionKey/pending sanitize/confirm compat/pickedCards; open/getResult pending resume; santaBonus in open result; reward details publicContents/publicDetails (6x4) + 28 unit tests + table.
- Done (evidence): PG 55459 restored; P1 SQL proof on acceptance DB; tsc PASS; 1 PG integration test PASS.
- Not done: full isolated stand/browser smoke (P0), full A0/A1/C1/B2/PG+browser evidence, parameterized PG scenarios for all 03 cases, final commit after remaining proof.
- Patch for Shmakadek: `FootballRace_04_6_1_03_server_patch_cumulative.zip` (sha256 bdcd8c83...).
