# B4 — Отчёт реализации (Competitive Balance Engine + Performance Rebalance)

Дата: 2026-12-20  
Ветка/копия: `audit/bonus-2.0` (`E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\audit_bonus_2_0`)  
Режим: только изолированная копия. Production / БД игроков / реальные начисления / cron / push / deploy — **не выполнялись**. Новые запросы SSTATS — **не выполнялись** (O-B2-004 открыт).

## 1. Что реализовано

### 1.1 Performance System v3 (версионируемая конфигурация)
- Добавлен `lib/bonus2/performance/config_v3.ts` (`b4_performance_v3`, status `dry_run`).
- v1 (`b2_calibrated_v1`) и v2 (`b3_1_candidate_v2`) сохранены без изменений.
- Универсальный x1 не изменён: `rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tacklesWon>=2`.
- Стоимость карточек не менялась: common=20, rare=30, epic=40, legend=50.
- Общие правила соблюдены: OR между критериями уровня, AND внутри составного критерия, максимальный доказанный множитель, множители не суммируются, clean sheet требует 60+ минут и подтверждённый `goalsConceded`, missing != 0, provisional/topup сохранены, неучастие (`played=false`) не получает бонус.

### 1.2 Catch-up Points Engine (чистый модуль)
- `lib/bonus2/catchup/points.ts` (`b4_catchup_points_v1`).
- Ориентир: среднее очков топ-3 среди активных участников сезона.
- Активность: валидная игровая активность за последние 14 игровых дней (`lastActivityGameDate` в окне).
- Обработка edge cases: нет лидеров / top3AveragePoints<=0 / меньше 3 активных / лидер выше ориентира.
- Множители (верхние границы исключительные): <15% x1.00; [15,30) x1.10; [30,45) x1.25; [45,60) x1.50; [60,80) x1.75; >=80% x2.00.
- Применяется только к `prediction_hit` (база 10), `exact_score` (база 40), `card_bonus` (20/30/40/50 с множителем выступления). Достижения не умножаются.
- Округление half-up до целого; базовые и компенсационные очки раздельно.

### 1.3 Catch-up Distance Engine (чистый модуль)
- `lib/bonus2/catchup/distance.ts` (`b4_catchup_distance_v1`).
- Ориентир: средняя позиция топ-3 по дистанции среди активных участников.
- Пороги (верхние границы исключительные): <15% нет; [15,30) 1 деревянный; [30,50) 1 серебряный; [50,70) 2 серебряных; >=70% 3 серебряных.
- Условия: >=80% доступных прогнозов игрового дня (целочисленная проверка); без награды в дни без доступных прогнозов; max 3 компенсационных кубика/день; max 6 неиспользованных компенсационных кубиков в банке; обычные кубики не ограничиваются; повторная обработка не создаёт дубликаты (idempotency key).

### 1.4 Daily Catch-up Snapshots
- `lib/bonus2/catchup/snapshots.ts` — неизменяемый снимок (модель) с gameDate/season/profile/anchor/баланс/позиция/gap/multiplier/версия правил.
- SQL draft: `catchup_daily_snapshots` с unique `(season_id, profile_id, game_date, rules_version, engine_mode)`.

### 1.5 Ratings 2.0
- Accuracy 2.0: `lib/bonus2/ratings/accuracy.ts` (`b4_accuracy_rating_v1`). Формула `adjustedAccuracy = (correct + leagueAvgAccuracy*100)/(answers+100)`, min 50 ответов, статус «Калибровка», сортировка adjusted desc → answered desc → correct desc.
- Manager: `lib/bonus2/ratings/manager.ts` (`b4_manager_rating_v1`). Формула `sum(finalized multipliers)/(2*finalizedSlots)*100`, min 20 финализированных слотов, x0 учитывается, pending/unused/manual_review не учитываются.
- Collector: `lib/bonus2/ratings/collector.ts` (`b4_collector_rating_v1`). Уникальные канонические футболисты во владении / в каталоге * 100%, клубная+национальная = 1 при одном canonical key, сомнительные не сливаются, preliminary при неполном маппинге.

### 1.6 UI рейтингов (изолированная копия)
- Обновлены `app/(game)/ratings/page.tsx`, `app/(game)/ratings/RatingsClient.tsx`, `ratings-room.module.css`.
- Добавлены вкладки/режимы: Точность 2.0 (скорректированная + обычная + статус калибровки), Менеджер, Коллекционер.
- Добавлен блок предварительного расчёта компенсации (множитель очков, отставание, ориентир топ-3, компенсация дистанции, активные участники).
- Добавлены пояснения: уровни выступлений «Хорошее выступление / Отличное выступление / Герой матча», формулы Менеджер/Коллекционер.
- Без масштабного редизайна; стиль FootballRace сохранён.

## 2. Сравнение критериев/распределений v1 / v2 / v3 (одинаковая выборка)

Источник: `data/bonus2/out/b4_v1_v2_v3_compare.json` (20 кэшированных lineups, 869 строк с известной позицией, без новых SSTATS запросов).

| Позиция | v1 x1/x1.5/x2 (bonus earners) | v2 x1/x1.5/x2 | v3 x1/x1.5/x2 | v3 avg mul (decided played) | pending v3 |
|---|---:|---:|---:|---:|---:|
| GK | 52.63 / 34.21 / 13.16% (n=38) | 71.05 / 23.68 / 5.26% | 52.63 / 31.58 / 15.79% | 1.2195 | 0 |
| DEF | 68.48 / 27.17 / 4.35% (n=184) | 68.48 / 27.17 / 4.35% | 66.85 / 26.63 / 6.52% | 1.1136 | 13 |
| MID | 71.15 / 21.15 / 7.69% (n=156) | 71.79 / 21.15 / 7.05% | 73.72 / 18.59 / 7.69% | 1.1196 | 22 |
| FWD | 83.97 / 10.9 / 5.13% (n=156) | 75 / 19.87 / 5.13% | 79.35 / 13.55 / 7.1% | 1.0444 | 15 |

Экономика (средний множитель по decided played, вся выборка): v1=1.09, v2=1.0918, v3=1.1025 (дельта v3-v2 = +0.0107).
Средние очки за decided played (дельта v3-v2): common +0.2133, rare +0.3201, epic +0.4268, legend +0.5334.

### Наблюдение (без изменения критериев)
- GK по v3 стал щедрее (52.63/31.58/15.79, denom 38) и выходит за ориентиры 60-70/20-30/8-12; это прямое следствие критериев, согласованных владельцем (рейтинг 7.7/8.5, пенальти, сухой матч с рейтингом). Критерии не ужесточались.
- FWD x1.5 в этой выборке ниже ориентира (13.55%), x1 выше (79.35%); при этом goal>=1 теперь даёт x1.5/x2-путь по правилам и x2 вырос до 7.1%.
- DEF и MID близки к ориентирам.
- Выборка мала (20 матчей, GK denom 38). Выводы не финальные; расширение выборки только после O-B2-004.

## 3. DB / миграции / интеграция B3

- PostgreSQL 18.6 обнаружен локально: `E:\Program Files\PostgreSQL\18\bin\psql.exe` (18.6).
- Создана отдельная тестовая БД `bonus2_b4_test` на изолированном кластере `C:\Users\shahm\AppData\Local\Temp\opencode\pg_b4_test\data`, порт 55462. Существующие базы не изменялись.
- Применены draft-миграции: `20261220_b3_performance_engine_draft.sql` (B3) и `20261221_b4_competitive_balance_draft.sql` (B4) — успешно.
- DB integration SQL (`C:\Users\shahm\AppData\Local\Temp\b4_db_integration.sql`) на реальной изолированной БД: PASS.

Проверено фактически:
- FK/уникальности/индексы/ограничения B3: присутствуют (pg_constraint/pg_indexes).
- Повторная доставка: unique violation на повторном `player_performance_evaluations`.
- Параллельная обработка одного результата: два параллельных INSERT с одинаковым идемпотентным ключом catch-up points → 1 успех, 1 unique violation, итог count=1.
- Сбой между оценкой и начислением: savepoint + rollback → частичной строки нет.
- Provisional x1→x1.5→x2: переходы состояния + audit corrections записаны.
- Повторное доначисление: повтор topup с тем же idempotency key → unique violation.
- Конфликт ручных/авто: `manual_debit` записан как `pending_approval` (без авто-списания).
- Корректировка статистики вниз: evaluation помечена `manual_review` / `stat_correction_downward`.
- Смена версии правил: допускается отдельная строка evaluation для другой `rule_version`.
- Disabled/Shadow: score_events=0, dice_rolls=0 в тестовом прогоне (без реальных начислений).
- Нет повторных достижений/сундуков: в изолированной схеме нет таблиц достижений/сундуков; доказано отсутствие побочных начислений в score_events/dice_rolls и идемпотентность ключей. Полная проверка на полной продуктовой схеме остаётся для интеграционного стенда с полной миграцией.

Ограничения DB-проверки:
- Использован изолированный bootstrap со stub-таблицами для FK (profiles/seasons/matchdays/matches/lineup_slots/card_instances/score_events/dice_rolls), а не полная продуктовая миграция всей БД.
- RLS политики созданы миграцией, но полноценный тест ролей `authenticated/anon` с JWT-контекстом не выполнялся (только наличие политик/DDL).

## 4. Контрольная симуляция (модель, 30/60/90 дней)

Источник: `data/bonus2/out/b4_simulation_final.json`. Одинаковый seed на горизонт; RNG-компарабильность для catch-up/no-catchup сохранена (компенсационные кубики учитываются в банке, не авто-бросаются).

| Сценарий | База начислено | Компенсация | Итого |
|---|---:|---:|---:|
| old_economy_30d_no_catchup | 19990 | 0 | 19990 |
| v1_30d_no_catchup | 19170 | 0 | 19170 |
| v2_30d_no_catchup | 19210 | 0 | 19210 |
| v3_30d_no_catchup | 19195 | 0 | 19195 |
| v3_30d_with_catchup | 19195 | 4241 | 23436 |
| old_economy_60d_no_catchup | 40600 | 0 | 40600 |
| v1_60d_no_catchup | 40260 | 0 | 40260 |
| v2_60d_no_catchup | 40220 | 0 | 40220 |
| v3_60d_no_catchup | 40295 | 0 | 40295 |
| v3_60d_with_catchup | 40295 | 7635 | 47930 |
| old_economy_90d_no_catchup | 60970 | 0 | 60970 |
| v1_90d_no_catchup | 61620 | 0 | 61620 |
| v2_90d_no_catchup | 61550 | 0 | 61550 |
| v3_90d_no_catchup | 61965 | 0 | 61965 |
| v3_90d_with_catchup | 61965 | 8840 | 70805 |

90 дней v3 with catch-up (детали): активные лидеры получают 0 компенсации; отстающие/новички получают компенсацию (Никита +1047, Миша +1176, Новичок_активный +2144, Новичок_сильный +2042, Новичок_поздний +2340). Неактивный (Клык) — 0. Достигшие cap маршрута 160 фиксируются ограничением модели.

Ограничения симуляции:
- Упрощённая модель: не моделирует реальные события клеток/Кубыч/зимний пропуск полностью, только базовые очки и компенсацию.
- Одинаковая база случайных событий обеспечивается одинаковым seed на горизонт; сравнение сценариев внутри горизонта корректно для относительного анализа.
- Компенсационные кубики начисляются в банк, но не авто-бросаются (ограничение модели).
- Реальные 9 участников взяты из входных данных B2.2; модельные новички добавлены для оценки догоняющего эффекта.
- Маршрут ограничен 160; при достижении потолка прирост дистанции ограничен (routeCapHits фиксируется).

## 5. Тесты / проверки

- `npx vitest run tests/unit/bonus2-performance-v3.test.ts` — PASS (9 тестов).
- `npx vitest run tests/unit/bonus2-catchup-points.test.ts tests/unit/bonus2-catchup-distance.test.ts tests/unit/bonus2-ratings.test.ts` — PASS (19 тестов).
- `npx tsc --noEmit` — PASS (после фикса типизации avatar в `app/(game)/ratings/page.tsx`).
- `npm run test:run` — **922 PASS / 2 FAIL / 39 skipped** (177 файлов). Единственное падение: pre-existing `tests/unit/triumph-cinema-static-assets.test.ts` (2 теста, hash mismatch vendor assets) — не связано с Bonus 2.0.
- `npm run build` — PASS (Next.js production build завершился успешно).
- DB integration (изолированный Postgres 18.6, synthetic) — PASS (SQL сценарий).

## 6. Формулы / правила (кратко)

- Points catch-up multiplier: anchor = avg(top3 active points, 14 game days). Gap=(anchor-player)/anchor. Bands <15/15-30/30-45/45-60/60-80/>=80 => x1/x1.1/x1.25/x1.5/x1.75/x2. Half-up. Base+comp отдельно. Только prediction_hit/exact_score/card_bonus.
- Distance catch-up: anchor = avg(top3 active positions). Bands <15/15-30/30-50/50-70/>=70 => none/wood1/silver1/silver2/silver3. Qualify: available predictions > 0 и answered>=80%. Bank cap 6 unused compensation cubes, day cap 3.
- Accuracy 2.0: `(correct + leagueAvgAccuracy*100)/(answers+100)`, min 50.
- Manager: `sum(finalized multipliers)/(2*finalizedSlots)*100`, min 20.
- Collector: `uniqueOwnedCanonical/uniqueCatalogCanonical*100`, club+national same canonical = 1.

## 7. Оставшиеся ограничения / блокеры

- O-B2-004 (ToS/SLA/лимиты/право использования SSTATS) — открыт. Новые SSTATS запросы запрещены.
- Ручная проверка 150 карточек — не выполнена (HTML-инструмент есть).
- Владелец не подтвердил калибровку v3; v3 — dry-run по статусу реализации.
- DB integration выполнена на bootstrap-стенде, не на полной продуктовой миграции/полном наборе таблиц достижений/сундуков.
- UI рейтингов показывает безопасный предварительный расчёт (Manager/Collector preliminary без полной B3/B4 live-интеграции).
- Полный regression/typecheck/build после последних правок не перезапущен в этой сессии.
- Нет скриншотов UI (браузерный прогон не выполнялся).

## 8. План перехода к B5 (Football Intelligence)

1. Закрыть O-B2-004 документально; получить owner-подтверждение v3 или корректировку.
2. Прогнать полный test:run + typecheck + build после B4 UI/модулей.
3. Поднять full-schema integration стенд (все Supabase migrations) и повторить DB integration + RLS/role checks + достижения/сундуки no-dup.
4. Подключить B4 расчёты в shadow-режиме к реальному игровому календарю/снапшотам (без включения начислений).
5. Подготовить B5 Football Intelligence поверх подтверждённых B3/B4 данных: витрины метрик, explainability, контроль дрейфа правил/калибровки.
6. Любые изменения игровых правил/безопасности/стоимости — только через отдельное согласование владельца.
