# WORKING_STATE_BONUS_2_0 — B8.3.1

## B8.5 TECHNICAL HANDOFF (2026-04-06)

- Статус: B8.4 OWNER REJECTED / RELEASE BLOCKED. Активное поручение: **B8.5 TECHNICAL HANDOFF** (вариант Б утверждён владельцем). Визуальная переделка экранов отменена для OpenCode; ART-9 PRODUCTION FRONTEND закреплён за Шмакадеком.
- Резервная точка B8.4 (актуальное состояние): ветка `backup/b8.4-state-20261222`, полный SHA `60663fa2577c941d3342c2f9256c40c3fa03926e` (локально, без push).
- Ограничения: не менять визуальную составляющую, игровые механики, баланс, production, реальные данные, SSTATS, cron, deploy. Не push/merge.

### Чек-лист B8.5 (выполнено)
- [x] 1. Зафиксировать актуальное состояние B8.4 в Git / резервная ветка / SHA в документации.
- [x] 2. Выполнить B8.5 TECHNICAL HANDOFF полностью (контракты, маршруты, демо-адаптеры, карта компонентов, инструкция запуска/интеграции, отчёт по техническим контрактам, известные ограничения).
- [x] 3. Подготовить архив `FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip` для Шмакадека.
- [x] 4. Проверить комплектность, безопасность (без секретов/прод-данных), возможность автономного запуска frontend.
- [x] 5. Закрепить разделение ответственности в `AGENTS.md`.
- [x] 6. Обновлять рабочую документацию после каждого значимого действия.

### Результат
- Резервная ветка B8.4: `backup/b8.4-state-20261222` (SHA `60663fa2577c941d3342c2f9256c40c3fa03926e`).
- Архив handoff: `E:	opprojects\FootballRace-Handoffinal-review\_transfer_04_6_1_06\B75_STAND\FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip`.
- Проверки: `npx tsc --noEmit -p tsconfig.json` PASS; `npm run build` PASS. `.env`/секреты в пакет не включены (только `.env.example`).
- Визуальная часть/механики/баланс/production/SSTATS/cron/deploy не менялись.





## B8.4 FINAL PASS (2026-12-22)
- Стенд: http://127.0.0.1:32518 работает (локальный билд актуален). DB: 127.0.0.1:55464/b7_5_stand.
- Сделано: root cause (base CSS отсутствовала / порядок импортов / assets / matches DOM) исправлен; seed расширен до 5 демо-матчей с x1/x1.5/x2; фактические 1920 скриншоты всех 8 экранов сняты; HTML-отчёт обновлён.
- Проверки: tsc PASS, next build PASS, browser smoke 1920 PASS (все 8 экранов видимы, не под картой).
- Остаток (блокеры приёмки): собрать standalone эталоны 2-5 (пакет 04) и заменить заглушки в отчёте; довести 1-3/6-7 до полного 1:1 по всем состояниям/декору/графикам; 1280/390; cinematic intro/trailer smoke. Playwright binaries не установлены (не ставил).

## B8.4 RECOVERY PASS (2026-12-22)

- Статус: **технический root-cause исправлен локально; визуальная приёмка B8.4 не закрыта**.
- Аудит (факт): ART-7.5 final = база 7.4 + compact overrides (`compact/build.py`). В проекте база отсутствовала, порядок импортов был неверный, assets отсутствовали, `MatchesClient.tsx` использовал stadium DOM.
- Сделано: добавлены `art75-form/match/leaders/team-base.css` (извлечены из final HTML, scoped по префиксам), порядок импортов base->compact в `app/(game)/layout.tsx`, assets в `public/assets/art5/*` и `public/assets/art6/*`, `MatchesClient.tsx` переписан на mc-* DOM (data-логика сохранена), seed патч `matchday_matches`.
- Проверки: `npx tsc --noEmit` PASS; `npx next build` PASS. Стенд перезапущен на http://127.0.0.1:32518.
- Smoke 1920 (B75 Tester): 8 экранов + личные отчёты рендерятся, h1 в viewport, контент не под картой. Скриншоты `B75_STAND/screenshots_b831/b84-01..08-*-1920.png`, `b84-personal-reports-1920.png`.
- Остаток: полная 1:1 DOM/визуальная доводка Analytics/Ratings/ToW против эталона, side-by-side HTML отчёт 8×5, фактические 1280/390 скриншоты, повторный cinematic/trailer smoke, финальная визуальная самоприёмка.
- Стенд: http://127.0.0.1:32518 (работает).

## P0 HOTFIX 2026-12-22 (matches + contract)

- Статус: **P0 matches/stacking исправлен локально, подтверждён браузером**.
- Коммит: `ce09d84`.
- Фикс: `.game-page-overlay` (globals.css) — единый контракт поверх fixed map-stage; применён к `app/(game)/matches/page.tsx` и `app/(game)/analytics/page.tsx`.
- Проверка 1920 (B75 Tester): все 8 экранов + личные отчёты видимы, не перекрыты картой (скриншоты `final-01..08-*-1920.png`, `final-personal-reports-1920.png`).
- Auth contour: seed идемпотентно обеспечивает grants/role; seed запуск PASS. Логин работает после перезапуска Next.
- «Не все клетки загрузились»: 0 rows в `public.cells` при active season `route_version=legacy-v1`; предупреждение из GameHud.tsx:1202. Предсуществующее состояние данных стенда.
- Стенд: http://127.0.0.1:32518 (работает).
- Ограничение: 1280/390 скриншоты не сняты (Playwright browsers не установлены; установка не выполнялась). Фикс resolution-independent.

## P0 HOTFIX 2026-12-22 (после f005f94)

- Статус: **P0 (аналитика не отображалась) — исправлено локально, подтверждено браузером на стенде**.
- Стенд: `http://127.0.0.1:32518`, worktree `_work_f431/audit_bonus_2_0`, ветка `audit/bonus-2.0`.
- Коммиты: `f005f94` (дубль панели + cinematic overlay), `f29fe8e` (фикc видимости аналитики над картой).
- Root cause: static контент analytics рендерился под `.map-stage` (`position:fixed; z-index:0`). До `f005f94` была видна только старая Panel-обёртка табов (z-index:46), сам контент был скрыт; `f005f94` убрал Panel и скрыл всё.
- Фикс: `app/(game)/analytics/page.tsx` — wrapper `position:relative; z-index:46; flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; pointer-events:auto`.
- Проверки: `npx tsc --noEmit` PASS; `npx next build` PASS. Браузер (авторизованный B75 Tester): клик «Аналитика» в шапке ✅; прямой `/analytics` ✅; cinematic open 1014x611 + skip/Escape ✅; 5 вкладок ✅; закрытие/повторное открытие ✅; F5 ✅; ART-7.7 трейлер «Что нового» → «Линия поля» (986x554, mp4) ✅. Console errors 0.
- Скриншоты: `B75_STAND/screenshots_b831/p0fix-01..15*.png`.
- Ограничения/остатки: повторный logout/login в одном браузерном контексте не выполнен (нет logout route; login ранее подтверждён). `/matches` имеет тот же stacking-класс (наблюдение, не фиксилось). Визуальная 1:1 полировка экранов 4–7/1-3/8 и строгие 40 покадровых пар эталон/факт остаются незакрытыми по B8.3.1.


Дата обновления: 2026-04-06 (автономная сессия, продолжение после /compact)

## Текущая итерация
- Итерация: **B8.3.1 CONTINUE** (продолжение с checkpoint `e2195ae`, без новой итерации/нового плана).
- Ветка/worktree: `audit/bonus-2.0` / `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\audit_bonus_2_0`.
- Базовый checkpoint до этого прохода: `3092ae4` (B8.3). Текущий кодовый checkpoint: `360b817` (seed script). Цепочка: `3092ae4` -> `e2195ae` (screen 8) -> `ff99fbb` (docs) -> `0e33f8f` (1-3) -> `3c1d55b` (4-7 shell) -> `793c3e1` (ratings mode URL) -> `360b817` (seed).
- Ограничения: только `audit/bonus-2.0`; без production/cron/реальных данных/deploy/SSTATS/новых SSTATS-запросов; без push/merge; без изменения баланса/формул/утверждённых художественных решений.

## Цель B8.3.1
Полностью перенести 8 утверждённых экранов ART-7.5 в реальный FootballRace (React-разметка + ART-7.5 стили/компоненты/декор/компактность), на наполненном авторизованном локальном стенде, с HTML-отчётом сравнения «эталон/факт» на 5 брейкпоинтах и проверками (tsc/build/smoke).

## Прогресс по 8 экранам (факт)
- [x] 1. Обзор и форма футболистов — **структура ART-7.5 перенесена** (`fr-analysis/fra-*`, heading/stage/chart/match-brief/reward), реальные данные. Smoke+DOM OK. Коммит `0e33f8f`.
- [x] 2. История выступлений и начислений — **структура ART-7.5 перенесена** (`fr-match fr-match--history`, mc-ledger-hero/реестр), реальные данные. Smoke+DOM OK. Коммит `0e33f8f`.
- [x] 3. Умный скаутинг — **структура ART-7.5 перенесена** (`fr-analysis fra-scout`, слот-карты GK/OF1/OF2), реальные данные. Smoke+DOM OK. Коммит `0e33f8f`.
- [~] 4. Match Center — **структура ART-7.5 перенесена (базовая)** (`fr-match fr-match--match`), реальные данные. **Требуется 1:1 доводка композиции/компонентов/декора.** Commit `3c1d55b`.
- [~] 5. Архив матчей — **структура ART-7.5 перенесена (базовая)** (`fr-match fr-match--archive`). **Требуется 1:1 доводка.** Commit `3c1d55b`.
- [~] 6. Рейтинги — **ART-7.5 shell перенесён** (`fr-leaders frl-rankings`). **Требуется 1:1: подиум/таблица/сравнение/статистика/декор.** Commit `3c1d55b/793c3e1`.
- [~] 7. Коллекционер (внутри рейтингов) — **ART-7.5 shell перенесён** (`frl-collector`). **Требуется 1:1: витрина/редкости/карточки/статистика.** Commit `3c1d55b/793c3e1`.
- [x] 8. Команда недели — **структура ART-7.5 перенесена (React + данные)** в `AnalyticsClient.tsx` (`fr-team/t-*`), CSS `art75-team.css` подключён. Требуется визуальная доводка/сравнение на 5 брейкпоинтах и проверка на наполненных данных.

## Выполнено в этом проходе
- Подключены оригинальные ART-7.5 CSS из ART-8: `app/(game)/art75-leaders.css`, `app/(game)/art75-team.css`; импорт в `app/(game)/layout.tsx`.
- Экран 8 (ToW) переписан на ART-7.5 структуру с реальными данными.
- Исправлен блокер сборки от неудачной экстракции CSS: удалён сломанный `art75-form-match.css` и его импорт. Причина зафиксирована в BUG_REGISTER.
- `npx tsc --noEmit -p tsconfig.json` — PASS.
- `npx next build` — PASS.
- Prod стенд перезапущен на новом билде (`http://127.0.0.1:32518`, PID 24828). Smoke: ToW рендерит `.fr-team` (проверено browser evaluate) после клика по вкладке. Скриншоты факта 1–8 (1920): `B75_STAND\screenshots_b831\*-fact-live-1920.png`.

## Не выполнено / остаток (актуально)
- Довести 1:1 композицию/декор/компоненты/анимации экранов 4-7 (подий, сравнения, таблицы, карточки, статистика, декоративные элементы) и полировку 1-3,8.
- Полный seed наполненных данных по реальной схеме: активный участник, карточки футболистов разных редкостей, коллекция, составы, история выступлений/статистика, подтверждённые demo начисления, несколько участников в рейтингах, полная demo Команда недели (11). Проверка изолированности + специальный DB-side marker.
- Обновить HTML-отчёт: 40 пар (8 экранов × 5 брейкпоинтов 1920/1366/1280/390/320). Самостоятельно сравнить и устранить расхождения.
- Smoke: переполнение/прокрутка/перекрытия/читаемость/консоль/hydration на 5 брейкпоинтах.
- Финальные tsc/build/smoke PASS, docs, финальный checkpoint.

## Блокеры
- Данных на стенде недостаточно для визуального соответствия (ToW показывает пустые слоты — нет подтверждённых кандидатов в локальных данных). Нужен seed.
- ART-7.5 form/match CSS не извлечён безопасно (сломанный ручной экстракт). Блокер снят для сборки, но стили form/match нужно подключить корректно.

## Следующий шаг
1. Перенести экран 4 (Match Center) в `app/(game)/matches/*` на `fr-match--match` структуру.
2. Перенести экран 5 (Архив матчей) на `fr-match--archive`.
3. Перенести экраны 6-7 (Рейтинги/Коллекционер) в `app/(game)/ratings/*` на `fr-leaders`.
4. Seed данных (идемпотентный), HTML-отчёт сравнения 8 экранов на 5 брейкпоинтах, финальный smoke/typecheck/build, обновление docs.

### Переупаковка B8.5 (2026-04-06)
- Оригинальный ZIP сохранён: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip`.
- Split-пакеты: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\B8_5_HANDOFF_SPLIT\` (7 ZIP + README_MERGE_RU.txt + SPLIT_MANIFEST.json).
- Проверка объединения: идентично оригиналу (5447 файлов, diff=0).
- Проверка объединённого пакета: typecheck PASS, build PASS (после npm ci).
