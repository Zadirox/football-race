# B3 — Statistical & Performance Engine (итоговый отчёт)

Дата: 2026-12-20  
Ветка/копия: `audit/bonus-2.0` (изолированная копия `_work_f431/audit_bonus_2_0`, база `2959e5d9f5c7a112d36814d219575f0ad690e8c3`).  
Режим: **только разработка и dry-run в изоляции**. Production/БД игроков/cron/реальные начисления/push/deploy не выполнялись.

## 1. Входной контроль (выполнен до кода)

Проверены 4 пункта из задания B3:

1. **Суммы очков в симуляции** — арифметического расхождения нет (новая 66 705 / 75 859 / +9 154; старая 47 000 / 54 479 / +7 479 совпадают с отчётом).
2. **Методическое расхождение симуляции «намеренное отставание»** — основной прогон (11 игроков) и пара сравнения лага (9 игроков) используют один seed, но разный состав => разный поток случайных событий. Базовый Малек в паре лага = 9 514, в основной таблице = 9 781. Сравнение внутри пары лага корректно; прямая сопоставимость с основной таблицей ограничена. Зафиксировано в `B2_2_ERRATA.md`.
3. **Отрицательные проценты отставания** — в JSON/таблицах есть отрицательные значения для лидеров выше среднего топ-3 (например −7,63%), при этом формула в тексте была записана с обнулением. Множитель компенсации считает отставание с обнулением (корректно), отображаемый процент — без обнуления. Исправление: разделять `catchupGapPct` (для правил) и `distanceFromTop3Pct` (для отображения). Зафиксировано в errata.
4. **35 компенсационных кубиков у неактивного новичка** — это сумма 35 кубиков за 28 дней, когда модельный новичок был активен и выполнил >=80% доступных прогнозов в эти дни. Правило дня соблюдено; формулировка в отчёте двусмысленная. Зафиксировано в errata.
5. **Фактическое распределение калиброванных множителей** — артефакт `performance_eval_recommendation.json` (калиброванные критерии, 869 строк) дал: GK 52.63/34.21/13.16 unknown 61.62%; DEF 68.48/27.17/4.35 unknown 37.41%; MID 78.34/16.56/5.10 unknown 34.58%; FWD 87.66/7.79/4.55 unknown 34.75%; общий unknown 38.67%. Таблица 3.1 в FINAL_BALANCE_REPORT была рассинхронизирована (содержала старые захардкоженные числа симуляции). Дополнительно выявлен баг семантики старой оценки: строка помечалась unknown, если неизвестность была на любом уровне (x1/x1.5/x2), даже когда нижний уровень уже доказан.

Создана записка `docs/bonus-2.0/B2_2_ERRATA.md`, ссылки добавлены в финальные B2.2 документы.

## 2. Реализованные модули

### 2.1 Ядро оценки (чистое, детерминированное)
- `lib/bonus2/performance/types.ts` — типы нормализованной статистики, критериев, уровней, результата оценки, статусов.
- `lib/bonus2/performance/config.ts` — версионируемая конфигурация правил `b2_calibrated_v1` (status `dry_run`, не утверждена владельцем для production). Содержит универсальный x1 и позиционные x1.5/x2.
- `lib/bonus2/performance/evaluator.ts` — детерминированный движок: вычисляет критерии (true/false/null), уровни, максимальный доказанный уровень, безопасный предварительный уровень, причины неизвестности, рассчитанную награду, признак возможности доначисления.
- `lib/bonus2/performance/normalize.ts` — нормализация сырой строки lineups-провайдера в каноническую статистику; missing остаётся `null` (не 0); вычисляет played/unknown консервативно.
- `lib/bonus2/performance/verify.ts` — проверка контекста матча (ID, команды, дата, турнир/сезон, статус, присутствие игрока в составе) с ошибками/предупреждениями и флагом ручной проверки.
- `lib/bonus2/performance/index.ts` — экспорт.

### 2.2 Статистика/провайдер (существующий каркас + B3)
- `lib/bonus2/client.ts` (существовал) — SSTATS клиент с кэшем, minInterval, exponential backoff, jitter, Retry-After, timeout, ограничением повторов.
- `lib/bonus2/match.ts` / `lib/bonus2/name-match.ts` (существовали) — матчинг/идентификация; минимальные type-fixes для strict TS (без изменения логики).

### 2.3 Dry-run/сравнение
- `scripts/bonus2/dry_run_b3_performance.ts` — dry-run на кэшированных lineups + подтверждённых маппингах; строит JSON и MD отчёт.
- `scripts/bonus2/eval_b3_engine_on_cache.ts` — apples-to-apples оценка движка B3 на той же выборке 869 строк (20 матчей) для сравнения со старой оценкой.
- Артефакты: `data/bonus2/out/b3_dry_run_performance.json`, `data/bonus2/out/b3_engine_eval_compare.json`, `docs/bonus-2.0/B3_DRY_RUN_REPORT.md`.

## 3. Миграции и модель данных

Добавлена draft-миграция: `supabase/migrations/20261220_b3_performance_engine_draft.sql` (**NOT APPLIED**).

Модель (гибрид, отдельное хранилище, старый механизм не тронут):

1. `player_provider_identities` — соответствия внутренних карточек и provider ID (статусы candidate/auto_confirmed/confirmed/rejected/ambiguous/unmatched, evidence, review, canonical_player_key для club+national одной личности, уникальности по подтверждённым связям).
2. `player_match_stat_snapshots` — сырые/нормализованные снимки статистики матча игрока, hash полезной нагрузки, версия снимка, `is_latest`, ссылка на предыдущий снимок, статус валидации, ошибки валидации.
3. `player_performance_evaluations` — отдельные результаты движка B3 (не `lineup_card_results`): матч/слот/профиль/карта/редкость/позиция, provider IDs, snapshot, версия правил, статус, participation, max proven/provisional, finalizable, blocked levels, unknown reasons, matched criteria, level evals, source stats, рассчитанные/начисленные очки, topup, режим (`shadow/dry_run/enabled`), recheck attempts/next_recheck_at, evaluation hash.
4. `performance_award_corrections` — аудит корректировок (grant/topup/manual_debit/manual_grant/void), до/после, причина, evidence, актор/подтверждение, idempotency_key unique.

RLS: admin write; player read own evaluations/corrections. Никаких production grants/начислений.

## 4. Полная таблица калиброванных критериев ×1.5 / ×2 (конфиг `b2_calibrated_v1`, dry-run)

> Статус: калиброванная рекомендация B2.2 для dry-run. Не утверждена владельцем для production.

### Универсальный ×1 (все позиции, OR)
- Рейтинг >= 5.9
- Голы >= 1
- Голевые передачи >= 1
- Сейвы >= 3
- Успешные отборы >= 2 (только tacklesWon)

### GK (вратарь)
| Уровень | ID | Критерий | Поля |
|---|---|---|---|
| ×1.5 | GK_x15_saves_5 | Сейвы >= 5 | saves |
| ×1.5 | GK_x15_saves_3_rating_7_5 | Сейвы >= 3 и рейтинг >= 7.5 | saves, rating |
| ×1.5 | GK_x15_pen_saved_1 | Отражённый пенальти >= 1 | penaltiesSaved |
| ×1.5 | GK_x15_cleansheet60_rating_7_0 | Сухой матч (>=60 мин, пропущено 0) и рейтинг >= 7.0 | minutesPlayed, goalsConceded, rating |
| ×2 | GK_x2_saves_7_rating_7_5 | Сейвы >= 7 и рейтинг >= 7.5 | saves, rating |
| ×2 | GK_x2_pen_saved_1_saves_4 | Отражённый пенальти >= 1 и сейвы >= 4 | penaltiesSaved, saves |
| ×2 | GK_x2_cleansheet60_saves_5_rating_7_8 | Сухой матч 60+ мин и сейвы >= 5 и рейтинг >= 7.8 | minutesPlayed, goalsConceded, saves, rating |

### DEF (защитник)
| Уровень | ID | Критерий | Поля |
|---|---|---|---|
| ×1.5 | DEF_x15_tackles_3_interceptions_2 | Успешные отборы >= 3 и перехваты >= 2 | tacklesWon, interceptions |
| ×1.5 | DEF_x15_clearances_6_rating_7_0 | Выносы >= 6 и рейтинг >= 7.0 | clearances, rating |
| ×1.5 | DEF_x15_goal_or_assist_rating_7_0 | (Гол >= 1 или передача >= 1) и рейтинг >= 7.0 | goals, assists, rating |
| ×1.5 | DEF_x15_cleansheet60_tackles_plus_interceptions_4 | Сухой матч 60+ мин и (отборы + перехваты) >= 4 | minutesPlayed, goalsConceded, tacklesWon, interceptions |
| ×1.5 | DEF_x15_keypasses_2_rating_7_0 | Ключевые пасы >= 2 и рейтинг >= 7.0 | keyPasses, rating |
| ×2 | DEF_x2_goal_cleansheet60 | Гол >= 1 и сухой матч 60+ мин | goals, minutesPlayed, goalsConceded |
| ×2 | DEF_x2_tackles_4_interceptions_2_rating_7_5 | Отборы >= 4 и перехваты >= 2 и рейтинг >= 7.5 | tacklesWon, interceptions, rating |
| ×2 | DEF_x2_rating_8_0_cleansheet60 | Рейтинг >= 8.0 и сухой матч 60+ мин | rating, minutesPlayed, goalsConceded |

### MID (полузащитник)
| Уровень | ID | Критерий | Поля |
|---|---|---|---|
| ×1.5 | MID_x15_goal_or_assist_rating_7_2 | (Гол >= 1 или передача >= 1) и рейтинг >= 7.2 | goals, assists, rating |
| ×1.5 | MID_x15_keypasses_2_tackles_plus_interceptions_3 | Ключевые пасы >= 2 и (отборы + перехваты) >= 3 | keyPasses, tacklesWon, interceptions |
| ×1.5 | MID_x15_dribbles_2_keypass_1_rating_7_0 | Успешные обводки >= 2 и ключевой пас >= 1 и рейтинг >= 7.0 | dribblesWon, keyPasses, rating |
| ×1.5 | MID_x15_tackles_4_rating_7_0 | Успешные отборы >= 4 и рейтинг >= 7.0 | tacklesWon, rating |
| ×2 | MID_x2_goals_plus_assists_2_rating_7_5 | (Голы + передачи) >= 2 и рейтинг >= 7.5 | goals, assists, rating |
| ×2 | MID_x2_keypasses_3_goal_contribution_1 | Ключевые пасы >= 3 и (гол >= 1 или передача >= 1) | keyPasses, goals, assists |
| ×2 | MID_x2_rating_8_2 | Рейтинг >= 8.2 | rating |

### FWD (нападающий)
| Уровень | ID | Критерий | Поля |
|---|---|---|---|
| ×1.5 | FWD_x15_goals_1_rating_7_2 | Гол >= 1 и рейтинг >= 7.2 | goals, rating |
| ×1.5 | FWD_x15_shots_on_target_3_rating_7_0 | Удары в створ >= 3 и рейтинг >= 7.0 | shotsOnTarget, rating |
| ×1.5 | FWD_x15_assists_1_shots_on_target_2 | Передача >= 1 и удары в створ >= 2 | assists, shotsOnTarget |
| ×1.5 | FWD_x15_dribbles_3_rating_7_0 | Успешные обводки >= 3 и рейтинг >= 7.0 | dribblesWon, rating |
| ×2 | FWD_x2_goals_2 | Голы >= 2 | goals |
| ×2 | FWD_x2_goal_1_assist_1_rating_7_5 | Гол >= 1 и передача >= 1 и рейтинг >= 7.5 | goals, assists, rating |
| ×2 | FWD_x2_shots_on_target_4_rating_7_8 | Удары в створ >= 4 и рейтинг >= 7.8 | shotsOnTarget, rating |

## 5. Результаты dry-run

### 5.1 Apples-to-apples (тот же датасет 869 строк, 20 матчей, калиброванные критерии)

Сравнение со старой оценкой (где unknown ставился при неизвестности любого уровня):

| Позиция | N | Решено (B3) | Неизвестно (B3) | База неизвестна | Возможен topup | ×0 | ×1 | ×1.5 | ×2 | Avg mult |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| GK | 99 | 100.00% | 0.00% | 0 | 0 | 7.32% | 48.78% | 31.71% | 12.20% | 1.2073 |
| DEF | 294 | 95.58% | 4.42% | 13 | 0 | 7.07% | 63.64% | 25.25% | 4.04% | 1.0960 |
| MID | 240 | 90.83% | 9.17% | 21 | 1 | 4.29% | 68.10% | 20.25% | 7.36% | 1.1319 |
| FWD | 236 | 94.07% | 5.93% | 14 | 0 | 8.24% | 77.06% | 10.00% | 4.71% | 1.0147 |

Итого: 869 строк; неизвестность снизилась с 38.67% (старая семантика оценки) до 5.64% (49/869) при корректной семантике «максимальный доказанный уровень».

### 5.2 Dry-run на кэшированных lineups с подтверждёнными сопоставлениями

- Файлов lineups: 20; строк игроков: 1082.
- Подтверждённых сопоставлений использовано (provider IDs): 471.
- Строк с подтверждённым сопоставлением: 151.
- Mapped-only: определены 94.04%, неизвестны 5.96%, ручная проверка 0%, предварительный с доначислением 0%.
- Сумма старой модели (flat 10/20/30/40): 2020; новая provisional safe: 3255; новая proven (в этом срезе совпадает): 3255.

Ограничение: mapped-only срез мал (151 строк) и зависит от покрытия кэша 20 матчей; apples-to-apples оценка на 869 строках надёжнее для выводов о распределении.

## 6. Доля результатов (B3 требование)

По apples-to-apples 869 строк:
- **Полностью определённые** (resolved/not_participated): 820/869 = 94.36%.
- **Доказанные предварительные бонусы с возможным доначислением**: 1/869 = 0.12% (MID).
- **Полностью неопределённые (база не доказана)**: 48/869 = 5.52%.
- **Требующие ручного вмешательства**: 0/869 в dry-run (ручная проверка включается правилами верификации аномалий/конфликтов; в кэш-срезе аномалий не обнаружено).

По mapped-only dry-run 151 строк: определённые 94.04%, неопределённые 5.96%, ручная проверка 0%, предварительные с доначислением 0%.

## 7. Калибровка и наблюдения (без подгонки статистики)

- **GK x2 = 12.20%** (цель 3–7%) — перекос остаётся. Требуется ужесточение/доп. комбинации после расширенной выборки.
- **GK x1.5 = 31.71%** (цель 15–25%) — выше цели.
- **FWD x1.5 = 10.00%** (цель 15–25%) — ниже цели, требуется смягчение/альтернативные условия.
- **MID x2 = 7.36%** — слегка выше верхней границы.
- **DEF x2 = 4.04%** — в целевом диапазоне.
- **Неизвестность GK после исправления семантики**: 0% в этом срезе (раньше 61.62% из-за бага оценки). Но это не означает, что данных всегда достаточно; при реальном потоке возможны missing поля (особенно saves/rating/clean sheet context) — нужен мониторинг.
- **Базовая неизвестность DEF/MID/FWD (4–9%)** связана с отсутствующими полями, нужными для доказательства x1 (в первую очередь rating/tacklesWon/saves в отдельных строках). Это безопасная неопределённость (не ноль, не начисление).

Решение не подгонять: калибровку продолжить на расширенной выборке и после подтверждения семантики missing у провайдера.

## 8. Доказательства идемпотентности

- Юнит-тест `tests/unit/bonus2-idempotency.test.ts`: одинаковый вход => одинаковый результат; сценарий «provisional x1 -> позднее x1.5» даёт один topup-delta; повторный прогон даёт delta 0; отрицательная дельта не применяется (автоматическое списание запрещено).
- Движок — чистая функция (без побочных эффектов), детерминированный.
- В схеме БД: уникальность `player_performance_evaluations(lineup_slot_id, match_id, rule_version, engine_mode)`, уникальность `performance_award_corrections.idempotency_key`, уникальность latest snapshot.
- Повторный dry-run на том же кэше даёт воспроизводимый результат (тот же скрипт/тот же кэш).

## 9. Тестирование и проверки

Выполнено:
- `npx vitest run tests/unit/bonus2-performance-evaluator.test.ts tests/unit/bonus2-performance-normalize.test.ts tests/unit/bonus2-match-verification.test.ts tests/unit/bonus2-idempotency.test.ts` — **4 файла, 26 тестов, PASS**.
- `npm run test:run` (полный прогон) — **144 passed | 1 failed | 23 skipped** (168 файлов); **875 passed | 2 failed | 39 skipped** (916 тестов). Единственный падший файл: `tests/unit/triumph-cinema-static-assets.test.ts` (2 теста хэшей vendor-ассетов) — **не связан с B3**, воспроизводится отдельно; причина: несовпадение хэша vendor-файла в worktree.
- `npx tsc --noEmit -p tsconfig.json` — **PASS** (после минимальных type-fixes в pre-existing `lib/bonus2/name-match.ts` и `lib/bonus2/match.ts`; логика не менялась).
- `npm run build` — **PASS** (Next.js production build успешен).

Покрытие тестами B3: универсальный x1 (все пороги), граничные значения, x0/x1/x1.5/x2 по позициям, missing!=0, unknown блокирует только недоказанный уровень, provisional x1 + topup, not participated, stats unavailable, manual review, детерминизм, все редкости, нормализация LS payload, верификация матча, идемпотентность/topup/no-debit.

Не выполнено (ограничение среды): интеграционный прогон против реальной БД Supabase (в изоляции нет доступной тестовой БД/применённых миграций).

## 10. Безопасность и ограничения режима

- Feature mode по умолчанию: **disabled/shadow only** (в коде/схеме режимы `shadow|dry_run|enabled`, default shadow; реальных записей в БД не делалось).
- Реальные балансы игроков не изменялись.
- Существующий `lineup_card_results` не модифицировался.
- Автоматическое списание не реализовано; correction flow только через audit-модель (variant C).
- Production/БД игроков/cron/push/deploy не выполнялись.

## 11. Оставшиеся блокеры

1. **O-B2-004 (внешний/legal)** — ToS/SLA/лимиты/право использования SSTATS/LS не подтверждены. Production-автоматизация запрещена до подтверждения.
2. **O-B2-003** — политика аномальных матчей/составов (id39/id78 и т.п.) не согласована.
3. **Калиброванные пороги x1.5/x2** — рекомендация, не утверждены владельцем. GK x2/x1.5 и FWD x1.5 требуют перекалибровки на расширенной выборке.
4. **150 карточек** — ручная проверка владельцем через HTML-инструмент (существующий).
5. **Семантика missing полей у провайдера** — требуется подтверждение (не считать нулём; но какие поля гарантированно присутствуют при «0»?).
6. **Интеграционный тест с реальной БД** — не выполнен (нет тестовой БД в этом прогоне).

## 12. План перехода к B4 (Competitive Balance Engine)

1. Подтвердить O-B2-004/O-B2-003 и калиброванные пороги.
2. Применить draft-миграции в изолированной тестовой БД, прогнать интеграционные тесты.
3. Импорт подтверждённых идентичностей (540 + решения по 150) в `player_provider_identities`.
4. Включить shadow-режим на реальных матчах (без начислений): писать `player_performance_evaluations`, сравнивать со старым manual/auto.
5. Подключить safe provisional accrual (только доначисление, idempotent) под feature flag.
6. Реализовать B4 catch-up очков/дистанции поверх подтверждённых evaluation-результатов (отдельные флаги, снимки, dry-run).
7. Добавить рейтинги (Точность/Менеджер/Коллекционер) после стабилизации B3/B4 данных.
8. Только после dry-run и подтверждения владельца — ограниченный enable.

## 13. Изменённые/созданные артефакты B3

- `docs/bonus-2.0/B2_2_ERRATA.md` (новый)
- `docs/bonus-2.0/FINAL_BALANCE_REPORT_BONUS_2_0.md`, `FINAL_GAME_DESIGN_BONUS_2_0.md`, `IMPLEMENTATION_PLAN_BONUS_2_0.md` (добавлена ссылка на errata)
- `lib/bonus2/performance/{types,config,evaluator,normalize,verify,index}.ts` (новые)
- `lib/bonus2/match.ts`, `lib/bonus2/name-match.ts` (минимальные type-fixes, логика не менялась)
- `scripts/bonus2/dry_run_b3_performance.ts`, `scripts/bonus2/eval_b3_engine_on_cache.ts` (новые)
- `supabase/migrations/20261220_b3_performance_engine_draft.sql` (новый, draft)
- `tests/unit/bonus2-performance-evaluator.test.ts`, `bonus2-performance-normalize.test.ts`, `bonus2-match-verification.test.ts`, `bonus2-idempotency.test.ts` (новые)
- `data/bonus2/out/b3_engine_eval_compare.json`, `data/bonus2/out/b3_dry_run_performance.json` (новые)
- `docs/bonus-2.0/B3_DRY_RUN_REPORT.md` (новый)
- Документы состояния: `WORKING_STATE_BONUS_2_0.md`, `HANDOFF_BONUS_2_0.md`, `DECISION_LOG_BONUS_2_0.md`, `EVIDENCE_INDEX_BONUS_2_0.md`, `BUG_REGISTER_BONUS_2_0.md` (обновляются).
