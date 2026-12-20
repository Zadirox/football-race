# B3.1 — Финальный отчёт (Statistical & Performance Engine)

Дата: 2026-12-20  
Ветка/копия: `audit/bonus-2.0` (`E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\audit_bonus_2_0`, база `2959e5d9`).  
Режим: только изолированная разработка/dry-run. Production, БД игроков, реальные начисления, cron, push, deploy — **не выполнялись**.

## 1. Что закрыто в B3.1

### 1.1 Калибровка Performance Engine (приоритет B3.1)

- Универсальные условия **x1 не менялись** (`rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tacklesWon>=2`, OR для всех позиций).
- Создан кандидат `b3_1_candidate_v2` (status `dry_run`, **не утверждён владельцем**): `lib/bonus2/performance/config_b3_1_candidate.ts`.
- Направление калибровки:
  - GK x1.5/x2 ужесточены (более редкие высокие сэйвы/рейтинг/сухой матч с сэйвами/пенальти с сэйвами).
  - FWD x1.5 расширен футбольно обоснованными критериями (активный гол+рейтинг 7.0, удары в створ+рейтинг, ассист+удар/ключевой пас, ассист+рейтинг, обводки, голевое участие+2 удара в створ+рейтинг, ключевые пасы+рейтинг).
  - MID x2 слегка ужесточён (гол+пас с рейтингом 7.8 / рейтинг 8.3).
- Выполнен детерминированный split: 20 кэшированных матчей отсортированы по имени файла, первые 10 = calibration, последние 10 = validation. Скрипт: `scripts/bonus2/calibrate_b3_1.ts`. Артефакт: `data/bonus2/out/b3_1_calibration_report.json`.

**Ограничение выборки (важно):** в изолированной копии доступно только 20 кэшированных lineups (869 player-rows с известной позицией). Новые API-запросы не выполнялись (O-B2-004 не закрыт; лимиты/ToS не подтверждены). Поэтому выборка расширена не была; вместо этого сделан честный split и отчёт по знаменателям.

### 1.2 Исправление знаменателей/интерпретации GK

Проблема из B3: «GK N=99, 100% определённых» выглядело противоречиво без явных знаменателей. Фактически:
- N=99 — все GK-строки выборки.
- notPlayed=58, decidedPlayed=41, pending=0.
- `decided=99 (100%)` = resolved + not_participated (оба состояния определены). Это не означает «41 сыгравших».
- Распределение множителей считается по **сыгравшим с определённым результатом** (`decidedPlayedDenom=41`).
- Распределение «среди заработавших бонус» считается по `x1+x1.5+x2` (`bonusEarnersDenom=38`), исключая x0.

В B3.1 отчёт/скрипт калибровки выводят оба знаменателя отдельно.

### 1.3 Проверка полноты B3 (код/модули)

Реализованные модули (B3 + B3.1 добивка):
- `lib/bonus2/performance/config.ts` — v1 (dry-run).
- `lib/bonus2/performance/config_b3_1_candidate.ts` — v2 кандидат (dry-run).
- `lib/bonus2/performance/evaluator.ts` — детерминированный расчёт, max proven, provisional safe award, topup flag, manual review, evaluationHash.
- `lib/bonus2/performance/normalize.ts` — нормализация, missing != 0.
- `lib/bonus2/performance/verify.ts` — проверка контекста матча.
- `lib/bonus2/performance/runtime_validation.ts` — runtime-валидация payload lineups/game.
- `lib/bonus2/performance/provider_adapter.ts` — адаптер провайдера (SSTATS) с guard feature-flag, concurrency limit, in-flight dedupe, runtime validation.
- `lib/bonus2/performance/concurrency.ts` — лимитер параллелизма + in-flight dedupe.
- `lib/bonus2/performance/retry_schedule.ts` — расписание повторов 5/15/30/60/360/1440 минут + ручная проверка.
- `lib/bonus2/performance/feature_flags.ts` — режимы Disabled/Shadow/Enabled, default Disabled; Enabled заблокирован без owner-gate и заблокирован в production.
- `lib/bonus2/performance/import_mappings.ts` — импорт подтверждённых маппингов и решений HTML-инструмента.
- `lib/bonus2/performance/quarantine.ts` — карантин/ручная очередь по O-B2-003.
- `lib/bonus2/performance/integration_point.ts` — единая контролируемая точка интеграции (shadow/disabled = no-op, enabled не подключён к существующим таблицам в B3.1).
- `lib/bonus2/client.ts` — существующий SSTATS клиент (cache, backoff, jitter, Retry-After, rate limit).

### 1.4 Feature flags

- По умолчанию: `disabled`.
- Disabled: `allowApiRequests=false`, `allowBackgroundJobs=false`, `allowEngineWrites=false`, `allowAccrualIntegration=false`; guard бросает ошибку при попытке side-effect.
- Shadow: side-effects только явными env-флагами; `allowAccrualIntegration` всегда false.
- Enabled: только non-production + явный owner gate `BONUS2_PROD_ENABLE_APPROVED=OWNER_APPROVED_B3_1` + явные allow-флаги; в production возвращается disabled.
- Controlled integration point в B3.1 не пишет в существующие таблицы начислений.

### 1.5 Миграции / тестовая БД

- Draft миграция: `supabase/migrations/20261220_b3_performance_engine_draft.sql` (NOT APPLIED).
- В миграции: identities, stat_snapshots, performance_evaluations, award_corrections; unique constraints; индексы; RLS; FK на существующие таблицы.
- **Фактическая изолированная тестовая БД не поднята в этом окружении**: в системе не найдены `docker/psql/supabase/pg_ctl` (проверено). Поэтому применение миграций на реальной локальной Postgres и DB-интеграционные тесты не выполнены фактически.
- Что выполнено вместо этого: SQL draft подготовлен; код/тесты проверяют инварианты на уровне логики; build/typecheck проходят. Для реального DB-прогона нужен отдельный локальный Postgres/ Supabase test stack (вне production).

## 2. Полная таблица критериев x1.5 / x2 (кандидат B3.1 v2, dry-run)

> Статус: **кандидат для dry-run, не утверждён владельцем**. Универсальный x1 не изменён.

### Универсальный x1 (все позиции, OR) — без изменений
- Рейтинг >= 5.9
- Голы >= 1
- Голевые передачи >= 1
- Сэйвы >= 3
- Успешные отборы >= 2 (`tacklesWon`)

### GK
| Уровень | ID | Критерий |
|---|---|---|
| x1.5 | GK2_x15_saves_6 | Сэйвы >= 6 |
| x1.5 | GK2_x15_saves_4_rating_7_7 | Сэйвы >= 4 и рейтинг >= 7.7 |
| x1.5 | GK2_x15_pen_saved_1_saves_3 | Отражённый пенальти >= 1 и сэйвы >= 3 |
| x1.5 | GK2_x15_cleansheet60_saves_3_rating_7_4 | Сухой матч 60+ мин и сэйвы >= 3 и рейтинг >= 7.4 |
| x2 | GK2_x2_saves_8_rating_7_5 | Сэйвы >= 8 и рейтинг >= 7.5 |
| x2 | GK2_x2_pen_saved_1_saves_5 | Отражённый пенальти >= 1 и сэйвы >= 5 |
| x2 | GK2_x2_cleansheet60_saves_6_rating_7_8 | Сухой матч 60+ мин и сэйвы >= 6 и рейтинг >= 7.8 |

### DEF
| Уровень | ID | Критерий |
|---|---|---|
| x1.5 | DEF_x15_tackles_3_interceptions_2 | Успешные отборы >= 3 и перехваты >= 2 |
| x1.5 | DEF_x15_clearances_6_rating_7_0 | Выносы >= 6 и рейтинг >= 7.0 |
| x1.5 | DEF_x15_goal_or_assist_rating_7_0 | (Гол >= 1 или передача >= 1) и рейтинг >= 7.0 |
| x1.5 | DEF_x15_cleansheet60_tackles_plus_interceptions_4 | Сухой матч 60+ мин и (отборы + перехваты) >= 4 |
| x1.5 | DEF_x15_keypasses_2_rating_7_0 | Ключевые пасы >= 2 и рейтинг >= 7.0 |
| x2 | DEF_x2_goal_cleansheet60 | Гол >= 1 и сухой матч 60+ мин |
| x2 | DEF_x2_tackles_4_interceptions_2_rating_7_5 | Отборы >= 4 и перехваты >= 2 и рейтинг >= 7.5 |
| x2 | DEF_x2_rating_8_0_cleansheet60 | Рейтинг >= 8.0 и сухой матч 60+ мин |

### MID
| Уровень | ID | Критерий |
|---|---|---|
| x1.5 | MID_x15_goal_or_assist_rating_7_2 | (Гол >= 1 или передача >= 1) и рейтинг >= 7.2 |
| x1.5 | MID_x15_keypasses_2_tackles_plus_interceptions_3 | Ключевые пасы >= 2 и (отборы + перехваты) >= 3 |
| x1.5 | MID_x15_dribbles_2_keypass_1_rating_7_0 | Успешные обводки >= 2 и ключевой пас >= 1 и рейтинг >= 7.0 |
| x1.5 | MID_x15_tackles_4_rating_7_0 | Успешные отборы >= 4 и рейтинг >= 7.0 |
| x2 | MID2_x2_goals_plus_assists_2_rating_7_8 | (Голы + передачи) >= 2 и рейтинг >= 7.8 |
| x2 | MID_x2_keypasses_3_goal_contribution_1 | Ключевые пасы >= 3 и (гол >= 1 или передача >= 1) |
| x2 | MID2_x2_rating_8_3 | Рейтинг >= 8.3 |

### FWD
| Уровень | ID | Критерий |
|---|---|---|
| x1.5 | FWD2_x15_goals_1_rating_7_0 | Гол >= 1 и рейтинг >= 7.0 |
| x1.5 | FWD2_x15_shots_on_target_2_rating_7_0 | Удары в створ >= 2 и рейтинг >= 7.0 |
| x1.5 | FWD2_x15_assists_1_shot_or_keypass | Передача >= 1 и (удар в створ >= 1 или ключевой пас >= 1) |
| x1.5 | FWD2_x15_assists_1_rating_7_0 | Передача >= 1 и рейтинг >= 7.0 |
| x1.5 | FWD_x15_dribbles_3_rating_7_0 | Успешные обводки >= 3 и рейтинг >= 7.0 |
| x1.5 | FWD2_x15_goal_contribution_1_sot_2_rating_6_8 | Голевое участие >= 1 и удары в створ >= 2 и рейтинг >= 6.8 |
| x1.5 | FWD2_x15_keypasses_2_rating_7_0 | Ключевые пасы >= 2 и рейтинг >= 7.0 |
| x2 | FWD_x2_goals_2 | Голы >= 2 |
| x2 | FWD2_x2_goal_1_assist_1_rating_7_3 | Гол >= 1 и передача >= 1 и рейтинг >= 7.3 |
| x2 | FWD_x2_shots_on_target_4_rating_7_8 | Удары в створ >= 4 и рейтинг >= 7.8 |

## 3. Распределения (v2 кандидат, dry-run)

Источник: `data/bonus2/out/b3_1_calibration_report.json` (20 матчей, 869 rows, split 10/10).

### 3.1 Полная выборка (full)

| Позиция | N | Не вышли | Сыграли (решено) | Pending | База unknown | Provisional topup | Manual review | x0 | x1 | x1.5 | x2 | Деноминатор бонуса (x1+x1.5+x2) | x1 среди бонусников | x1.5 среди бонусников | x2 среди бонусников |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| GK | 99 | 58 | 41 | 0 | 0 | 0 | 0 | 3 | 27 | 9 | 2 | 38 | 71.05% | 23.68% | 5.26% |
| DEF | 294 | 83 | 198 | 13 | 13 | 0 | 0 | 14 | 126 | 50 | 8 | 184 | 68.48% | 27.17% | 4.35% |
| MID | 240 | 55 | 163 | 22 | 21 | 1 | 0 | 7 | 112 | 33 | 11 | 156 | 71.79% | 21.15% | 7.05% |
| FWD | 236 | 52 | 170 | 14 | 14 | 0 | 0 | 14 | 117 | 31 | 8 | 156 | 75% | 19.87% | 5.13% |

### 3.2 Validation split (последние 10 матчей)
| Позиция | N | Не вышли | Сыграли (решено) | Pending | База unknown | Provisional topup | Manual review | x0 | x1 | x1.5 | x2 | Деноминатор бонуса | x1 | x1.5 | x2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| GK | 51 | 31 | 20 | 0 | 0 | 0 | 0 | 0 | 12 | 6 | 2 | 20 | 60% | 30% | 10% |
| DEF | 149 | 48 | 96 | 5 | 5 | 0 | 0 | 6 | 56 | 32 | 2 | 90 | 62.22% | 35.56% | 2.22% |
| MID | 113 | 24 | 82 | 7 | 6 | 1 | 0 | 3 | 61 | 13 | 5 | 79 | 77.22% | 16.46% | 6.33% |
| FWD | 131 | 31 | 93 | 7 | 7 | 0 | 0 | 7 | 65 | 16 | 5 | 86 | 75.58% | 18.6% | 5.81% |

### 3.3 Сравнение с v1 (full, среди бонусников)
| Позиция | v1 x1 | v1 x1.5 | v1 x2 | v2 x1 | v2 x1.5 | v2 x2 | Цель x1 70-80 | Цель x1.5 15-25 | Цель x2 3-7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| GK | 52.63% | 34.21% | 13.16% | 71.05% | 23.68% | 5.26% | 70-80% | 15-25% | 3-7% |
| DEF | 68.48% | 27.17% | 4.35% | 68.48% | 27.17% | 4.35% | 70-80% | 15-25% | 3-7% |
| MID | 71.15% | 21.15% | 7.69% | 71.79% | 21.15% | 7.05% | 70-80% | 15-25% | 3-7% |
| FWD | 83.97% | 10.9% | 5.13% | 75% | 19.87% | 5.13% | 70-80% | 15-25% | 3-7% |

### 3.4 Выводы по калибровке
- **GK:** v2 приводит к 71.05 / 23.68 / 5.26 (denom 38) — в целевых диапазонах. На validation 60/30/10 (denom 20) — волатильность малой выборки.
- **DEF:** 68.48 / 27.17 / 4.35 (184) — x1 чуть ниже 70, x1.5 чуть выше 25; вне приоритетов B3.1, но требует наблюдения.
- **MID:** 71.79 / 21.15 / 7.05 (156) — x2 borderline (чуть выше 7). Validation 77.22/16.46/6.33.
- **FWD:** 75.0 / 19.87 / 5.13 (156) — в целевых диапазонах. Validation 75.58/18.6/5.81.
- Критерии **не объявляются окончательно утверждёнными**. Нужна проверка на расширенной репрезентативной выборке после закрытия O-B2-004.

## 4. Проверка обязательных требований B3 (статус)

| Требование | Статус | Доказательство / примечание |
|---|---|---|
| Модуль статистики: адаптер провайдера | Реализовано (код) | `lib/bonus2/performance/provider_adapter.ts`; использует `SstatsClient`, guard feature flags, concurrency+dedupe, runtime validation. |
| Runtime-валидация ответов | Реализовано | `lib/bonus2/performance/runtime_validation.ts` + тесты. |
| Канонические ID / связи ID / импорт подтверждённых маппингов | Реализовано (код + импорт) | draft `player_provider_identities`; `lib/bonus2/performance/import_mappings.ts`; импортирует auto_confirmed/confirmed из `mapping_results_enriched.json` и решения HTML-tool. |
| Снимки матчевой статистики / versioning | Реализовано (схема + кодовые структуры) | таблица `player_match_stat_snapshots` (hash, version, is_latest, supersedes, correction_reason). |
| Кеш/дедуп | Реализовано | client disk cache; adapter in-flight dedupe (`InFlightDedupe`). |
| Ограничение параллельных запросов | Реализовано | `ConcurrencyLimiter`. |
| Backoff/jitter/Retry-After | Реализовано | `lib/bonus2/client.ts` (уже было) + adapter использует client. |
| Расписание повторов 5/15/30/60/360/1440 | Реализовано | `lib/bonus2/performance/retry_schedule.ts` + тест. |
| Импорт решений HTML-инструмента | Реализовано (код) | `importManualReviewDecisions()`; вход — решения из HTML/JSON. |
| Карантин аномальных матчей O-B2-003 | Реализовано (код) | `quarantine.ts` + `verify.ts`; mismatch => quarantine/manual review, без автоначисления. |
| Очередь ручной проверки | Реализовано (кодовая модель) | `ManualReviewItem` + quarantine/manual-review reason codes. |
| Controlled integration point | Реализовано | `integration_point.ts`; shadow/disabled = no-op; enabled не подключён к существующим таблицам. |
| Feature flags Disabled/Shadow/Dry-run/Enabled, default Disabled | Реализовано | `feature_flags.ts` + тесты. |
| Disabled не делает API/фоновые задачи/записи | Реализовано (guard) | guard бросает ошибку; adapter проверяет API flag. |
| Shadow не меняет существующие начисления | Реализовано (кодовая гарантия) | integration point возвращает skipped; allowAccrualIntegration=false. |
| Раздельное хранение результатов движка | Реализовано (схема) | `player_performance_evaluations` отдельно от `lineup_card_results`. |
| Provisional/topup/unknown semantics | Реализовано | evaluator + идемпотентность тест. |
| O-B2-003 conservative policy | Зафиксировано/реализовано в коде | verify+quarantine; auto accrual blocked on mismatch. |
| Draft migration not applied | Выполнено | файл миграции есть, не применялся. |
| Unit tests | Выполнено | 9 файлов / 45 тестов PASS. |
| Integration tests на реальной изолированной тестовой БД | **Не выполнено фактически** | В окружении нет docker/psql/supabase/pg_ctl; локальный Postgres не поднят. Нужен отдельный DB стек. |
| Typecheck | Выполнено | `npx tsc --noEmit -p tsconfig.json` PASS. |
| Production build | Выполнено | `npm run build` PASS. |
| Shadow dry-run | Выполнено | `scripts/bonus2/dry_run_b3_performance.ts` + `scripts/bonus2/calibrate_b3_1.ts`. |
| Регрессия существующих начислений | Частично | Полный test:run ранее 144 passed / 1 failed (pre-existing `triumph-cinema-static-assets` hash mismatch) / 23 skipped; B3 build/typecheck/unit tests зелёные; DB-интеграция существующих начислений не прогонялась из-за отсутствия тестовой БД. |

## 5. Тесты и проверки (фактические)

- `npx vitest run` (9 B3.1 unit файлов): **45 PASS**.
- `npm run build`: **PASS**.
- `npx tsc --noEmit -p tsconfig.json`: **PASS**.
- `npx tsx scripts/bonus2/calibrate_b3_1.ts`: **PASS**, артефакт `data/bonus2/out/b3_1_calibration_report.json`.
- Ранее в B3: `npm run test:run` — 144 passed / 1 failed / 23 skipped (168 files), 875 passed / 2 failed / 39 skipped (916 tests). Единственный fail — pre-existing `tests/unit/triumph-cinema-static-assets.test.ts` (hash mismatch vendor assets), не связан с Bonus 2.0.

## 6. Известные ограничения / блокеры

- **Нет локального Postgres/docker/supabase CLI** в окружении — реальная изолированная тестовая БД и DB-интеграционные тесты не выполнены.
- **O-B2-004** открыт: ToS/SLA/лимиты/право использования SSTATS не подтверждены. Production-автоматизация запрещена.
- Выборка 20 матчей / 869 строк мала для финальной калибровки (особенно GK: denom 38). Расширение выборки возможно только после O-B2-004 и в рамках лимитов.
- DEF x1.5 слегка выше диапазона (27.17%), MID x2 borderline (7.05%) — требуется подтверждение владельца/дальнейшая калибровка.
- 150 карточек остаются в ручной проверке (HTML tool есть).
- Реальные инварианты Supabase RLS/FK/unique на живой БД не проверены фактическим прогоном.

## 7. Что нужно для перехода к B4

1. Поднять изолированный Postgres/Supabase test stack и прогнать миграцию draft + DB integration tests.
2. Подтвердить O-B2-004 (право использования/лимиты SSTATS) документально.
3. Подтвердить владельцем калибровку v2 (или запросить корректировку) на расширенной выборке.
4. Импортировать подтверждённые 540 + ручные решения по 150.
5. Включить shadow (без accrual) на контролируемом наборе матчей.
6. Только после этого проектировать/включать B4 (competitive balance / catch-up) поверх подтверждённых B3 данных.
