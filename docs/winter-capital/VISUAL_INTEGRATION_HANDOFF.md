# Winter Capital — handoff визуальной интеграции (FINAL MASTER BUILD)

Контрольная точка для передачи визуальной интеграции автору FINAL MASTER BUILD. Разработка визуальной части на этом шаге приостановлена. Новые функции не добавлялись; выполненная серверная работа не откатывалась.

## Точная точка кода

- Репозиторий (изолированная копия): `E:\topprojects\FootballRace-Handoff\winter-capital-integration\football`
- Ветка: `codex/winter-capital-integration`
- HEAD: `19138115007aaa8dfbf80c4224bdb95660b0607f` (`1913811 docs: record camera-zoom visual fix and postgres blocker`)
- Предыдущие релевантные коммиты: `077ff96` (camera zoom sync), `97c83d5` (hover/active + comparison artifacts), `0bc4c9c`, `4376074`, `2ffbb6c`.
- Рабочее дерево на момент handoff: только локальные служебные артефакты `.opencode/` и `opencode.jsonc` (не коммитились). Изменений кода/документации интеграции вне коммитов нет.
- Remote: отсутствует. Push/deploy не выполнялись.

## Что передаётся (состояние)

- Визуальный слой пасхалок Grinch/Snowman подключён через единый R3F overlay поверх `.map-canvas` (код есть, сборка проходит). Визуальная приёмка на залогиненной зимней карте после фикса камеры **не подтверждена** из-за недоступности локального PostgreSQL 55439.
- Серверная часть зимних испытаний/обнаружения, существовавшая до этого handoff, сохранена без отката: discovery + Grinch/Snowman/Magic/ChimneySanta actions и ранее проверенные trial/discovery сценарии.
- Основной проект FootballRace и production не затрагивались.

## Архитектура `WinterEggOverlay`

Файлы:
- `components/winter-eggs/WinterEggOverlay.tsx` — 3D overlay.
- `components/winter-eggs/WinterEggsLayer.tsx` — координация overlay + DOM hit areas.
- Подключение: `components/map/GameHud.tsx` рендерит `WinterEggsLayer` внутри `.map-canvas` только когда показывается зимняя глава и есть `winterTrialDiscoveries` (либо временный debug-режим `?eggDebug=1`).

Модель рендера:
- Один прозрачный `Canvas` (`@react-three/fiber`, orthographic, `alpha: true`, `antialias`, `dpr [1,1.5]`) в абсолютно позиционированном слое `.winter-egg-overlay-layer` поверх карты. Отдельный Canvas на объект не используется.
- Камера: ортографическая, вид сверху (`position [0,16,0]`, `up [0,0,-1]`, `lookAt(0,0,0)`), `near/far 0.05/60`. Мир фиксирован `20 x 10` (WIDTH/HEIGHT), как в Master.
- Привязка к карте: координаты `(u,v)` из конфигов Master переводятся в world-координаты `[(u-0.5)*WIDTH, h, (v-0.5)*HEIGHT]` (функция `point`). Масштаб объекта — `size` из Master-конфига.
- Реестр текущих объектов: `EGGS = [grinch, snowman]` (оригинальные компоненты `Grinch`/`Snowman`, данные из `grinch-egg.ts`/`snowman-egg.ts`).
- Состояние анимации: `Driver` хранит `EggVisualState` в `ref` (`phase`, `elapsed`, `time`, `reduced`, `frozen`, `aimX/aimZ`) и обновляет его в `useFrame`. Для `active` elapsed синхронизируется с `performance.now() - activeStartedAt`, чтобы старт анимации совпадал с активацией из UI.
- Свет: `hemisphereLight` + тёплый `directionalLight` (параметры в коде overlay).
- Интерактив: DOM-слой оставлен отдельным. `WinterGrinchEgg`/`WinterSnowmanEgg` отвечают за hit area, discovery action, dialog/trial UI и сообщают `onHover`/`onSceneActive` в `WinterEggsLayer`; layer передаёт `activeEgg/hoveredEgg/activeStartedAt` в overlay. Это сохраняет pan/zoom карты и существующий DOM-поток испытаний.
- SSR: overlay загружается через `next/dynamic(..., { ssr: false })`.

Временный QA-режим (не штатный):
- `?eggDebug=1` (в `GameHud`) обходит gate зимнего snapshot/discoveries и монтирует слой.
- В `WinterEggsLayer` debug циклически переключает forced phase (`active/hover/idle`) для визуальной проверки; overlay получает `debugForceAll`. Режим предназначен только для отладки, не для обычной игры.

## Выполненные исправления камеры

Проблема: в первой версии overlay `zoom` был захардкожен под высоту canvas 2048px (`204.8`), а реальный `.map-canvas` имеет layout-размер, который меняется (в наблюдении ~849px высотой). Это давало неверную проекцию/масштаб и могло приводить к «невидимости»/несовпадению объектов на карте.

Исправление (`077ff96`):
- На `onCreated` zoom вычисляется от фактического размера canvas: `camera.zoom = size.height / HEIGHT` (HEIGHT=10 world units).
- Добавлен `CameraSync` (`useFrame`): при изменении размера canvas пересчитывает zoom, заново выставляет позицию/`up`/`lookAt` и вызывает `updateProjectionMatrix()`.
- Камера явно устанавливается в top-down ориентацию (`up [0,0,-1]`, `lookAt(0,0,0)`).

Проверка после фикса (фактическая):
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- Браузерная smoke-проверка `http://127.0.0.1:32192/?eggDebug=1` (гостевой режим, без БД): overlay canvas создан, 2 hit-area присутствуют, debug-скриншоты сохранены.
- Не проверено после фикса: залогиненная зимняя глава, side-by-side с Master на зимней карте, hover/click/zoom/pan на живом зимнем snapshot (блокер — Postgres 55439 недоступен).

Артефакты:
- `docs/winter-capital/qa-screenshots/debug-egg-overlay.jpeg`
- `docs/winter-capital/qa-screenshots/debug-egg-overlay-fixed-camera.jpeg`
- `docs/winter-capital/qa-screenshots/debug-grinch-closeup.jpeg`
- `docs/winter-capital/qa-screenshots/debug-snowman-closeup.jpeg`
- Ранее сохранённые сравнения: `integration-full-map.jpeg`, `integration-grinch-map.jpeg`, `integration-snowman-map.jpeg`, `master-full-map.jpeg`, `master-attractions-view.jpeg`.

## Серверные контракты пасхалок (текущее состояние)

Файлы: `lib/actions/winter-trials.ts`, `lib/repo/trials/discovery.ts`, `lib/game/winter-trials.ts`, trial repos в `lib/repo/trials/*`.

Общий guard:
- `requireTrialPlayer()`: требует `DATABASE_URL` и feature flag `WINTER_TRIALS_ENABLED`; требует авторизованного viewer; запрещает `spectator`; возвращает `profileId`. Ошибки домена — `AppError.toJSON()`, неожиданные — `CONFLICT_RETRY` (с логом).

Discovery:
- Action: `discoverWinterTrialAction(input)`.
- Вход: `{ trialId }`, `trialId` валидируется zod по `WINTER_TRIAL_IDS`.
- Допустимые id (8): `grinch`, `snowman`, `gift`, `fan`, `passenger`, `magic`, `chimneySanta`, `manholeUltra`.
- Поведение: транзакция; блокировка строки игрока (`for update of p`); проверка, что профиль не spectator и находится в активном сезоне `large-season-v1` на позиции >= `WINTER_CHAPTER.firstCell` (81). Вставка в `winter_trial_discoveries` idempotent (`on conflict (profile_id, trial_id) do nothing`); повтор возвращает существующую запись. Фальсифицированный вызов без прогресса карты отклоняется (`FORBIDDEN`).
- Чтение: `loadTrialDiscoveries` возвращает список `trial_id` для snapshot/UI.

Испытания (server actions подключены):
- Grinch: `beginGrinchTrialAction()`, `answerGrinchTrialAction({ attemptId: uuid, answer?: { index: 0-2, value } })`.
- Snowman: `beginSnowmanTrialAction()`, `playSnowmanTrialAction({ attemptId, action?: move{lane 0-2, sequence} | throw{id 0-35|null, sequence} })`.
- Magic: `beginMagicTrialAction()`, `playMagicTrialAction({ attemptId, action?: { round 0-2, position 0-7, rune 0-5 } })`.
- ChimneySanta: `beginChimneyTrialAction()`, `playChimneyTrialAction({ attemptId, action?: move|select|undo ... sequence })`.
- Все игровые действия выполняются в DB-транзакции (`db().begin`).

Правила/ограничения (существующая серверная логика, не менялась в этом handoff):
- Cooldown 4 часа, одна награда за испытание, прогресс/награды идут через trial/progress repos.
- `SECRET_HUNTER_METRIC = winter_trials_won`, `SECRET_HUNTER_ID = secret_hunter`.

Статус UI hookup:
- Подключены map hit-area + dialog/trial UI + actions: `grinch`, `snowman`.
- Server actions есть, map/UI hookup нет: `magic`, `chimneySanta`.
- В реестре/матрице, но полного map/UI hookup нет: `gift`, `fan`, `passenger`, `manholeUltra`.

## Состояние локального PostgreSQL

Ожидаемая локальная конфигурация (по `../auth-local/local-auth-vars.json`, значения секретов не фиксируются в документации):
- Postgres: `127.0.0.1:55439`
- DB: `footballrace_real_auth`
- Также используются локальные auth/rest роли (учётные данные в local-auth-vars, не переносить в docs).

Фактическое состояние на момент checkpoint:
- `Test-NetConnection 127.0.0.1:55439` => `False` (порт не принимает соединения).
- Приложение Next.js при запуске с локальными winter env падало по DB (`ECONNREFUSED 127.0.0.1:55439`), страница отдавала ошибки загрузки снапшота; login через локальный Auth невозможен.
- На машине наблюдался другой системный Postgres listener на `5432` (не тестовый кластер проекта).
- Локальные скрипты auth/app существуют (`../auth-local/start-app.ps1`, `start-auth.ps1`), но для проверки нужен поднятый postgres-test кластер на 55439.

Влияние на QA:
- Нельзя подтвердить визуал на залогиненной зимней карте/аккаунтах `winter-alpha`/`winter-beta`.
- Нельзя прогнать browser-flow discovery/trial на живом зимнем snapshot.
- Можно было проверить только build/typecheck и guest/debug рендер overlay.

## Что нужно сделать следующему агенту/автору Master (без расширения scope)

1. Поднять проектный Postgres на `127.0.0.1:55439` штатными локальными скриптами/процедурой репозитория; убедиться, что Auth gateway/GoTrue/PostgREST тоже живы.
2. Зайти `winter-alpha@example.test` (пароль в local-auth-vars/известный локальный тестовый пароль; не документировать секреты), открыть зимнюю главу.
3. Проверить Grinch/Snowman на зимней карте после фикса камеры: видимость, позиция, масштаб, hover, activation, zoom/pan, сравнение с Master runtime. Сохранить крупные скриншоты и короткие видео циклов.
4. Только после визуального подтверждения переносить оставшиеся 6 пасхалок в тот же `WinterEggOverlay`/registry.

## Ограничения

- Не трогать основной проект FootballRace и production.
- Не менять исходные архивы/ассеты.
- Не откатывать существующую серверную работу.
- Не масштабировать проблемную визуальную реализацию на остальные пасхалки до подтверждения Grinch/Snowman.
