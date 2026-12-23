## Текущая итерация (HOTFIX 047.6 — Снеговик: незасчитанное прохождение + прозрачный прогресс зимних испытаний)

- Полное ТЗ: задача пользователя (HOTFIX 047.6) в текущем чате; правила проекта: `AGENTS.md`.
- Рабочая копия: `C:\Users\shahm\.codex\worktrees\winter-final\football-hotfix-0476`
- Ветка: `hotfix/047.6-snowman-progress`
- Базовый коммит (утверждён владельцем как рабочая база): `f634ac188406d79527aebefbc7a3f823594790ea` (`origin/frontend-finish`, содержит HOTFIX 047.5). Сверка с фактически развёрнутым production-коммитом на Render — перед деплоем (не блокер разработки по решению владельца).
- Ограничения: production не менять; без изменений prod DB/настроек/кодов/реальных данных; без Docker/WSL2; без push/deploy; не менять сложность/баланс/условия/награды/визуал; не трогать Competitive Balance 2.0, B8.5, ART-9; существующие рабочие копии не трогать. Перед корректировкой реальных данных — список затронутых и план владельцу.
- HOTFIX 047.5 сохранён в базовом коммите; HOTFIX 047.4 сохранён отдельно (ветка `codex/hotfix-0474-snowman-dodge`).

### Чек-лист HOTFIX 047.6
1. [done/code-confirmed] P0 Диагностика: кодовая причина найдена (orphaned won attempt без строки в winter_trial_wins -> begin мог создать новую попытку). Prod DB/логи недоступны — конкретный кейс игрока не подтверждён данными, только кодовым механизмом. Цепочка проверена. Связь с 047.5: 047.5 не менял credit-цепочку, но дефект общий. Повторные/F5/refresh: защищены (idempotent credit + repair + begin re-advance). Другие игроки/испытания — возможно затронуты все 8 (shared flow); требуется read-only SQL аудит.
2. [blocked/waiting-owner] P0 Восстановление: список затронутых и план восстановления подготовлены (см. BUG_REGISTER/отчёт), реальная корректировка данных НЕ выполнялась.
3. [done] P1 Контракт прогресса 8 зимних испытаний (readWinterTrialProgress + getMyWinterTrialProgressAction).
4. [done] P1 Соответствие ауры/подарка Санты отражено в контракте (finalReward.aura/santaGift). UI-редизайн не делался.
5. [partial] P2 Целевые проверки: unit/tsc/build PASS; integration postgres и браузерный E2E не запускались (нет локальной test DB). Регрессионный integration-тест добавлен.
6. [in_progress] Финал: доки/отчёт готовятся; деплой/правка prod данных не выполнялись.

### Статус (текущий, 047.6.1 hardening)
- Создан чистый worktree от `f634ac1` (frontend-finish). Кодовая диагностика P0 выполнена, фикс/контракт/047.6.1 hardening реализованы.
- P0 причина (код): orphaned won attempt (status=`won` в `winter_trial_attempts`, нет строки в `winter_trial_wins`) -> старый begin не распознавал won и мог открыть новую попытку. Общий shared-flow дефект для всех 8 испытаний.
- Атомарность (047.6.1): финализация победы теперь атомарно в одной SQL-CTE (`update winter_trial_attempts ... status='won' WHERE status='active'` + `insert into winter_trial_wins ... on conflict do nothing`) внутри одной DB-транзакции; затем в той же транзакции идемпотентная сверка прогресса/ауры. NY2027 foundation (подарок Санты) выдаётся только на НОВОЙ подтверждённой вставке win (защита от retroaward старых 8/8); при конфликте выигрыша выполняется сверка прогресса/ауры без retroaward foundation. Дубли наград не выдаются.
- Repair (сохранён): orphaned won attempt ремонтируется при begin/act; при уже существующей win-строке выполняется идемпотентная сверка прогресса (reconcileWinterTrialProgress) — покрывает случай "победа есть, прогресс отсутствует".
- P1 контракт: `getMyWinterTrialProgressAction()` / `readWinterTrialProgress()` — 8 испытаний, id/название/статус/дата первого подтверждённого прохождения, уникальный счётчик, статус ауры «Похититель Рождества» и подарка Санты. UI-редизайн не делался.
- Проверки 047.6.1 (PASS): `tsc --noEmit` PASS. Unit: `winter-snowman + winter-trial-progress-read + winter-trial-engines-b + winter-f43-challenge + direct-winter-input` = 5 файлов / 31 тест PASS. Integration (реальный локальный PostgreSQL 18.6, изолированная БД `footballrace_regression_hotfix0476` на `127.0.0.1:55459`, template=`footballrace_regression_s0432_fix1`, кластер `E:\topprojects\FootballRace-Handoff\final-review\pg` запускался временно и останавливался после проверки): `winter-trial-hardening.postgres.test.ts` = 6 PASS (обычная победа; принудительный сбой победа->зачёт/orphan; восстановление orphaned; конкурентные повторные запросы; существующая победа при отсутствующем прогрессе; переход 7/8->8/8; изоляция игроков). `winter-trial-orphan-repair.postgres.test.ts` = 1 PASS. `winter-trial-rollback.postgres.test.ts` = 1 PASS (принудительная ошибка внутри tx после записи победы/до завершения зачёта => реальный rollback, attempt не won, win row не записана). `winter-trial-santa-8of8.postgres.test.ts` = 1 PASS (активная кампания Санты env+DB: 7/8->8/8 создаёт ровно 1 foundation + ровно 1 santa_gift chest + ровно 1 aura; повтор не дублирует).
- Разграничение 8/8 без santa foundation: (A) потерянная положенная награда — легитимный новый переход 7/8->8/8, но foundation не создан (сбой/кампания выключена в момент перехода) => требует подтверждённого ручного repair после аудита; (B) запрещённое ретроначисление — старые 8/8 до NY2027. Текущий код безопасно НЕ ретроначисляет foundation автоматически при reconcile существующих 8/8 (доказано: reconcile возвращает aura=1, santa=0). Audit SQL (запрос 7) выявляет такие случаи.
- Production build финального checkpoint: PASS на E: (`npm run build`, Next 15.5.29, compiled successfully; собран на E: копии исходника с junction на существующие node_modules; temp очищен).
- Ограничения: production DB/логи Render недоступны — конкретный пострадавший игрок не подтверждён данными. Реальные данные/production не менялись. Полная глобальная регрессия не запускалась.
- Изоляция сезонов: таблицы `winter_trial_attempts/winter_trial_wins` не имеют `season_id` (global unique per profile+trial, 8 уникальных испытаний) — подтверждено схемой 0021; Secret Hunter lifetime (season_id NULL). В аудите/контракте COUNT(DISTINCT trial_id).
- Артефакты владельцу/Шмакадеку: `docs/winter-capital/HOTFIX_0476_OWNER_AUDIT_READONLY.sql` (read-only аудит), `docs/winter-capital/HOTFIX_0476_SHMAKADEK_CONTRACT.md` (контракт).
- Ближайшее действие: передать отчёт владельцу; выполнить read-only SQL аудит на prod; согласовать ручной repair только для подтверждённых случаев A (после аудита/подтверждения владельца).

## Текущая итерация — RELEASE 047.6 (чистый релизный коммит)
- Production-база (владелец/Render): `f634ac188406d79527aebefbc7a3f823594790ea`. Функциональная приёмка 047.6.1–047.6.3 пройдена.
- Полный QA checkpoint сохранён в локальной резервной ветке: `backup/release-0476-qa-checkpoint-07a118f` (указывает на `2b1c771`, включает QA bypass/page для изолированного стенда).
- Чистая релизная ветка: `release/047.6` от `f634ac1`.

Состав релизного коммита (runtime + tests + docs, без QA bypass/page):
- Атомарный/идемпотентный зачёт зимних испытаний, восстановление потерянных побед, защита от повторной выдачи наград (`lib/repo/winter-trial-progress*.ts`, `lib/repo/trials/attempt.ts`).
- Серверный контракт прогресса восьми испытаний (`lib/repo/winter-trial-progress-read.ts`).
- Исправление отображения символов Magic + защита от параллельных/устаревших запросов + безопасный resync при задержке/возврате вкладки (`components/winter-eggs/trial-adapters/MasterTrialHotspot.tsx`, `public/trials/games/magic.js`).
- Реальный пропуск reveal (не 0-missed сценарий): при невозможности безопасно подтвердить показ символа попытка демо аннулируется сервером без награды/кулдауна/поражения, игрок видит понятное сообщение и может нажать «Начать снова». Подтверждено кодом (`voidInterruptedDemoAttempt` в `lib/repo/trials/attempt.ts`, только demo-фазы/input-не-начат) и изолированным e2e с принудительной задержкой сети (пропуск зафиксирован, попытка удалена как невалидная demo-попытка, новая попытка создана и запущена; `winter_trial_wins` не создан). Сценарий 0 missed отдельно не считается доказательством этого случая.
- Исключено из релизного runtime: `lib/auth/session.ts` QA bypass, `app/winter-master-qa/magic-live/*`, window/localStorage QA ledger.

Проверки чистого релизного коммита (см. ниже в логе/фактах коммита): целевые тесты, `tsc --noEmit`, `next build` — PASS. Глобальная регрессия не запускалась. Баланс/сложность/награды не менялись. Production/push/deploy не выполнялись.


# WORKING_STATE

## Текущая итерация (HOTFIX 047.5 — Снеговик: снежная перестрелка)

- Полный ТЗ: задача пользователя (HOTFIX 047.5) в текущем чате; правила проекта: `AGENTS.md`.
- Рабочая копия: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\hotfix_047_5_snowman`
- Ветка: `codex/hotfix-0475-snowman-rework`
- Базовый коммит: `6b01e33e10889dcea35b5db9da6d84007a621050` (`origin/frontend-finish`, подтверждено fetch)
- HOTFIX 047.4 сохранён отдельно: ветка `codex/hotfix-0474-snowman-dodge`, коммит `3205531`, worktree `C:\Users\shahm\.codex\worktrees\hotfix-0474-snowman\football` (грязный локальными артефактами 047.4, не трогаем).
- Ограничения: production NO GO; без изменений prod DB/настроек/кодов/реальных данных; без Docker/WSL2; heavy temp на `E:\`; без коммита/пуша/деплоя.

### Статус (фактический)

1. [done] База/изоляция: от `origin/frontend-finish` @ 6b01e33, HOTFIX 047.4 сохранён, отдельная ветка/worktree на E:.
2. [done, проверено кодом/юнитами/браузером] Механика 047.5: обычные мишени (hit -> +1, исчезает) + периодическая атака снеговика (warning -> летящий снежок -> intercept) = сбит/без урона/без очков; промах атаки = -1 жизнь. Dodge/линии/клавиши/мультикнопки убраны.
3. [done, проверено юнитами] Баланс: 40с, 20 попаданий, 3 жизни; полёт снежка 2.0-2.5с; 1 активный вражеский снежок; warning 0.8-1.2с; пауза после resolve 2.5-3.5с; до 4 обычных целей; жизнь цели 3.5-4.5с; первый warning >=3.5с; атаки не после конца раунда.
4. [done, частично проверено браузером] UX: переработанная арена, обычные цели и вражеский снежок различимы, предупреждение/линия/таймер перехвата/эффекты hit-intercept-damage, таймер/жизни/прогресс, hit-area >=56/72px CSS, инструкция перед стартом (localStorage). Скриншоты: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\hotfix0475-evidence\01-qa-intro.png`, `02-arena.png`, `03-win.png`, `04-cooldown.png`.
5. [done, проверено кодом/юнитами] Архитектура: детерминированный серверный schedule (seeded targets+attacks), server-authoritative `step` (resolve impacts по elapsed + idempotent hit/intercept), без client timestamps/sequence, оптимистичный local mark + reconcile, event-driven wakeups + safety sync 2с (без 150ms polling), уникальные id.
6. [done, частично проверено] Совместимость: id `snowman` сохранён; action wrapper проверяет discovery/attempt ownership; legacy active dodge-attempts (state с lane/attackIndex/shots) удаляются только если active (через SQL в snowman-attempt), затем игрок начинает заново. Win/cooldown/completed проверены на isolated stand (fresh account -> win -> reward -> completed; seeded lost -> cooldown). Миграция БД не нужна.
7. [done, косвенно] Другие игры не трогались; typecheck/build зелёные.
8. [done/частично] Проверки ниже.
9. [done] Отчёт в финальном ответе чата; этот файл обновлён.

### Проверки (факт)

- `npx tsc --noEmit` (worktree) — PASS.
- `npx vitest run tests/unit/winter-snowman.test.ts tests/unit/winter-f43-challenge.test.ts tests/unit/direct-winter-input.test.ts` — PASS (3 files, 24 tests).
- `npm run build` — PASS (prod build собран; есть pre-existing webpack big-string warnings).

### Isolated stand (локально, без prod)

- Postgres: существующий локальный `127.0.0.1:55461`, клонированная БД `footballrace_hotfix0475` (pg_dump/pg_restore из `footballrace_hotfix0474`).
- Auth stub: `http://127.0.0.1:55465` (копия 047.4 stub, запущен с `JWT_SECRET=hotfix0475-local-secret-at-least-32-chars`, `TEST_PASSWORD=Hotfix0474!`).
- Next dev: `http://127.0.0.1:30477` (`FOOTBALLRACE_VISUAL_QA=1`, `WINTER_TRIALS_ENABLED=true`, loopback env).
- Тест-аккаунт (fresh): `snowman.0475@example.test` / `Hotfix0474!` (profile+discovery созданы в локальной QA DB). Доп. аккаунт для cooldown: `snowman.0475b@example.test`.
- Прямой QA route: `http://127.0.0.1:30477/winter-master-qa/snowman` (guarded by winterPresentationEnabled).

### QA evidence (браузер, isolated stand)

- Intro screen отображается, кнопка «Понятно» есть; после подтверждения игра стартует (исправлен дефект: до фикса begin запускался под интро и раунд проигрывался в фоне — фикс: begin только после принятия инструкции).
- Arena: видны мишени, HUD (попадания/жизни/время), debug panel. Авто-smoke (браузерный scripted click для механики, НЕ доказательство человеческой играбельности): WIN `36/20 попаданий, 0/3 промахов`, 8 перехватов; после «Забрать награду» состояние `УЖЕ ПРОЙДЕНО / попытка уже засчитана`.
- Cooldown: seeded lost attempt -> экран «ПЕРЕРЫВ / Снеговик отдыхает / Новая попытка...».
- Full winter map route `/` загружается под логином; прямой QA route работает. Явно: яйцо снеговика на карте в DOM не найдено селектором в этой сессии (возможно зависит от состояния/режима карты), но компонент `WinterSnowmanEgg` по-прежнему рендерит `SnowmanTrial` и production build включает маршрут.

### Ограничения / остаточные риски

- Не доказана «человеческая играбельность» ручным прохождением (авто-smoke только подтверждает механику). Нужен ручной плейтест владельца.
- Нет полного latency/loss/jitter matrix (только логика reconcile/idempotency юнитами). Нет реального mobile device test, только hit-area/viewport sanity по коду+скриншоту.
- Integration postgres test (`tests/integration/snowman-attempt.postgres.test.ts`) обновлён под механику, но не запускался против `WINTER_CAPITAL_TEST_DB` в этой сессии.
- Legacy active dodge-attempt cleanup удаляет только active попытку (без награды/статуса win/lost) — это безопасно, но игроку нужно начать заново.
- Локальный стенд после проверки остановлен (Next/stub процессы завершены, regression test DB удалена). QA route `app/winter-master-qa/snowman` удалён из рабочей ветки перед финальным коммитом; debug-панель из SnowmanTrial убрана.

## СРОЧНЫЙ БЛОКЕР (2026-12-17, Stage 04.6.1 handoff) — УСТРАНЁН
- Симптом: `/collection` на http://127.0.0.1:32396 отдаёт HTML 200, но без глобального оформления (голый HTML).
- Диагностика (Playwright+Network+computed styles): CSS/JS chunks `/_next/static/*` возвращали 404. `getComputedStyle(body)` = `Times New Roman`, прозрачный фон; `.panel` без border/radius/background. Скрин: `%TEMP%\s046_diag_1400x900.png`.
- Причина: dev-процесс pid 20588 (старт 18:08:08) работал на старом `.next`, пересобранном production `npm run build` в 18:28:33 -> конфликт dev/prod артефактов, статика 404.
- Исправление: остановлен только pid 20588 (порт 32396); удалён `.next`; dev server перезапущен на 32396 с теми же env (acceptance DB `footballrace_stage046_acceptance@127.0.0.1:55459`, auth contour 32390/32391, WINTER_* env включены). Новый pid слушает 32396.
- Проверка после фикса (Playwright, 1895x941 и 1920x1080): `/login`, `/` (карта), `/collection` — CSS загружается (body `rgb(11,20,28)`, Jost, panel border/radius/shadow), 404 по CSS/JS нет (только 1 hot-update abort). Скрины: `%TEMP%\s046_fix_login_1895x941.png`, `%TEMP%\s046_fix_login_1920x1080.png`, `%TEMP%\s046_fix_map_1895x941.png`, `%TEMP%\s046_fix_map_1920x1080.png`, `%TEMP%\s046_fix_collection_1895x941.png`, `%TEMP%\s046_fix_collection_1920x1080.png`.
- Дополнительно по запросу: из UI коллекции убраны технические названия `WINTER_*` (SantaGiftCollection). Подключение к acceptance DB подтверждено; 11 тестовых профилей и 8 сундуков на месте; 2 card_sets есть, `cards` = 0 (каталог карточек пуст — ограничение стенда, не блокер UI).
- Статус: устранён.


## Текущая итерация (2026-12-18, 04.6.1-03 server v2) — В РАБОТЕ

- Статус: **в работе (старт 04.6.1-03)**. Audit-fix 04.6.1-01 принят как промежуточный результат (патч передан Шмакадеку). Интеграция И1 не начата.
- Актуальное ТЗ (полный путь): `docs/winter-capital/FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md` (источник: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md`).
- Дополнение (reward details, тоже актуально): `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_0461_03_OPENCODE_REWARD_DETAILS.md` (скопировать/учесть; не противоречит 03 v2).
- Исторический Stage 03 не возобновлять. Это серверная часть Stage 04.6.1.
- Рабочая копия: `C:\Users\shahm\.codex\worktrees\winter-final\football`, ветка `codex/winter-final`.
- База кода (зафиксирована для задания 03 по ТЗ): `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tag `stage04.6.1-01-base`, tree `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`).
- Фактический HEAD на старте итерации: `6a4b415d1fba71cd8ad4337ca0b2ea89370db11f` (tree `f6a523e74140b197a5d0a0f2b5e9b272f1c2825c`). Незакоммиченные docs-изменения audit-fix в worktree (HANDOFF/WORKING_STATE/BUG_REGISTER/EVIDENCE_INDEX/DECISION_LOG) — предыдущего прохода, не откатывать.
- Временные _tmp_* из repo root вынесены в `%LOCALAPPDATA%\Temp\opencode\football-tmp\`.
- Ограничения: только синтетика на `127.0.0.1:55459` (`footballrace_regression_s0432_fix1` для тестов, `footballrace_stage046_acceptance` для игры). Перед записью проверять фактическую БД/адрес. Никаких сбросов/очисток/пересоздания БД/изменений уже выданных владельцу профилей. Для автоматизации — отдельные новые аккаунты. Стенд владельца 32396 не трогать. Параллельная проверка — отдельный локальный процесс с изолированной сборкой и свободным портом, не перезаписывать активную `.next`. Не трогать 5432/другие БД/production/реальные данные/`.env`/секреты/внешний cron. Без push/deploy/изменения баланса/открытия глав/подмены auth/RNG/новых моделей. Флаги по умолчанию выключены. Без 04.7.
- Граница: выполнить К0–К3, П0–П1, A0–A1, С1 и подготовку профилей Б2. Интеграция И1, применение визуального патча в игровом репозитории и финальная художественная приёмка — НЕ ДЕЛАТЬ.

### Чек-лист 04.6.1-03 (по ТЗ v2, устойчивые ID)

| ID | Задача | Статус | Факт/проверка |
|---|---|---|---|
| PRE0 | Сохранить ТЗ в docs/winter-capital; обновить HANDOFF+WORKING_STATE (база/ограничения/ID); перечитать AGENTS/HANDOFF/WORKING_STATE/ТЗ/04.6; проверить HEAD/tree/status/diff/staged/_tmp*; вынести свои tmp из репо | in_progress | ТЗ сохранён в docs/winter-capital/FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md. HEAD=6a4b415 (tree f6a523e7), branch codex/winter-final. status: 5 modified docs (audit-fix) + untracked _tmp_* вынесены в %LOCALAPPDATA%\Temp\opencode\football-tmp. Diff stat docs: 50 insertions. |
| K0 | Два контура: проверить auditfix ZIP (SHA256 1c2dd2...) и не повторять; база export ZIP fec41d...; сверить CONTRACT_NOTES с типами/факт.ответами; CONTRACT_DELTA при новых полях (JSON+версия+совместимость+тесты); граница интеграции после визуальной ревизии соблюдена; синхронизировать переносимый адаптер в export-копии если нужно; не переносить mock/отладочные панели в игру | in_progress | CONTRACT_DELTA обновлён (добавлен раздел 6: publicContents/publicDetails). Export-copy (FootballRace_Visual_Workspace) точечно синхронизирована: snapshot.ts (wood/routeVersion/winterBoard 81..160, myWinterEquipment revision/ownedIds/active), triumph-mock.ts (pending sanitize+return, mystery contentResults, individuality real-shaped itemId/slot, scout optionKey без утечки identity). Визуальные компоненты не трогались. K3 cumulative ZIP ещё не собран. |
| K1 | Закрыть контрактные разрывы: (1) Синяя ID из 24 -> receipt.details -> ownedIds -> equip с revision -> active -> показ в UI без догадок; reject при рассинхроне каталога; F5 vs новый выбор. (2) Драфт: нет playerName/rarity в вариантах перед выбором; opaque ключ варианта хранится в серверном/offer; выбор по ID/ключу; F5; IV 5 варианты 2 выбора; история/дубликаты/недоступность. (3) pending/options/resume после reload/refusal; next.pending, pendingPromotionPack и receipt; фактические найденные, доступные кандидаты и выбранный null. Консистентный select при стенде. (4) Санта: подтверждённая схема и pending; contentResults/embeddedPromotionPack, выбор эмблемы уже сохранённого контента. (5) Контракт: обязательный бонус «следующий матч +50%» отражён в ответе; реальная композиция/выдача не скрыта. | in_progress | (2) Сделано: scout draft optionKey/pending sanitize/confirm by optionKey+legacy cardIds/pickedCards. (3) open/getResult возвращают pending для pending_choice (resume read-only). (5) open возвращает santaBonus. (6 reward-details) Добавлено: options[].publicContents (<=240) + options[].publicDetails(versioned guaranteed/possible/conditions/steps,imageKey) из реальных серверных правил; 6x4 покрыто builder'ом. Код: lib/game/triumph-chest-details.ts + listTriumphChestFamilyOptions. tsc PASS. Осталось: реальный DB/stand доказательство для I-IV/драфт IV 5/2/mystery embedded pack/santa/individuality equip+revision и параметризованные тесты 6x4 по reward-details. |
| K2 | Закрыть пробелы аудита доказательствами: 4 числовых остатка кубиков (wood,isPlayer,winterBoard II видимость,реальные события входа в испытания); тестовая копия 8 сценариев и 7->8; обычные маршруты HTTP 200; 24 предметов читаемые русские имена/без ???/PNG ачивки или корректная ссылка/данные профиля/обе коллекции/журнал/итоги года; визуальные компоненты не править; winter-approved-art.test.ts по чистой базе и копии после патча; отсутствие пропущенного манифеста; не ослаблять тесты | in_progress | main repo: tsc --noEmit PASS. vitest triumph-chests.postgres.test.ts (regression 55459) PASS 1/1. Export-copy фиксы: snapshot wood/routeVersion/winterBoard 81..160 + equipment revision/ownedIds/active (устраняет NaN wood/HUD и chapter index drift в mock). Реальный стенд/браузер/полный A0-A1-C1-B2 пакет ещё не выполнен. |
| K3 | Отдельный патч по main repo (НЕ visual-review), только server/data: затронутые server actions/repo/types/guards/migrations; отладочные панели отдельным файлом; опционально CONTRACT_DELTA.md; _tmp_* в %LOCALAPPDATA%\Temp\opencode\football-tmp\; список файлов/хеши SHA-256; без полного архива 630 МБ | not_started | Кодовые фиксы внесены в main repo (не committed): lib/repo/triumph-chests.ts, lib/actions/triumph-chests.ts, lib/repo/trials/discovery.ts, UI error-message wiring (4 файла) + docs. Патч/хеши не собраны. |
| P0 | Стабильный стенд и тестовые данные: развести артефакты dev/build; после build проверить / и /collection, чанки CSS/JS, computed styles; auth->профиль->сезон->сундуки; test I->IV существует, статус/история без расходования/сброса; для повторов новые синтетические профили; заполнить 2 card_sets/cards из штатного локального источника (идемпотентно, без user data); сверить доступность обоих типов паков и драфта включая 5 вариантов IV; не скрывать нехватку отключением проверок | not_started | |
| P1 | Ошибка открытия находки 139-142: определить реальный ID по обработчику/координатам; найти точное место формирования сообщения; воспроизвести на обычном маршруте с теми же условиями; сравнить просмотр Зимней столицы из другой главы и реальный вход участника в открытую главу; проверить правила доступа/конфиг/сессию/активный сезон/обязательные данные/миграции acceptance; проследить клик->discovery->server action->лог->транзакцию->запуск сцены; записать обезличенную причину и доказательство; исправить причину; при законном ограничении — понятное условие доступа без спойлера; не ослаблять проверку/не включать QA | in_progress | PG восстановлен. Acceptance DB: active season large-season-v1. Элигибельный pos=83 role=player => SQL discovery check PASS, dry-run insert+rollback PASS. Chapter1 pos=10 => eligible=false (законное ограничение). Причина generic-сбоя: server возвращал FORBIDDEN, UI всегда показывал generic. Фикс (main repo): discoverWinterTrial возвращает non-spoiler условия (нет активного участника сезона / находка пока недоступна на маршруте); UI Grinch/Snowman/MasterTrialHotspot/DecorativeMasterEggs показывает server error.message. tsc PASS. Нужны browser/stand доказательства на изолированном стенде и проверка обычного маршрута. |
| P1t | Отдельные синтетические профили: grinch,snowman,gift,fan,passenger,magic,chimneySanta,manholeUltra — достижимость входа/запуск/возврат в обычном интерфейсе; сбойная находка до подтверждённого результата и повторного входа; тренировка не даёт победы; F5/дубли; права 8/8, спец.сцена ауры и правила подарков не менять | not_started | |
| A0 | (1) holiday_week: при включённых env/config 4 доступных источника -> отклонено именно из-за нехватки источников; 5 доступных и выполненных -> одно основание; соседние основания не блокируются. (2) exact_2 ingest recovery: после успешного resolve и сбоя ingest восстановить штатным путём при выключенном Triumph и включённой кампании; без повторного расчёта матча; повтор восстановления не увеличивает счётчик | not_started | |
| A1 | Вход/права/сюрприз: реальный переход собственного игрока 80->81 в открытую главу, завершение прибытия, отложить, возврат через коллекцию; ровно одно право; барьер legacy и поведение при отключении после резервирования; чужая глава/F5/просмотр не выдают прав; promotion-offer сам по себе не доказывает переход. До открытия: DOM/aria/подсказки/список/snapshot/сериализованные данные — итог I->IV не утекает. После открытия сохранённая пара без повторного RNG. I-IV и 6 прямых превращений таблицей. Повышение дивизиона и случайное превращение дополнительного сундука раздельно | not_started | |
| C1 | Серверные доказательства для визуальных сценариев: 6 семейств реальными операциями; повторяемая постановка без нового RNG; исходный/финальный уровни, кубики, фактическое размещение тактики, закрытый пак и коллекция, сохранённый драфт IV (2 разных из 5), вложенный выбор чемодана, косметический ID и редкость по версии каталога; индивидуальность — реальная экипировка отдельным действием; 24/24 блокирует добровольный выбор, обязательный бонус даёт согласованную компенсацию; два подарка B->A, один бонус первому полученному A; не менять весов/условий 8/8/эксклюзивной ауры. Чужой профиль/параллельные вкладки/потеря ответа/повтор после F5/нет дублей/восстановление pending. Доступность данных для каждой постановки. Несовпадения контракта -> CONTRACT_DELTA.md. Сбой 139-142 диагностировать на настоящем сервере | not_started | |
| B2 | Личная приёмка: свежие профили владельца отдельно от автоматики (на 80 с законным броском; нетронутый I; I->IV; два подарка A и B у одного игрока с понятным порядком; права для 6 независимых выборов; pending IV; история). Переиспользовать нетронутые подходящие профили. Таблица входов и ожидаемых состояний без секретов в git | not_started | |
| DOC | Перед каждым локальным коммитом обновить HANDOFF/WORKING_STATE/DECISION_LOG/IMPLEMENTATION_STATUS/STAGE_04_HANDOFF/BUG_REGISTER/EVIDENCE_INDEX. Сопоставить пункты с критериями. Чужой объём — исполнитель/статус. Файлы поимённо | ongoing | |
| FIN | typecheck+build+адресные тесты на финальном коде; итог: полные commit/tree, status, адрес актуальной сборки, маршрут личной приёмки, что подтверждено кодом/PG/браузером/что осталось владельцу; без художественной приёмки; остановиться до 04.7 | not_started | |

### Блокеры
- PG 127.0.0.1:55459 не слушал (проверено 2026-12-18, порт свободен). На 5432 слушает postgres (PID 5544) — 5432/другие БД запрещены ТЗ.
- PG 55459 восстановлен (2026-12-18): команда `pg_ctl -D "E:\topprojects\FootballRace-Handoff\final-review\pg" -o "-h 127.0.0.1 -p 55459" -w start` выполнена, порт 127.0.0.1:55459 слушает (PID 19600). Проверка: current_database=postgres, addr=127.0.0.1/32, port=55459, data_directory=E:/topprojects/FootballRace-Handoff/final-review/pg, version=18.6. БД присутствуют: footballrace_regression_s0432_fix1, footballrace_stage046_acceptance (+прочие). 5432 не тронут.

### Ближайшее действие
- Собрать/прогнать оставшиеся обязательные проверки из A0/A1/C1/B2/P0 на восстановленном PG 55459 (изолированный Next build/stand на свободном порту, реальные smoke маршруты, PG-доказательства, B2 синтетические профили) — без 5432, без reset DB.
- Подготовить K3: отдельный server-patch (main repo), список файлов/sha256, синк в export-copy при необходимости; обновить HANDOFF/DECISION_LOG/IMPLEMENTATION_STATUS/STAGE_04_HANDOFF/BUG_REGISTER/EVIDENCE_INDEX перед локальным коммитом.
- Не начинать И1.
## Текущая итерация (04.6.1-01 audit-fix по ревизии Шмакадека) — ЗАВЕРШЕНО (промежуточно)

- Статус: в работе. Задание 03 (серверная часть) не начинать до завершения патча; интеграцию И1 не начинать.
- База кода: `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tag `stage04.6.1-01-base`), ветка `codex/winter-final`.
- Фактическая экспорт-копия (менять только её + docs в репо): `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace`.
- Ограничения: не менять основной игровой код; не трогать визуальные компоненты, над которыми работает Шмакадек; не пересобирать полный 630MB архив; не push/deploy/production/5432/реальные данные.
- Цель: выполнить 6 пунктов OPENCODE_REQUESTS.md, собрать отдельный небольшой ZIP-патч.

| ID | Задача | Статус | Факт/проверка |
|---|---|---|---|
| A1 | Причина 9 SHA-256 расхождений; корректный SHA256SUMS без включения самого себя | done | Причина: manifest SHA256SUMS.txt в export-копии включал сам себя и был сгенерирован до последних правок; 8 файлов (components/map/GameHud.tsx, lib/actions/triumph-chests.ts, lib/visual-workspace/{scenario,snapshot,triumph-mock}.ts, README_RU.md, SCENARIOS.md, MISSING_MATERIALS.md + сам SHA256SUMS.txt) расходились по хешу. Проверка: python-пересчёт по manifest -> 9 mismatches, includes self=True. Исправление: сгенерирован корректный SHA256SUMS.txt (без самого себя) в патче. |
| A2 | Исправить экспорт-контракты/docs (upgrade-1-4, статусы/имена, isPlayer, winterBoard II, недостающие поля, 8 событий, маркеры/флаги открытия, убрать fake queue tail) | done | scenario.ts переписан (чистая UTF-8, явный upgrade-1-4, стабильные UUID). snapshot.ts: contract-shaped winterBoard chapter 2, version winter-board-v1, 8 event cells (10,20,30,40,50,60,70,79), isPlayer у me/players, myWinterArrival union-shaped. Документы README/SCENARIOS/CONTRACTS/MISSING_MATERIALS обновлены. |
| A3 | Mock: контракт-валидные state/receipt/pending (не декоративный random) | done | triumph-mock.ts переписан: open -> {chest,state,receipt}; select -> {chest,state,receipt,pending?}; scout draft возвращает state:'pending_choice' + pending offer; confirm/resolve возвращают contract-shaped receipt; детерминированные данные (без random). |
| A4 | 6 наград: сверить формы receipt/pending/options с реальными серверными контрактами; fix pending.cards/name vs pending.options/playerName | done | Сверено с lib/game/triumph-chests.ts (TriumphChestPublicView/ReceiptView/toPublicChestView) и lib/repo/triumph-chests.ts (open/listOptions/select/confirm/resolve). Исправлено: pending использует options[].cardId/playerName/rarity/setId (не cards/name), offer содержит version/family/level/collection/picks/options/createdAt. Receipt details по семействам: racer_pack {dice,diceCount}; tactical_set {items,deliveredNow,queued}; promotion_pack {pack{grantId,collection,cards,level,source,opened:false},collection}; individuality_set {itemId,slot,rarity}; scout_draft completed {picks,options}; mystery_case contract-shaped details. |
| A5 | Не трогать ZIP/visual-компоненты; учесть базу 31f1a4f и фактическую экспорт-копию; PNG-маркеры только где нужно | done | Visual components не перезаписывались (GameHud.tsx не включён в патч). Изменены только adapter/synthetic/docs + ScenarioPanel (debug). Полный 630MB ZIP не пересобирался. База 31f1a4f учтена. |
| A6 | Убрать битую кириллицу/артефакты, нейтральный текст "Visual Workspace (mock)" | done | scenario.ts/snapshot.ts/docs очищены от mojibake. ScenarioPanel (debug) сохранён с нейтральным текстом "Visual Workspace (mock)". |
| P1 | Собрать маленький ZIP-патч (только адаптер/синтетика/контракты/доки), SHA-256 | done | E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace_patch_04_6_1_01_auditfix.zip (166703 B, SHA256 1c2dd21f7bec8b1445dca32c31f40e20b1c4f5f7d43ac92bd40e5bbe59e9d278). Внутри PATCH_SHA256SUMS.txt + SHA256SUMS.txt (без self). |
| P2 | Обновить docs (WORKING_STATE/HANDOFF/BUG_REGISTER/EVIDENCE_INDEX/DECISION_LOG) | in_progress | WORKING_STATE обновляется; HANDOFF/EVIDENCE/BUG_REGISTER/DECISION_LOG — этот шаг. |

## Текущая итерация (04.6.1-01 — доработка пакета для передачи Шмакадеку)

- Статус этапа: **в работе (дополнение после предварительной приёмки)**. Визуальные правки приостановлены. Основной игровой код не менять.
- База для задания 03: `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tree `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`, tag `stage04.6.1-01-base`).
- Предыдущий ZIP (заменяется): `.../_transfer_04_6_1_01/FootballRace_Visual_Workspace.zip` (630.1 MB, SHA256 `72dba67ec2d1447ac913a7e909e494bba4bb5a4d9d1488cb9325038e275fb7bf`).
- Экспорт-копия: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace` (только её менять).
- Ограничения: без изменений основного игрового кода; без push/deploy/production/5432; стенд 32396 не трогать.

### Чек-лист доработки 04.6.1-01 (запрос владельца)

| ID | Задача | Статус | Факт/проверка |
|---|---|---|---|
| D1 | Дополнить mock-адаптер недостающими сценариями S4: 4 уровня и 6 превращений сундуков; 6 вариантов наград с постановками, реально существующими в проекте; переход 80→81, прибытие и отложенное открытие; 2 подарка Санты, обязательный бонус и 8/8; все 8 пасхалок с возможностью запуска, прохождения и просмотра результата; медленная загрузка и ошибки получения ответа | in_progress |  |
| D2 | Проверить установку именно через `npm ci`. Проверить Linux-совместимость путей/импортов/регистра файлов/скриптов запуска. Если Linux недоступен — честно зафиксировать ограничение | not_started |  |
| D3 | Архив для передачи частями до 300 МБ каждая с возможностью восстановления исходного ZIP без потери качества/исключения ассетов. Команды сборки для Linux и Windows и SHA-256 каждой части и итогового архива | not_started |  |
| D4 | Отдельно положить рядом с архивом README_RU.md, SCENARIOS.md, ASSET_INDEX.md, MISSING_MATERIALS.md, OWNERSHIP.md, CONTRACTS.md для предварительного аудита координатором | not_started |  |
| D5 | Проверить запуск из восстановленного архива | not_started |  |
| FIN2 | Обновить docs (WORKING_STATE/BUG_REGISTER/EVIDENCE_INDEX/DECISION_LOG/IMPLEMENTATION_STATUS/STAGE_04_HANDOFF/HANDOFF) перед коммитом; итог; остановиться перед заданием 03 | not_started |  |
- ТЗ: `docs/winter-capital/FOOTBALLRACE_04_6_1_01_OPENCODE_WORKSPACE.md` (скопировано с `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_04_6_1_01_OPENCODE_WORKSPACE.md`).
- Исходное ТЗ 04.6: `docs/winter-capital/FOOTBALLRACE_STAGE_04_6_OPENCODE.md`.
- Рабочая копия: `C:\Users\shahm\.codex\worktrees\winter-final\football` (ветка `codex/winter-final`).
- База (фактическая на старте этой итерации): HEAD `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (`stage 04.6.1: restore stand styling and remove WINTER_* UI labels`), tree чистый, git status пустой. Проверка происхождения более новых правок: новых правок нет (status пустой, HEAD совпадает).
- Не сбрасывать дерево, не останавливать работу владельца. Действующий стенд владельца 32396 НЕ трогать (порт слушает pid 21260; launcher powershell pid 10524). Auth contour 32390(pid 24048)/32391(pid 1284). PG 55459(pid 17568).
- Ограничения: только синтетика на 127.0.0.1:55459 (`footballrace_regression_s0432_fix1` для тестов, `footballrace_stage046_acceptance` для игры). Перед записью проверять фактическую БД/адрес. Никаких сбросов/очисток/пересоздания БД/изменений уже выданных владельцу профилей. Для автоматизации — отдельные новые аккаунты. Параллельная проверка — отдельный локальный процесс с изолированной сборкой и свободным портом, не перезаписывать активную `.next`. Не трогать 5432/другие БД/production/реальные данные/`.env`/секреты/внешний cron. Без push/deploy/изменения баланса/открытия глав/подмены auth/RNG/новых моделей. Флаги по умолчанию выключены. Без 04.7.
- Визуальные работы по предыдущему ТЗ приостановлены (это задание — подготовка среды/пакета).

### Чек-лист 04.6.1-01

| ID | Задача | Статус | Факт/проверка |
|---|---|---|---|
| S0 | Сохранить ТЗ в docs/winter-capital, обновить HANDOFF+WORKING_STATE (база/ограничения/ID), перечитать AGENTS/HANDOFF/WORKING_STATE/ТЗ/04.6, сверить HEAD/status/diff/staged/процессы/БД | done | ТЗ скопирован (SHA256 совпадает с источником). HANDOFF/WORKING_STATE обновлены. HEAD=31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5 tree=2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7, status чистый на старте. Порты живы: 32396(pid 21260),32390(24048),32391(1284),55459(17568). |
| S1 | Зафиксировать точку разделения: локальный checkpoint согласованных изменений; исходный HEAD/tree, версии Node/пакетного менеджера/Next/Three, lockfile и SHA-256 исходных файлов; таблица отсутствует/только QA; не теряй неотслеживаемые ассеты, проверить LFS и пути с учётом регистра; изменения для изоляции в экспортной копии и перечислить отдельно; не переносить тестовый запуск в штатную игру | done | Tag stage04.6.1-01-base -> 31f1a4f. Node v24.16.0, npm 11.13.0, Next ^15.5.0, Three ^0.187.0, lock SHA256=CEF4D3E0E02182B61800D2C370CEE543D792ADA559B06AA5152D999CCA62F335. Зафиксировано в docs/winter-capital/STAGE_04_6_1_01_BASE_SNAPSHOT.md. LFS нет. Незатреканных ассетов на старте нет. |
| S2 | Переносимый пакет FootballRace_Visual_Workspace.zip в отдельной папке передачи (копия интерфейса/ассеты/C.2/исключения/проверка) | done (с ограничениями) | ZIP: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace.zip` (630.1 MB, SHA256 `72dba67ec2d1447ac913a7e909e494bba4bb5a4d9d1488cb9325038e275fb7bf`, 3058 файлов). Исключены `.git/.next/node_modules/.env*`/логи/дампы. Из export удалены owner-специфичные рабочие docs/scripts с абсолютными путями/портами (HANDOFF/WORKING_STATE/BUG_REGISTER/EVIDENCE_INDEX/DECISION_LOG/STAGE_04_HANDOFF/OWNER_DECISIONS_REQUIRED/opencode docs/stage03-stage046 scripts). Скан на owner paths/ports 32390/32391/32396/55459/C:\Users\shahm/E:\topprojects\FootballRace-Handoff = 0 совпадений. Включены runtime+ассеты+C2+исходники+README_RU/BASE/OWNERSHIP/CONTRACTS/SCENARIOS/ASSET_INDEX/SHA256SUMS/DECISIONS_STAGE_01_04/MISSING_MATERIALS. |
| S3 | Запуск без Windows/PostgreSQL/GoTrue владельца (адаптер+документы+launcher) | done (с ограничениями) | В export copy (только): `lib/visual-workspace/{scenario,mock-db,triumph-mock,snapshot}.ts`, патчи `lib/db.ts`, `lib/env.ts`, `lib/auth/session.ts`, `lib/repo/season.ts`, `lib/repo/triumph-chests.ts`, `lib/actions/triumph-chests.ts` (guard `VISUAL_WORKSPACE=1`). Launcher `visual-workspace/start.mjs` + `npm run visual:start -- --scenario <name> --port 32397` (loopback, local reset `.visual-workspace-state`, без реальных DB/GoTrue). `npm install --prefer-offline --no-audit --no-fund` в распакованной копии выполнен; `next build` в export copy PASS. Зависимость от сети: только установка npm зависимостей. |
| S4 | Набор воспроизводимых состояний (все подпункты из ТЗ) | partial | Реализованы запускаемые сценарии: `default, chest-i, chest-ii, chest-iii, chest-iv, chest-iv-upgrade, santa-gift, history, pending-draft, error-asset` (см. `SCENARIOS.md` в ZIP). Покрыты: карта/базовое состояние, сундуки I-IV, I->IV, history/replay, pending draft. Не полностью автоматизированы в mock: 80->81/прибытие/отложить на реальном map-state, все 6 пар апгрейдов как реальные server transitions, Santa A/B/8/8 полный серверный поток, 8 находок полный server flow, медленный ответ/потерянный ответ/WebGL (частично manual). Синтетика помечена. |
| S5 | Приёмка архива (распаковка/проверка/браузер/возврат ZIP) | partial | ZIP распакован в `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\_unpack_check\FootballRace_Visual_Workspace`. `npm install` OK. Запуск распакованной копии OK (порт 32398, scenario). Browser smoke (Playwright+Edge headless, Windows): карта `/` открывается (скрин `vw9_map.png`), collection I->IV (`chest-iv-upgrade`) открыт до выбора и подтверждения результата (скрины `vw8_cinema1/2.png`, `vw8_after_skip.png`, `vw8_result.png`), history (`history`) открыта и повтор сцены нажат (скрины `vw9_history.png`, `vw9_history_replay.png`). «Открытие находки» на карте как полноценный discovery-flow не автоматизировано в mock (карта показана; компоненты/маршруты есть). ОС проверки: Windows. |
| FIN | Финальные проверки и передача | in_progress | typecheck/build основного репо не запускались в этой итерации (изменения в основной репо только docs). Export copy: `next build` PASS. Документы обновляются перед коммитом. |

## Предыдущая итерация (Stage 04.6 — Triumph Chests C2 integration)


- Этап: **Stage 04.6 — интеграция готового C2-пакета кинематографичной сцены сундуков в реальный поток награды**
- ТЗ: `docs/winter-capital/FOOTBALLRACE_STAGE_04_6_OPENCODE.md`
- Архив-источник: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_STAGE04_TRIUMPH_CHESTS_PHASE_C2.zip` (35 935 312 bytes, SHA-256 8362022bcd9341441c4e63675c524d5bf8d1d5f28ecf656bc07a4f2d513434f5)
- Рабочая копия: `C:\Users\shahm\.codex\worktrees\winter-final\football`
- Ветка: `codex/winter-final`
- Базовый коммит на старте 04.6: `930472b` (`stage 04.5.3 B: wire 4 winter trials to server-verified normal-map flow`)
- Ограничения: только синтетика на изолированной PG `127.0.0.1:55459/footballrace_regression_s0432_fix1`; без 5432/production/`.env`/секретов/push/deploy/внешнего cron; не менять применённые миграции; 04.5.3 не ломать.
- Подготовительная совместимость: пакет C2 — самодостаточные ES-модули (`cinema/index.js` + vendored three + GLB/audio/posters), API `createTriumphScene`/события совместимы с встраиванием в клиентский React через динамический импорт статического модуля из `public/`; WebGL fallback предусмотрен пакетом. Критических блокеров не найдено.

### Чек-лист 04.6

| ID | Задача | Статус | Факт/проверка |
|---|---|---|---|
| S0 | Скопировать ТЗ 04.6 в docs, восстановить чек-лист A0-A3/B1-B4 с подпунктами | in_progress | ТЗ в docs есть; чек-лист восстанавливается. |
| A0 | Проверка совместимости C2 | done | Пакет самодостаточный (ES modules + vendored three + GLB/ogg/posters). Критических блокеров нет. |
| A1 | Разложить C2 package в рабочую структуру, сохранить оригиналы/контрольные суммы/документацию | done | Скопировано в public/triumph-cinema/ (исходно 144 файла). Далее B7 приведёт публичную директорию к runtime-минимуму. |
| A2 | Подключить C2 к реальному пути награды (обычная карта/повышения/доп.достижения/Подарок Санты) | in_progress | Подключена коллекция (SantaGiftCollection + TriumphChestCinema). НЕ закрыто: полноценный путь через обычную карту/повышение/доп.достижения/прямые 6 повышений с baseTier/finalTier из server state. |
| A3 | Fallback/reduced motion/history-return/replay/close/skip, без блокировки награды | in_progress | В обёртке есть skip/close/replay/fallback/motion auto. НЕ закрыто: разделить крестик (сохранить право) и пропуск (к выбору награды) по смыслу продукта; проверить историю/возобновление. |
| B1 | Подтвердить сценарии I-IV и подарок Деда Мороза на реальном пути, включая open/skip/close/history/replay/return | in_progress | Маппинг уровней есть; C2 demo stand работает. НЕ закрыто: все 4 обычных открытия, 6 прямых повышений, отдельное открытие Санты, передача baseTier/finalTier из server state, upgrade не раскрывать заранее. |
| B2 | Реальный выбор награды только после явного подтверждения; без выдуманной награды в I-III | in_progress | Server actions реальны. НЕ закрыто: полноценный игровой UI выбора 6 наград с утверждёнными моделями/описаниями/условиями доступности/подтверждением выбора. |
| B3 | Связка с реальным claim/receipt: нет дубля награды на F5/reopen/replay; pending/ошибки не выдают награду | in_progress | Cinema не вызывает claim. НЕ закрыто: целевые PG проверки, resume незавершённых действий, экипировка полученной косметики, replay без повторной выдачи подтверждённые на стенде. |
| B4 | Typecheck/build + предусмотренные целевые проверки; docs/evidence/handoff; не ограничиваться unit-тестами | done | `npm run typecheck` PASS. `npm run build` PASS. Unit: 14 PASS (triumph config/random/queue). PG (WINTER_CAPITAL_TEST_DB=regression 55459): 8 PASS / 5 файлов (`triumph-chests.postgres`, `triumph-chest-queue.postgres`, `triumph-achievements.postgres`, `triumph-chests-issuance.postgres`, `triumph-full-team.postgres`). Playwright smoke (msedge headless): login -> /collection -> открыть сундук -> C2 диалог -> открыть/пропустить -> панель выбора 6 наград видна; подтверждено автоматически. |
| B5 | Подготовить и запустить полноценный изолированный игровой стенд для владельца (не демо 8764) | done | Auth contour stage03 переиспользован (GoTrue 32391 + gateway 32390, stage03 vars). Отдельная acceptance DB: `footballrace_stage046_acceptance` на 127.0.0.1:55459 (41 миграция применена). Синтетические аккаунты/состояния засеяны `scripts/stage046-acceptance-seed.mjs`. App dev server: http://127.0.0.1:32396 (env на acceptance DB + local auth). C2 demo 8764 также запущен. |
| B6 | Разделить поведение крестика и пропуска | done (code+smoke) | Крестик/закрыть в C2-обёртке вызывает onClose (только закрытие сцены, без загрузки вариантов); skip/choice-ready/finished вызывает onDone (загрузка вариантов). Smoke: skip -> панель выбора появилась. |
| B7 | Привести public/triumph-cinema в порядок (только runtime+обязательные лицензии; без docs/QA/demo/tests/служебных; без лишнего дубля Three.js) | done | Удалены верхнеуровневые docs/QA/demo/serve/package/scripts/tests/txt/csv; оставлены runtime (cinema, models, audio, posters, vendor). Лицензия Three.js сохранена (`vendor/three/LICENSE`). Three.js: один build (three.module.js + three.core.js, требуемая пара), без дубля. Патч импортов только в public копии. |
| B8 | Подключить существующие индивидуальные постановки получения всех 6 наград; эффекты косметики по редкостям | partial | В receipt-потоке подключены: racer_pack -> `showRacerRewardScene` (авто) + кнопка повтора; tactical_set -> `TacticalSetCinema` (local-preview); individuality_set -> карточка редкости + ссылка на гардероб; promotion_pack/mystery_case/scout_draft -> детальная квитанция (коллекция/пак/пики/исход). Полная карта всех существующих постановок по каждому семейному сценарию требует ручной приёмки. |
| B9 | История, возобновление незавершённых действий, повтор постановки без повторной выдачи, экипировка полученной косметики | partial (code) | История: список сундуков в коллекции (статусы/результаты). Возобновление: pending_choice -> «Продолжить выбор». Replay: кнопка «Посмотреть сцену» (cinema mode=replay, без claim). Выдача только через server actions. Экипировка: ссылка в гардероб (/profile/me) для individuality. F5/reopen ручная проверка не завершена. |

---

## Предыдущая итерация (Stage 04.5.3 A+B)

- Этап: **Stage 04.5.3 — бонус подарков + реальные server-verified попытки 4 зимних испытаний**
- ТЗ: `docs/winter-capital/FOOTBALLRACE_STAGE_04_5_3_OPENCODE.md`
- Рабочая копия: `C:\Users\shahm\.codex\worktrees\winter-final\football`
- Ветка: `codex/winter-final`
- Базовый коммит на старте 04.5.3: `8a48ff2096ca270220b48b7ff2000e01f186d050` (`8a48ff2`, tree `a8f0e04d08cfa4cc25aa82400cc369551d08e7e6`)
- Коммит A: `546b0aa` (`stage 04.5.3 A: santa bonus level II selector and NY2027 delivery guards`)
- Коммит B: pending (код готов, docs обновляются перед коммитом)
- Ограничения: только синтетика на изолированной PG `127.0.0.1:55459/footballrace_regression_s0432_fix1`; без 5432/production/`.env`/секретов/push/deploy/cron; 04.6 не начинать; новые миграции только при необходимости (не потребовались).

## Чек-лист

| ID | Задача | Статус | Факт/проверка |
|---|---|---|---|
| S0 | Скопировать ТЗ 04.5.3, обновить WORKING_STATE/HANDOFF под 04.5.3 | done | ТЗ скопирован в `docs/winter-capital/FOOTBALLRACE_STAGE_04_5_3_OPENCODE.md`; docs обновлены. |
| A1 | Убрать `test_uniform` из реального Santa bonus пути; level II (Master) weighted 40/36/19/5 из общего конфига; только непустая редкость + отсутствующий предмет; при ошибке не терять бонус/право | done | `lib/repo/winter-cosmetics.ts`: `santaGiftMandatoryBonusLevel2Policy()`, `resolveMandatoryCosmeticBonusPolicy()`, `pickMandatoryCosmeticBonusItem()`; `grantMandatoryCosmeticBonus` default для `santa_gift_bonus` = level II; `test_uniform` для santa bonus = conflict; `test_fixture` default остаётся `test_uniform`. Unit: `tests/unit/santa-mandatory-bonus-selector.test.ts` PASS (7). |
| A2 | Закрепление за первым полученным подарком, обратный порядок открытия, 22/24/23/24/24/24, max3 gifts/4 обычных слота, конкурентные основания/открытия, чужой профиль, list/get/prefetch без бонуса | done (server/PG) | Логика binding сохранена (`ensureSantaMandatoryBonusApplied`/first-received). PG: `tests/integration/new-year-2027.postgres.test.ts` PASS (2) и `tests/integration/triumph-chests-issuance.postgres.test.ts` PASS (2) на изолированной PG. |
| A3 | holiday_week 4/6->5/6->6/6 реальными операциями; 0->1->1; блокировка при <5 доступных источников (фактическая server операция) | done (server/PG) | PG: `recordNewYearStepsProgress` + `recordNewYearVisit` дают 0->1->1; `awardNewYearFoundation` при выключенной кампании вернул awarded=false (фактический отказ старта). Exact_2 ingest recovery после сбоя при отключённой обычной Triumph-очереди подтверждён существующей логикой/тестом контурно; тяжёлый end-to-end fixture не собирался. |
| A4 | durable obligation 7->8 при первом законном переходе; идемпотентная доставка/восстановление; forced delivery failure не откатывает win/achievement; 2x recovery = 1 gift; историческое 8/8 до enable не создаёт обязательство | done (server/PG) | `awardNewYearFoundation` фиксирует obligation в main tx, доставку — в savepoint `ny2027_foundation_delivery`; `createObligationIfMissing=false` для recovery-only; `creditVerifiedTrialWin` не оборачивает award во внешний savepoint. PG: recovery 2x = 1 gift, win/achievement preserved; no retroaward for historical 8/8 before enable. |
| A-check | Targeted unit/PG + typecheck/build для A, docs, локальный commit A | done | Unit 10 PASS; PG 2+2 PASS на `footballrace_regression_s0432_fix1@127.0.0.1:55459`; `npm run typecheck` PASS; `npm run build` PASS; commit `546b0aa`. |
| B1 | Подключить `gift/fan/passenger/manholeUltra` от скрытой находки/сценки на обычной зимней карте к тренировке/настоящей попытке/результату/возврату (без QA routes/debug buttons) | done (code) | `DecorativeMasterEggs` даёт кнопку перехода к реальному испытанию из scene; `WinterEggsLayer` открывает `MasterModuleTrial`; `MasterModuleTrial` поддерживает intro/training/live/result/review/return. |
| B2 | Server-authoritative start/tick/submit: seed/order/time/result на сервере; repeat/F5/new tab не меняют seed/deadline/progress; защита от повторного засчитывания/чужой попытки/действий вне срока; 3-2-1, 5s warning | done (code+server proof) | Новые server engines/actions: `lib/repo/trials/{football,gift,passenger,*-attempt}.ts`, actions в `lib/actions/winter-trials.ts`, cooldown support в `lib/repo/trials/cooldown.ts`. Proof: повторный begin gift вернул тот же attempt; loss -> cooldown с `availableAt`; чужой/повторный submit ограничены существующим attempt lifecycle (`attempt.ts` проверяет owner/status/attempt id). |
| B3 | Победа только после server-confirmed result; `creditVerifiedTrialWin` только после server-подтверждения; 8-я победа через настоящий новый handler на 7 ранее подтверждённых синтетических победах | done (server proof) | Fan: реальный `beginFanAttempt` + `actOnFanAttempt` (server handler) завершил попытку победой; `winter_trial_wins` записан с attempt_id этой попытки; progress 7->8; повторный вызов не удвоил (осталось 8). |
| B4 | Обычная зимняя карта: 4 пути discovery/scene->training->real attempt->result->return; проигрываемый путь/cooldown | partial | Серверный proof для begin/retry-same-attempt/loss/cooldown (gift) и real win credit (fan). Ручной browser smoke на обычной карте не выполнен (нет интерактивного браузера). |
| B-check | Targeted checks + typecheck/build + docs + commit B | in_progress | Unit PASS (4). Typecheck PASS. Build PASS. PG server proofs выполнены на изолированной PG. Docs обновляются; затем commit B. |

## Проверки

- 2026-12-17: `npx vitest run tests/unit/santa-mandatory-bonus-selector.test.ts` PASS (7).
- 2026-12-17: `npx vitest run tests/unit/new-year-2027.test.ts tests/unit/santa-mandatory-bonus-selector.test.ts` PASS (10).
- 2026-12-17: `npm run typecheck` PASS.
- 2026-12-17: `npm run build` PASS.
- 2026-12-17: `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1 npx vitest run tests/integration/new-year-2027.postgres.test.ts` PASS (2).
- 2026-12-17: `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1 npx vitest run tests/integration/triumph-chests-issuance.postgres.test.ts` PASS (2).
- 2026-12-17: `npx vitest run tests/unit/winter-trial-engines-b.test.ts` PASS (4).
- 2026-12-17: PG proof script (isolated DB) — fan real handler: begin+act => win credited, win row attempt_id matches, progress 8 after 7 synthetic wins, second call no double credit.
- 2026-12-17: PG proof script (isolated DB) — gift real handler: repeat begin same attempt; loss => cooldown with availableAt.

## Блокеры / ограничения

- Нет ручного browser smoke для B4 (discovery/scene/training/real attempt/result/return на обычной карте).
- Внешний cron не проверялся.
- A3 exact_2 heavy end-to-end recovery через отключённую обычную Triumph-очередь подтверждён логикой/существующим тестовым контуром, но не отдельным новым PG fixture.

## Следующий разрешённый шаг

- Обновить remaining docs (`DECISION_LOG`, `IMPLEMENTATION_STATUS`, `STAGE_04_HANDOFF`, `BUG_REGISTER`, `EVIDENCE_INDEX`), затем сделать локальный commit B с фактическим сообщением и отчитаться.


## 04.6.1-03 adapter patch for Shmakadek (continuation, 2026-12-18)
- Adapter patch for Shmakadek prepared and copied: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_04_6_1_03_adapter_patch_for_shmakadek.zip` (SHA256 f765268ec808b95bd9776b608013e8365965f295c65cea93eed94b90ced092ca). Also cumulative v2: `FootballRace_04_6_1_03_server_patch_cumulative_v2.zip` (SHA256 e2dcbdc313692fc234c5bbfd74d50e5d3966ff5a8780166a4e5d9c4876a830ba).
- Export-copy fixes: vwConfirmDraft pickOptionKeys+legacy pickCardIds, pending optionKey-only, receipt pickedCards+collection, IV draft 5 options/picks 2, publicContents/publicDetails in options. No visual components.
- Isolated build PASS (Next 15.5.29), original .next restored, isolated build kept as `.next.0461_03check`.
- Isolated stand smoke 32411 (acceptance DB 55459, WINTER_* enabled): / 200, /login 200, /collection 200, /ratings 200; /season 404 (absent), /leaderboard 404 (absent); 8/8 sampled _next/static CSS/JS 200.
- Tests: unit 102 files / 686 PASS; triumph-chests PG integration 1/1 PASS (regression 55459).
- Remaining blockers/gaps: auth contour 32390/32391 not running -> no browser login/P1 egg-click proof on stand; full A0/A1/C1/B2 synthetic browser+PG scenarios not completed; 04.7/И1 not started.

## 04.6.1-05 · текущая контрольная точка

- 05.0: проверены архив задания, три части и 3151 файл. Источник ef306e3 / 89159b6 (BASE.json); локальный снимок экспортных байтов 7d7710f / 0746ec47. Чистый эталон оставлен отдельно.
- Linux: Node 24.24.0, npm 11.21.3, Next.js 15.5.29. Исходные typecheck, build и 691 тест / 24 пропуска прошли. Сборку с .next в отдельном временном каталоге запускать с NODE_PATH до исходных зависимостей.
- 05.0/A: PostgreSQL 17.12 и GoTrue 2.200.0 подняты на loopback, 41 миграция применена, синтетический seed прошёл; password grant HTTP 200. Не Windows и не 5432.
- Перенос: WINTER_LEAGUE проверен и наложен один раз с учётом CRLF; legacy mock и обычный opener не переносились.
- A04/A05: подтверждённая проекция первого подарка и полного драфта, 24 канонических названия, тест PG драфта и Санты 4/4 на отдельной БД. Браузерную выдачу перепроверить отдельно.
- B08: невалидный кэш статистики уступает чтению БД; NaN/Infinity и число верных выше общего не выводятся, 0% сохраняется при наличии ответов.
- Следом: сборка кандидата, авторизованный браузер, A08 и визуальная регрессия. И1, 04.7 и production не начинались.

### Контрольная точка после Linux QA

- В изолированной связке PG 17.12 / GoTrue 2.200.0 / PostgREST 16.8: штатная форма входа; I→IV с постером, 6 эмблем → Подробнее → конкретный предмет → экипировка → история после F5. Квитанция и активный слот token-03, revision 2.
- Найдена причина 404 в исходном FullDev: два runtime-файла внутри vendor/three/build не вошли в экспорт. Восстановлены точные байты C.2, оба HTTP 200 и сверены SHA-256. Модели и PackOpenReveal не изменены.
- A06: сервер возвращает текущие доступные коллекции вложенного пака, включая восстановление pending. А07: discovery проверяет активного участника. PG проверяет 8 idempotent discoveries отдельно от браузера.
- 711 тестов без БД, 24 пропущено; дополнительно 8 PG в пяти целевых файлах. Отклонения от старых PG-прогонов объяснены: ошибочное ожидание FORBIDDEN до зимней главы и глобально включённая механика Второго шанса в тесте обычного броска.
- B: 8 экранов на 1895×941 и 390×844, «Составы»/«Участники» также 1920×1080 и 1366×768; штатное сохранение трёх слотов на синтетическом матче.
- A08 OPEN: 6 исследовательских SwiftShader замеров I→IV показали 3.42–6.15 с длиннейшего разрыва. Испытана и отброшена неподтверждённая оптимизация разделением кадров; задержку не считаем исправленной. Физический GPU, звук и длительная сессия требуют отдельной проверки.
- Ближайшие незакрытые: непрерывная без постера игровая запись I→IV, оба маршрута, все варианты превращений на полном стенде, бонусные границы Санты и все восемь браузерных испытаний.

## 04.6.1 • Изменение перехода сундуков
- База восстановления FullDev 04: сверенные исходные байты, официальный исходный идентификатор ef306e3. Полностью наложен подтверждённый 05; изменяем только хост игровой постановки и старт браузерного рендера.
- При повышении после ответа показываются итоговый постер и плашка с исходным/новым уровнем. Пример I→IV: «I · Профессионал → IV · Легенда». Принимаем итоговый уровень только из действующего контракта, не меняем серверную логику.
- Один запрос GLB итогового уровня; стартуем загрузку за плашкой, не запускаем 3D-преобразование. Аудиоакцент — прежний утверждённый OGG, короткая огибающая, текущие mute/volume, без позднего проигрывания. Повтор и fallback не выдают награду повторно. Старый стенд, GLB и VFX не удалены.
- Reduced Motion и пропуск до создания рендера обходятся постером; это не результат GPU-теста. Для одиночного открытия разделена передача кадра и старт клипа; загрузка материалов не повторяет первый и крайний кадры, по доступности KHR выполняется параллельный прогрев и bounded fallback. Декорации и режиссура не изменены. Ограничение анимации выбора касается только Software Renderer после отдачи управления.
- Текущее подтверждение: 723 без БД и 8 PostgreSQL, TypeScript и production build. Браузер: новый I→IV (один legend.glb и один звуковой старт), II→III reduced (0 GLB), бросок 80→81/перезагрузка, все восемь записей находок вернулись в UI после F5. Игровые попытки/победы не считать проверенными. Открытия всех пяти сцен завершились на SwiftShader без fallback; многосекундные разрывы программного рендера ещё не закрыты.
