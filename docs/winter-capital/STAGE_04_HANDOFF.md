# Stage 04 Handoff (technical)

Date: 2026-12-16
Branch/worktree: `codex/winter-final` / `C:\Users\shahm\.codex\worktrees\winter-final\football`
Owner acceptance: Stage 03 accepted. Stage 04.1 foundation committed earlier (`618064a4...`). This pass completes Stage 04.2 server core to local control commit (no push/deploy).

## Scope delivered
- Stage 04.1 closure proof completed (see checks).
- Stage 04.2 server-authoritative issuance for all 6 families on synthetic/test rights, behind `WINTER_TRIUMPH_CHESTS_ENABLED=false` (default). No UI/public issuance/Phase C/art/copy/live sources/Santa.

## Migrations (new in this pass)
- `0033_triumph_chest_pack_support.sql` - extends `pack_grants` for triumph source (`source` includes `triumph_chest`), `triumph_chest_id`, `odds_override`, `cards_count_override`, uniqueness `(triumph_chest_id, grant_index) WHERE triumph_chest_id IS NOT NULL`.
- `0034_tactical_pending_queue.sql` - `season_tactical_pending` FIFO overflow queue for tactical items (pending/delivered/cancelled, RLS on, service_role only).

## Server implementation
- `lib/game/triumph-chests.ts`: versioned config/rules for 6 families, case contents, promotion/tactical/scout/individuality/racer tables, placeholder ordinary cosmetic rarity catalog (24 IDs, no christmas-thief), helpers (roll/normalize/receipt DTO).
- `lib/game/triumph-chest-queue.ts`: unchanged 7/30/38 FIFO planner + boundary rule.
- `lib/repo/cards.ts`: `grantTriumphChestPack` (idempotent by chest+grant_index), odds/cards_count override + rarity renormalization when odds override present.
- `lib/repo/triumph-chests.ts`: family options listing with availability codes; promotion pack grant via existing pack_grant path; tactical grant with 5-slot/2-copy limit + FIFO overflow queue + `applyTacticalPendingDelivery` (reusable tx); scout draft fixed pool (national active catalog, no-owned) + pending_choice + confirm with ownership/ID validation; mystery case atomic roll, ordinary packs 50/50, embedded promotion pack pending collection choice (no second roll/loss), dice/tactical side effects; individuality ordinary-only ownership, full-catalog block for voluntary, promotion-source compensation = 1 gold die only on 24/24; racer_pack preserved.
- `lib/actions/triumph-chests.ts`: gated actions list/get/options/open/select/confirmScoutDraft/resolveCaseCollection.

## 04.1 proof closure
- Fresh disposable DB `footballrace_regression_s041fresh` on 127.0.0.1:55459: fixture + migrations up to 0034 applied; 0032 sanity confirmed (tables exist, empty, indexes/checks, anon insert denied 42501, season delete nulls season_id on triumph chest).
- Existing `tests/integration/triumph-chests.postgres.test.ts` passed on fresh DB; includes rollback-then-successful-retry case.
- Queue advancement (0.3) implemented and proven by `tests/integration/triumph-chest-queue.postgres.test.ts` (7/30/38, 5th waits until 30d boundary, FIFO, direction cooldown, idempotent rerun, two-worker race => 1 availability).
- Sim diff (0.4): `git diff --name-only -- scripts/stage04-sim` empty.

## Checks (actual)
- `npm run typecheck` PASS.
- `npm run build` PASS.
- `npx vitest run tests/unit/triumph-chests-config.test.ts tests/unit/triumph-chest-queue.test.ts tests/unit/triumph-chests-random.test.ts tests/integration/triumph-chests.postgres.test.ts tests/integration/triumph-chest-queue.postgres.test.ts tests/integration/triumph-chests-issuance.postgres.test.ts tests/integration/winter-roll.postgres.test.ts` PASS (7 files, 17 tests) on isolated DB `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh`.
- Migrations also applied to isolated `footballrace_regression_stage02` (local proof only).

## 6-family result (synthetic tests)
| Family | Result | Idempotency/retry/atomicity evidence | Limits |
|---|---|---|---|
| promotion_pack | PASS (level II, national) | grant created once with odds/cards override; repeat select returns existing receipt, no 2nd grant | collection must be chosen; blocked if insufficient new cards; uses existing pack_grants/open path |
| tactical_set | PASS (level III, 2 items) | deterministic roll test; overflow queued; delivery after slot freed; repeat-safe by chest completion | delivery is reusable tx function, not auto-wired to cron/turn loop |
| scout_draft | PASS (level IV, 2 of 5) | pending_choice pool fixed; wrong/duplicate/foreign rejected; confirm idempotent; no duplicate card_instances | pool adapter uses active national cards only (reversible); insufficient cards => blocked |
| mystery_case | PASS (level II jackpot) | atomic: dice+tactical/pending as configured; embedded promotion pack pending collection choice; resolve idempotent; rollback leaves no partial effect | ordinary O packs granted as normal grants with 50/50 roll; embedded P requires collection choice; no second roll |
| individuality_set | PASS (level I) | grants one owned cosmetic, idempotent by chest; full-catalog non-promotion blocked | rarity catalog is explicit PLACEHOLDER mapping pending owner confirmation; 24/24 promotion compensation = 1 gold die |
| racer_pack | PASS (level I) + 04.1 regression | existing atomic path preserved; legacy claim barrier preserved | promotion-only racer pack path; no UI enablement |

## Known limits / not done
- No public issuance, no UI, no Phase C, no art/copy wiring, no live achievement sources, no Santa.
- Flag remains `false` by default.
- Individuality rarity mapping is placeholder (needs owner-confirmed real item->rarity catalog before real-product enablement).
- Scout draft uses national catalog adapter (reversible technical decision; no authoritative mixed-collection rule).
- No physical/mobile/GPU/manual browser acceptance pass.
- No push/deploy/production DB changes.


## Stage 04.2.1 addendum (2026-12-16) [PARTIALLY CANCELLED BY 04.2.2]

- Fixed universality: `racer_pack` completion/selection works for non-promotion chest sources (`achievement_threshold`, `manual_test`) when season context exists; promotion path keeps legacy reservation/claim barrier. (VALID)
- [CANCELLED by 04.2.2] Fixed individuality compensation: 24/24 ordinary catalog exhaustion now grants compensation (1 gold die) for ANY source_kind. Options list shows compensation path as available.
- [CANCELLED by 04.2.2] Fixed guaranteed pack actual opening: promotion packs and mystery-case ordinary/promotion packs are granted then opened through `openPackGrant` (same server path) inside chest transaction; `pack_openings`/`pack_opening_cards`/`card_instances` created and grant marked opened.
- `openPackGrant` refactored to support existing-transaction calls (no nested `.begin()` on tx). (VALID)
- Checks: typecheck PASS, build PASS, targeted suite PASS (7 files / 17 tests) on isolated fresh DB `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh`.
- Not done: Stage 04.3, UI/public wiring, Phase C, live achievement sources, Santa, push/deploy/prod, final rarity mapping confirmation.

## Stage 04.2.2 addendum (2026-12-16)

- Individuality 24/24: voluntary choice BLOCKED for any source (no gold-die compensation). Options list marks unavailable (`individuality_catalog_complete`). Compensation reserved only for mandatory guaranteed cosmetic bonus (e.g. Santa Gift), not implemented.
- 23/24 race: profile-locked grant path; one request gets last item, other gets CONFLICT and chest remains available for another reward.
- Packs: no auto-open on chest grant. `promotion_pack` family, mystery_case ordinary packs, and mystery_case embedded promotion pack create `pack_grants` only; actual opening later via normal `openPackGrant` (creates `pack_openings`/`pack_opening_cards`/`card_instances`). Grant odds/cards_count overrides preserved.
- Embedded promotion pack right preserved when both collections exhausted (resolve throws CONFLICT, chest stays `pending_choice`). Old promotion reward unavailable while waiting for embedded reward (mystery_case pending + legacy claim marker).
- Scout draft (server-only): collection choice required before pool formation (`club`/`national`); pool saved once in offer; re-entry/refresh/repeat does not reroll/change collection. Confirm validates against saved pool.
- PLACEHOLDER rarity catalog guarded as test-only in `assertTriumphChestConfig()`.
- Checks: `npm run typecheck` PASS; `npm run build` PASS; targeted vitest PASS (7 files, 17 tests) on isolated fresh DB `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh` (fixture + migrations to 0034).
- Not done: Stage 04.3, UI/public wiring, Phase C, live achievement sources, Santa, push/deploy/prod, real rarity mapping confirmation, full Playwright/mobile/GPU/reduced-motion.

## Stage 04.2.3 addendum (2026-12-16)

### Что сделано
- Утверждённый каталог 24 обычных предметов (ID/имя RU/редкость) вынесен в одну версионированную таблицу: `lib/game/winter-cosmetic-catalog.ts` (`WINTER_COSMETIC_CATALOG_VERSION = winter-cosmetics-v1`). Каталог используется как источник метаданных/валидации для серверного выбора individuality; веса/RNG в клиент не отдаются.
- Сверка ID: конфликтов с `lib/game/winter-equipment-contract.ts` нет (token-01..06, dice-absolute-zero/magma/emperor/matrix/christmas/singularity, trail-01..06, aura-01..06). `christmas-thief` остаётся эксклюзивом вне обычного каталога.
- PLACEHOLDER-каталог и env-guard `WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG` удалены как рабочая зависимость. Проверка конфига разделена на base+catalog; ошибка каталога закрывает только `individuality_set` (unavailable/CONFLICT, без списания права), остальные семьи не блокируются.
- Внутренняя операция обязательного косметического бонуса: `grantMandatoryCosmeticBonus` в `lib/repo/winter-cosmetics.ts`.
  - Вход: trusted `source {kind,id}` (gift binding), `profileId`, optional `seasonId`, optional test `selectionPolicy`, tx.
  - Идемпотентность: уникальный ключ `(profile_id, source_kind, source_id)` в `winter_mandatory_cosmetic_bonus_receipts`.
  - 24/24: ровно 1 золотой кубик в подтверждённый сезон (`dice` gold/event), без season context — CONFLICT (право сохранено). Повтор/конкуренция не дублируют кубик.
  - <24: выдаёт cosmetic item только при явно переданной тестовой серверной политике (`selectionPolicy`), runtime real-path недоступен до утверждённой policy. Веса не назначены.
  - Никакого public action/UI toggle нет.
- Миграция `0035_mandatory_cosmetic_bonus_receipts.sql`: расширяет `winter_cosmetic_grants` source_kind на `santa_gift_bonus`; создаёт receipt-таблицу (RLS on, service_role only). Применена только к локальной изолированной тестовой БД.
- UI-лейблы косметики синхронизированы с утверждёнными русскими именами (без новых UI/VFX/сцен/моделей): `components/winter-cosmetics/catalog.ts`, `components/winter-cosmetics/effects.ts`.

### Аудит показа предметов (только аудит, без реализации)

- Источники имён/редкостей/метаданных (текущее):
  - Серверный утверждённый каталог (истина для выдачи/редкости/имени RU): `lib/game/winter-cosmetic-catalog.ts`.
  - UI-витрина/лейблы моделей и эффектов: `components/winter-cosmetics/catalog.ts` (tokens/dice labels+ink+file+sound), `components/winter-cosmetics/effects.ts` (auras/trails labels+ink, включая `christmas-thief`).
  - Сборка UI-каталога для коллекции/примерки: `components/winter-identity/catalog.ts` (`LOCKER_ITEMS`, `findLockerItem`), `components/winter-identity/collection-categories.ts`.
- Пути показа/примерки:
  - Коллекция/примерка: `components/winter-identity/WinterEquipmentCollection.tsx` + `components/winter-identity/ClubFittingRoom.tsx` (читает snapshot/owned/active, не выдаёт предметы).
  - Сцена получения (визуальный receipt): `components/winter-identity/CaptainLocker.tsx` (`confirmedCosmeticId` — уже выбранный ID от авторитетного вызывающего; visual receipt only). Для `christmas-thief` обычный locker item не показывается (отдельная ветка).
  - Эксклюзив 8/8: `components/christmas-thief/*` (`ChristmasThiefReward`, `reveal/*`, `first-view`) — отдельная сцена/путь, не смешивать с обычными 24.
- Передача ID/редкости из подтверждённой серверной квитанции (готовность/разрыв):
  - Готово: server receipt individuality хранит `details.itemId/slot/rarity` (`lib/repo/triumph-chests.ts`); есть стабильные ID/версионированный каталог.
  - Не готово/не реализовано: публичный UI flow Phase C.2 открытия сундука и последующего показа конкретного предмета не подключён; `CaptainLocker` принимает только `confirmedCosmeticId` (без редкости) и сам не читает server receipt.
  - Для будущего показа: передавать `itemId` (+ опционально rarity/name из versioned catalog по ID) из подтверждённой server receipt; повтор/экран повтора должен читать сохранённую квитанцию/состояние и не инициировать новую выдачу.
- Разделение потоков:
  - Открытие сундука (Phase C.2) и показ конкретного предмета — разные этапы; общий визуальный слой допустим, но данные/триггеры разные.
  - Уровень сундука и редкость предмета независимы.
  - Сцена 8/8 (`christmas-thief`) остаётся отдельной.

### Проверки
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- Targeted vitest PASS (8 files, 21 tests) на `postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh` (fixture + migrations до 0035).

### Ограничения / не заявляется
- Живой Santa flow/календарь/значок/даты/реальные источники/публичный action не реализованы.
- Phase C.2/UI открытия сундука и сцены показа предметов не реализованы.
- Backfill/сканирование достижений/магазин/крафт/Stage 04.3 не выполнялись.
- `WINTER_TRIUMPH_CHESTS_ENABLED=false` по умолчанию.


## Stage 04.3 addendum (2026-12-16)

### Что сделано
- Добавлена аддитивная миграция `0036_triumph_achievement_accounting.sql` (таблицы `triumph_achievement_launch`, `triumph_achievement_progress`, `triumph_achievement_events`, `triumph_achievement_day_awards`; RLS on; grants service_role only; уникальные индексы дедупа/одного права на направление в игровой день).
- Добавлен серверный движок учёта: `lib/game/triumph-achievements.ts` (пороги/приоритеты/помощники), `lib/repo/triumph-achievements.ts` (gate по `WINTER_TRIUMPH_CHESTS_ENABLED` + явная server-side граница старта, запись событий/прогресса, выбор дневного победителя, регистрация права и вызов `advanceEarnedTriumphQueueForProfile`).
- Граница старта: без записи в `triumph_achievement_launch` учёт закрыт (тестовая установка границы только через `setTriumphAchievementLaunchBoundaryForTests` в изолированных тестах). Старые результаты/коллекции/серии не создают права и не дают стартовых очков.
- Подключены реальные серверные точки (за gate+boundary):
  - Прогнозы/точность: `lib/repo/sync.ts` после финализации matchday через `rpc_resolve_matchday` и в re-resolve пути -> `ingestMatchdayPredictionsAndAccuracy`.
  - Коллекция: `lib/repo/cards.ts` (`openPackGrantOnClient`, после реального создания `card_instances`) и `lib/repo/triumph-chests.ts` (`confirmTriumphChestScoutDraft`, после создания `card_instances`) -> `ingestCollectionCardReceipt`.
  - Составы/бонусы: `lib/repo/admin-tools.ts` (`submitManualLineupBonusBatch`, только новый awarded=true) -> `ingestLineupBonusAward`.
  - Активность/серии: внутри `ingestMatchdayPredictionsAndAccuracy` по факту ответа в матчдее (последовательные активные matchday по порядку сезона).
- Добавлена вызываемая server-side операция без cron: `advanceDueTriumphChestQueues` в `lib/repo/triumph-chests.ts`.

### Таблица направлений (факт реализации)

| Направление | Реальное событие/источник | Реальная точка подключения | Проверенный результат | Ограничение/развилка |
|---|---|---|---|---|
| Прогнозы | Правильный обычный ответ (`questions.is_bonus=false`, `answers.is_correct=true`) в resolved matchday; активный матчдень с >=1 правильным обычным ответом | `lib/repo/sync.ts` -> `ingestMatchdayPredictionsAndAccuracy` | На синтетике: 50 правильных ИЛИ 15 активных дней даёт 1 право I; совпадение порогов в один день даёт 1 право; дедуп по question/matchday event key | Альтернатива 15 активных дней награждается только если у направления ещё нет earned rights в сезоне (проверка по БД). Прогресс не усиливается сверх порога. |
| Точность | Финальные факты матчдня: обычные ответы + точные счета (`questions.is_bonus=true`) | `lib/repo/sync.ts` -> `ingestMatchdayPredictionsAndAccuracy` | Обязательный пример пройден: 2 точных счёта два дня подряд => 1 право I и прогресс 4/15. 3 точных счёта в день => III (приоритет над I). Идеальный день/3 exact учитывается как III. | При пересчёте/позднем доборе фактов награда дня не апгрейдится/не отзывается, если day-award уже записан (безопасность от двойной выдачи). |
| Коллекция | Реальное поступление карты в коллекцию (создание `card_instances`) при открытии пака/подтверждённом scout draft | `lib/repo/cards.ts` openPackGrant; `lib/repo/triumph-chests.ts` confirmTriumphChestScoutDraft | На синтетике: уникальный футболист считается по card template id (не instance), дедуп работает; 7 легендарных даёт III | "Полная команда" реализована best-effort по шаблонам `cards` (set+national_team_id или set+club_name) и владению distinct templates в сезоне. Если определение "команды" в продукте шире/уже, нужна подтверждённая развилка. |
| Составы и активность | Реально сработавший бонус слота состава (manual batch award, awarded=true); полный состав (GK+OF1+OF2 awarded на одном матче); активный матчдень (есть ответ) | `lib/repo/admin-tools.ts` submitManualLineupBonusBatch; `lib/repo/sync.ts` ingest после resolve | На синтетике: полный состав дал II one-off; 40 бонусов/14-дневные блоки/30-дневная серия поддержаны логикой счётчиков/событий | Автоматического расчёта бонусов состава в репозитории нет — подключена реальная существующая server-side точка (manual batch award). "Активный день" использует принятую семантику: matchday с ответом игрока; последовательность по порядку matchday сезона. |

### Что произойдёт при запуске для игрока с большой старой коллекцией и накопленной статистикой
- При выключенном `WINTER_TRIUMPH_CHESTS_ENABLED` (текущее состояние) ничего не изменится: новые записи прогресса/событий/сундуков не создаются.
- После включения флага, но без установленной границы старта (`triumph_achievement_launch`) учёт также не начнётся.
- После явной установки границы старта (только тестовым/админским серверным путём) будут учитываться только события с `occurredAt/game_date` не раньше границы. Старая коллекция, старые ответы, старые серии и старые достижения не дадут стартовых очков и не создадут массовых прав.
- Новые реальные поступления карт после границы начнут считать коллекцию; уже имеющиеся в коллекции карты не пересчитываются задним числом.
- Уже наступившие сроки доступности earned-прав можно обработать отдельной server-side операцией `advanceDueTriumphChestQueues` (без нового достижения и без cron).

### Проверки
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh'; npx vitest run tests/integration/triumph-achievements.postgres.test.ts` — PASS.
- `$env:WINTER_CAPITAL_TEST_DB='postgresql://postgres@127.0.0.1:55459/footballrace_regression_s041fresh'; npx vitest run tests/integration/triumph-chest-queue.postgres.test.ts` — PASS.
- Миграция `0036_triumph_achievement_accounting.sql` применена только к изолированной тестовой БД `footballrace_regression_s041fresh`.

### Ограничения / не заявляется
- Система не включена; граница не установлена; production не затронут; push/deploy не выполнялись.
- Нет UI/Phase C/Santa live flow/Stage 04.4.
- Развилки задокументированы: апгрейд day-award при позднем доборе фактов того же дня не выполняется (чтобы не нарушить no-double-award/no-revoke); альтернативный 15-дневный порог прогнозов отключается после первого earned right направления в сезоне; full-team маппинг best-effort по шаблонам.


## Stage 04.3.1 v2 (2026-12-16, local checkpoint)

- База: `f7d41fb79947b5553cd09b9bf622f2172adbd8a0` (`codex/winter-final`).
- Применены утверждённые решения А/Б и независимые исправления из ТЗ v2 (`docs/winter-capital/FOOTBALLRACE_STAGE_04_3_1_OPENCODE_v2.md`).
- А: заполненные накопительные шкалы во время 38-дневной блокировки не активируются; первое новое валидное событие-активация после окончания блокировки допускает шкалу к дневному конкурсу (с учётом приоритета того же дня). Сезонная альтернатива 15 активных дней не возобновляется после уже заработанного права направления в сезоне.
- Б: full-team = критерий существующей ачивки «Полная команда» на уровне конкретной команды (distinct player_name + роли GK/DEF/MID/FWD; 11+/small-team), идентификация по реальным полям `club_name`/`national_team_id` (расхождение со старым кодом, использующим `team_name`). Награда только при первом переходе неполная->полная после launch boundary; старое владение считается, исторически полная команда не награждается; история не сбрасывается новым сезоном.
- Независимо: отложенная финализация day-award (migration 0037, только regression DB) для предотвращения промежуточного права/двойного сброса при позднем same-day факте; matchday-driven текущий день финализируется после закрытия всех matchday даты, collection — только для прошлых дат/следующего события/due-queue pass (до today UTC).
- Проверки: typecheck PASS, build PASS, targeted vitest PASS (achievements, full-team, chest-queue).
- Не сделано: включение, launch boundary, UI, prod/push/deploy, Stage 04.4.

## Stage 04.3.2 — debt closure (2026-12-16, local)

- Base: `854fa46eac05b405932e1a69b5536dc95811b982` (`codex/winter-final`).
- Delivered:
  - Old `full_teams_completed` metric fixed (no `cards.team_name` dependency). Shared full-team calculator (`lib/repo/full-team.ts`) used by old achievement and Triumph collection II. Stable team IDs (`club_id`/`national_team_id`), safe legacy-name fallback only when unambiguous, stable player key, duplicate-aware.
  - Triumph day finalization now advances without player action for safely past game days: `advanceDueTriumphChestQueues` finalizes pending day-awards first (conservative cutoff `now-10h` UTC, project day window 09:00 D -> 08:59:59 D+1), then advances queue. Best-effort hook in existing `expire-pending` cron; explicit internal `app/api/cron/triumph-maintenance` endpoint added.
  - Joint regression on clean local DB `footballrace_regression_s0432_fix1` (127.0.0.1:55459, migrations to 0037): two repeated runs of the same Vitest command (triumph-achievements/full-team/chest-queue) PASS on same DB without manual cleanup.
- Evidence (actual): typecheck PASS; build PASS; joint Vitest command PASS twice (3 files, 4 tests).
- Not done: no Stage 04.4, no launch, no flag enable, no prod migration/deploy/push, no external scheduler wiring, no recovery job for failed post-`rpc_resolve_matchday` ingest.
- Known gap: if matchday resolves but triumph ingest throws, matchday remains resolved and no automatic retry exists (logged only in `lib/repo/sync.ts`).

## Stage 04.3.3 — ingest recovery + game-day boundary (2026-12-17, local)

- Base: `174dc6e7e95ee5ab26ed958aac3a22ca43ca1dcc` (`codex/winter-final`).
- Delivered:
  - Durable ingest recovery for Triumph matchday achievements after committed `rpc_resolve_matchday` (migration 0038, atomic outbox row in RPC tx; bounded recovery worker before finalization/queue F; sync marks done/failed; idempotent retry).
  - Matchday-driven finalization blocked while same-day source ingest job is pending/failed (collection independent; ingest excludes current matchday).
  - Game-day boundary unified to project calendar (`Europe/Moscow`, 09:00 MSK) via `gameDateOf(now)`; removed UTC(now-10h) shortcut.
- Evidence: typecheck PASS; build PASS; joint Vitest (3 files, 5 tests) PASS twice on same clean local DB `footballrace_regression_s0432_fix1` (migrations to 0038) without cleanup.
- Not done: Stage 04.4, prod/push/deploy, external scheduler, no launch/flag enable.

## Stage 04.4 (2026-12-17, local)

- Коммит Stage 04.3.3: `d91a673204f91245b6e33596d55468f254a5762c`. Stage 04.4 — отдельный локальный коммит после этого checkpoint.
- Добавлено (аддитивно): `0039_tactical_application.sql`, флаг `WINTER_TACTICALS_ENABLED` (default false), `lib/repo/tactical-applications.ts`, `lib/actions/tactical.ts`, UI-панель `components/map/TacticalRealPanel.tsx`, интеграция в roll/pending/expiry/game-tx/engine.
- Поведение: ручные cleanse/trip/second-chance только при включённом флаге и с серверными лимитами; автощит отменяет фактический откат назад; second-chance pending 10с, timeout/expired = keep; reroll тратит предмет и использует те же модификаторы один раз.
- Проверки: typecheck PASS; build PASS; unit 98/644 PASS; integration 4 files/6 tests PASS на `footballrace_regression_s0432_fix1` (включая `tactical-application.postgres.test.ts`).
- Ограничения: флаги off; migration 0039 только на локальной тестовой БД; no prod/push/deploy; no Stage 04.5/chest issuance/Santa; Playwright не запускался (нет изолированного синтетического стенда).

## Stage 04.5 — Новогодняя программа 2027 (локальная контрольная точка, 2026-12-17)

- База: `d9b8ff6c95064d89348b723613f887e83851fcba` (Stage 04.4) + `b3e43cd` (04.4 gap closure).
- Migration: `0040_new_year_2027_campaign.sql` (additive). Applied only on isolated test DB `footballrace_regression_s0432_fix1`.
- Flag: `WINTER_NEW_YEAR_2027_ENABLED=false` default.

### Реализовано

- Santa gift как `triumph_chests.source_kind='santa_gift'` (level 2, Master II, 6 families, outside F queue/promotion/legacy claim).
- Campaign tables: config/profiles/foundations/visits/task_events (RLS on, service_role grants).
- Server core `lib/repo/new-year-2027.ts`: MSK windows, visit idempotency, task event idempotency, foundation awards, first-gift marker, mandatory cosmetic bonus application before options (`grantMandatoryCosmeticBonus`, independent source key).
- Actions `lib/actions/new-year-2027.ts`; minimal profile UI `components/new-year/NewYearCampaignPanel.tsx`.
- Hooks (best-effort): tactics spend -> tactics_2; pack open -> packs_3; visit -> visits_5 + curfew_battle.

### Пробелы отчёта 04.4 (закрыто/статус)

- Recovery после `rpc_resolve_matchday`: подтверждено кодом (0038 outbox + recovery + maintenance hook) — закрыто ранее в 04.3.3.
- 09:00 MSK: подтверждено (`gameDateOf`/Europe-Moscow) — закрыто.
- Профиль тактика/запасы соперников/лимиты/иммунитет: профиль+participants+inventory+panel подтверждены; добавлена секция статистики в профиле.
- 4 лёгких эффекта 04.4: частично (уведомления/существующие анимации), без полного набора на карте — НЕ ЗАКРЫТО полностью.
- Pending без вкладки: timeout keep + idempotent resolver подтверждены кодом и существующим integration test; cron расписание в репо не подтверждено.

### Не сделано (важно)

- Hooks: predictions_10, exact_2, steps_20, auto-award secret_hunter 8/8.
- 8/8 source audit not completed; QA-only sources not enumerated.
- Итоги 2026 UI/сервис, диагностический отчёт доступности 5/6/8/8.
- Targeted PostgreSQL tests for 04.5 race/idempotency/bonus/5-of-6.
- No UI smoke; no scheduler confirmation; no production; no Stage 04.6.

## Stage 04.5.1 v2 (2026-12-17)

Текущая контрольная точка: ветка `codex/winter-final`, базовый коммит `1484c5771bfb77b3bc16915b389f7c9c216bcf88`.

Что закрыто в коде (требует приёмки/PG):
- A1-A2-A3-A4-A5: server hooks/идемпотентность/first-opened bonus/diagnostic foundations.
- B1: коллекция → подарок Санты → открыть → бонус (при explicit open) → выбор 1/6 → квитанция; resume draft/case collection.
- B2: прогресс 6 заданий с датами/счётчиками/итогом 5/5, письмо (seen), admin edit config.
- B3: диагностика организатора (admin action) по 5/6 и 8/8.
- B4: «Итоги 2026» (`/new-year-2026`), без наград, только подтверждённые метрики.
- B5: частично (reroll spin replay). Остальные FX 04.4 не подтверждены визуально.

Не доказано / остатки:
- PostgreSQL тесты не запущены (БД 127.0.0.1:55459 недоступна в среде).
- UI smoke не выполнялся (нет изолированного стенда).
- 8/8 испытаний достижимы в QA; обычная игровая поверхность не подтверждена.
- B5: блик/исчезновение значка щита, затухание снятого эффекта, «-1» у фишки получателя Подножки — не реализованы/не подтверждены.
- Внешний scheduler/cron не подтверждён.


## Stage 04.5.2 (2026-12-17)

База: `f0fc2cd8ee89ad40bb84c89b4acf6cba1850db70` (tree `707fe0dd...`) + этот контрольный коммит 04.5.2.

Сделано:
- P1: PG 55459 восстановлен (только PG). Проверка DB/таблиц 0040 пройдена.
- P2: исправлен binding бонуса на first RECEIVED gift; reverse-open тест PASS.
- P3.2: server-side block holiday_week start (<5 known-available sources), direct call PASS.
- P3.3: env flag respected + savepoint; no retroaward for old 8/8 (PG).
- B5: FX layer/CSS/dispatch для shield/cleanse/trip + reroll spin сохранён.
- P5.1: typecheck PASS, build PASS, unit PASS (3), PG PASS (1) на 127.0.0.1:55459/footballrace_regression_s0432_fix1.

Ограничения/не доказано:
- 22/24,23/24,24/24, max 4 обычные вещи — не доказано отдельным PG.
- 4/6→5/6→6/6 полным набором 6 реальных источников, поздний exact_2 sync, восстановление exact_2 после ошибки при выключенном Triumph, packs_3/tactics_2 real op — не доказано.
- Параллельные конкурентные основания/открытия/чужой доступ — не доказано отдельным PG.
- Визуальный smoke B5/UI не выполнялся.
- Пасхалки gift/fan/passenger/manholeUltra: нет server begin/submit/confirm-win в normal map (только decorative+discover).

## Stage 04.5.3 (2026-12-17) — A реализовано/проверено, B не начато

- База: `8a48ff2` (`codex/winter-final`).
- A1: santa bonus selector переведён на level II Master weights (40/36/19/5), test_uniform запрещён для santa_gift_bonus.
- A2/A4: awardNewYearFoundation фиксирует durable obligation и делает delivery через savepoint; recovery-only режим не создаёт ретро-обязательство. PG подтверждены reverse-open/binding, конкурентные открытия, list/get/select bypass guard, чужой профиль, 0->1->1 holiday_week, recovery после сбоя доставки = 1 подарок.
- A3: фактический server-side блок holiday_week при недоступных источниках подтверждён вызовом awardNewYearFoundation (awarded=false).
- Проверки: `npm run typecheck` PASS; unit PASS; PG PASS `new-year-2027.postgres.test.ts` (2), `triumph-chests-issuance.postgres.test.ts` (2) на `127.0.0.1:55459/footballrace_regression_s0432_fix1`.
- Осталось: B1-B4 (gift/fan/passenger/manholeUltra normal-map real path + server-verified 8/8), commit B, итоговые typecheck/build, ручной smoke.

## Stage 04.5.3 B status (2026-12-17)

- A committed: 546b0aa.
- B implemented locally (not committed yet at time of writing this note): server-authoritative handlers/actions for gift/fan/passenger/manholeUltra; normal-map scene->training/real attempt->result/return wiring; no QA/debug routes added.
- Server proof on isolated PG (ootballrace_regression_s0432_fix1@127.0.0.1:55459): fan 8th win credited through real ctOnFanAttempt after 7 synthetic wins; no double credit on repeated call. Gift: same-attempt resume on repeat begin; loss -> cooldown.
- Manual browser smoke on ordinary map still required for full B4 acceptance.

## Stage 04.6 status (2026-12-17)

- Base: `930472b` (after 04.5.3 A+B), ветка `codex/winter-final`.
- Done:
  - C2 пакет скопирован в `public/triumph-cinema/` (runtime+LICENSE; docs/QA/demo/tests/служебные удалены; оригинальный архив не менялся). Добавлен `cinema/index.app.js`; в public-копии пропатчены 3 vendored import-пути и восстановлен `three.core.js`.
  - `TriumphChestCinema.tsx` (C2 wrapper): base/final из server state, skip->onDone, close/X/Escape->onClose (сохранение права), replay, mute/volume, fallback.
  - `TriumphChestChoicePanel.tsx`: 6 семейств, реальные описания/доступность/причина, выбор коллекции, подтверждение, draft/case.
  - `SantaGiftCollection.tsx`: реальный поток коллекции (open/resume/replay/history/receipt) на server actions.
  - `PromotionReward.tsx`: promotion на карте при `WINTER_TRIUMPH_CHESTS_ENABLED` использует triumph-chest flow (ensure+open+C2+выбор 6 наград); legacy racer_pack fallback сохранён.
  - Добавлен `ensureAndOpenPromotionTriumphChestAction`; `TriumphChestPublicView` расширен `levelEarned/levelFinal/upgraded`.
  - Acceptance stand: DB `footballrace_stage046_acceptance` (127.0.0.1:55459, 41 миграция), stage03 auth contour (32390/32391), сид `scripts/stage046-acceptance-seed.mjs`, app http://127.0.0.1:32396, C2 demo http://127.0.0.1:8764/demo/.
- Checks: `npm run typecheck` PASS; `npm run build` PASS; unit 14 PASS (3 files); PG 8 PASS (5 files, regression 55459). Playwright smoke (msedge headless): login -> collection -> open -> cinema -> skip -> панель выбора 6 наград видна.
- Not done (manual owner acceptance): 6 прямых повышений по карте, Santa, X/сохранение права, F5/reopen/pending, выбор каждого из 6 семейств до финальной выдачи, экипировка косметики в гардеробе после получения.


## 04.6.1-01 — Workspace handoff

- Передан переносимый ZIP (см. DECISION_LOG / WORKING_STATE / EVIDENCE_INDEX).
- Visual workspace adapter только в export copy; штатная игра не изменена.
- Smoke распакованной копии: карта, I->IV до результата, history/replay. Ограничения: open discovery full server-flow и часть S4 не автоматизированы mock.

## 04.6.1-01 D1-D5 (2026-12-17)
- Пакет пересобран: ZIP + 3 части (<=300MB), SHA256SUMS, docs рядом с архивом.
- Mock-сценарии S4 дополнены (4 уровня, 6 превращений, 6 наград, 80->81/отложенное, Санта A/B+бонус+8/8, 8 пасхалок, задержка/ошибка).
- Проверено: `npm ci` PASS (восстановленная копия, Windows), HTTP 200 smoke из восстановленного архива. Linux-run не выполнялся (ограничение зафиксировано).
- Основной игровой код не менялся; 32396 не трогался; задание 03 не начато.

## 04.6.1-03 server v2 (in progress, 2026-12-18)
- Scope: server/data only (K0-K3, P0-P1, A0-A1, C1, B2 prep) up to boundary И1. No И1/visual patch application.
- Patch handed to Shmakadek: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_04_6_1_03_server_patch_cumulative.zip` (sha256 bdcd8c83c4f2837e4164f69d52dd128b146141e9a4d60f6451bacd1b4d1576d7).
- Main risks still open: browser/stand evidence on acceptance DB not completed in this turn; A0/A1/C1/B2 not fully proven; commit pending after remaining checks/docs.
