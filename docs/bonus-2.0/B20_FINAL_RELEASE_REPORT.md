# B20 FINAL RELEASE REPORT

Дата: 2026-12-25 (UTC)
Ветка/рабочая директория: `integration/bonus-2.0-b9` (локально), production Render опубликован на `7170633`
Production SHA: `7170633` (подтверждено владельцем: B19 опубликован на Render; локальный `HEAD` = `7170633`)
Режим на момент контроля: Shadow (DB `b13_release` = shadow), начисления Bonus 2.0 не включены.

## B20 FINAL — фактическое начисление (production DB, проверено)

- DB gate (production): `enabled`, `service=srv-dcmiijeq1p3s73ddu5tg`, `boundary=2026-12-26T06:00:00Z`.
- Причина первого 503: невалидный формат `BONUS2_ACTIVATION_AT` (исправлено владельцем; Sync cron #2131 success). Доп. блокер: `sstats_budget.observe_reserved=579` при выключенном observe блокировал sync-лан SStats (локальный 429/quota) — `observe_reserved` переведён в `0` (DB), 2 quota-check сброшены. API-бюджет SStats не расходовался (`b16_reserved=408` до/после).
- Начисление выполнено штатным guarded-механизмом (`withRunner` + `applyBonus2Package`/release gates) против production DB с reuse подтверждённых shadow-оценок (без повторного сбора SStats и без ожидания 6/24).

**Фактический результат:**
- `player_performance_evaluations` enabled resolved+finalizable: **122** (положительных **117**, x0 **5**), сумма **4215**.
- `score_events lineup_bonus` от enabled-оценок: **117** событий, **4215** очков (x0 без положительного score_event — корректно).
- `score_events lineup_bonus` всего: **328** / **8045**. Дублей по `ref_id`: **0**.
- Legacy сохранён: 211 legacy / 3830 не изменялись; пересечения с Legacy не продублированы.
- Из 176 shadow-finalizable: 40 уже имели legacy lineup_bonus score_event (исключены ранее), 136 без legacy score_event. Из этих 136: **122 начислены** (117 + 5 x0), **14 не начислены по защите mutual exclusion** (`lineup_card_results.method=manual`) — защита от двойного начисления, корректно.
- Готовых не-ручных к начислению (shadow finalizable, нет score_event, нет manual): **0**.
- Остаток 14 = manual-overlap без score_event: защищены, не начислять.

**Автоматизация/будущее:** фикс (reuse подтверждённых shadow-оценок + skip уже применённых enabled) в локальных коммитах `4d4b879`, `2be7a76` (не запушены). Для автоматической обработки будущих матчей этим путём нужен деплой этих коммитов в Render/GitHub-контур. Задеплоенный `7170633` содержит B19 fix, но не содержит этот reuse-фикс.
**Достижения:** `BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED` не включался (NO-GO до отдельного решения после проверки UI/рейтингов/команды недели).
**Команда недели:** ручная публикация по runbook после проверки критериев; не выполнялась.
**89 no_stats/infinity:** удержаны.

## 1. Контроль перед активацией (read-only, production DB)

- Production commit: `7170633` (локальный HEAD совпадает; публикация подтверждена владельцем).
- DB `bonus2_engine_settings.b13_release`: `mode=shadow`, `service=srv-dcmiijeq1p3s73ddu5tg`, `boundary=2026-12-21T00:00:00Z`, `updated_at=2026-12-24 15:44:53Z`. Тестового маркера `bonus2_isolated_test_contour` нет.
- Runner: свободен (`owner=null`, `expires_at=null`), `last_status=ok`, `last_finished=2026-12-24T20:35:36Z`.
- Бюджет SStats: `b16_reserved=408/519`, остаток 111; `daily_limit=729`, `observe_reserved=579`, `cooldown=0`.
- Контрольная ведомость B19 подтверждена без изменений:
  - 176 подтверждённых shadow-слотов (`resolved`, `finalizable_now=true`).
  - 40 пересечений с Legacy `lineup_bonus` (исключены из начисления).
  - 136 готовых к обработке слотов, 4620 очков за выступление, missing compensation snapshots = 0.
  - Распределение множителей: x0=5, x1=81, x1.5=34, x2=16.
  - 86 переходных компенсационных снимков (`enabled`, `source=b19_transitional_x1_no_historical_snapshot`, `x1.00`) присутствуют; все 136 готовых слотов используют переходный x1.
  - 211 исторических Legacy-событий `lineup_bonus` на 3830 очков — без изменений.
  - Дубликатов `lineup_bonus` (по `ref_id`) не найдено.
- Новых подтверждённых выступлений после B19: не обнаружено (готовых по тем же критериям по-прежнему 136/4620). Остаток `no_stats`/infinity: 89.
- Подтверждённые оценки доступны (176 resolved/finalizable). Legacy защищён (существующие score_events/проверка пересечения; кодовая взаимная блокировка через `BONUS2_UNIFIED_ACCRUAL_ENABLED` и проверки уже применённых accrual).

Вывод контроля: данные для начисления ведомости B19 готовы; дубли/пропуски/новые подтверждённые выступления не обнаружены.

## 2. Что блокирует фактическую активацию из этой сессии

Фактическая активация/начисление **не выполнены** в этой сессии, потому что:
- Нет доступа менять переменные окружения Render и переменные GitHub Actions (только owner). Без этого штатный cron `/api/cron/bonus2` на Render не перейдёт в enabled-режим.
- DB-допуск `b13_release` нельзя переключать на `enabled`, пока Render env ещё в shadow: маршрут `/api/cron/bonus2-observe` проверяет DB-допуск на shadow+boundary и сломается при рассинхроне. По состоянию B18 observe включён в GitHub (`BONUS2_OBSERVE_ENABLED=true`), cron начислений выключен (`BONUS2_CRON_ENABLED=false`).
- Секрет `CRON_SECRET` недоступен, поэтому вручную вызвать production cron endpoint нельзя.
- Runbook требует координацию: остановить observe/выплаты, дождаться свободного runner, затем переключить DB допуск, затем Render env, затем включить cron. Частичное переключение опасно.

Фактические начисления в production DB не выполнялись. Пользовательские балансы не менялись.

## 3. Единый точный список действий владельца (порядок обязателен)

Контекст: Render service `srv-dcmiijeq1p3s73ddu5tg` (`https://football-race-k11z.onrender.com`), GitHub workflow `.github/workflows/sync-cron.yml` (ветка `frontend-finish`), Supabase production DB. Граница (boundary) для enabled — следующий будущий игровой день: `2026-12-26T06:00:00+00` (matchday `2026-12-26`, `opens_at=2026-12-26 06:00:00+00`, status=scheduled). Это значение должно совпадать в Render env `BONUS2_ACTIVATION_AT` и в DB `b13_release.boundary`.

### Шаг A — GitHub Actions (repo vars)
1. `BONUS2_OBSERVE_ENABLED`: `true` -> `false` (остановить shadow observe до переключения DB допуска).
2. `BONUS2_CRON_ENABLED`: оставить `false` до завершения шагов C/D.

### Шаг B — Дождаться свободного runner / проверить БД
- Убедиться, что `bonus2_runner` свободен (`owner null`, `expires_at` null/в прошлом). Текущее состояние: свободен.
- Не менять допуск при активной аренде.

### Шаг C — Supabase/DB (SQL, выполнить с правами записи)
Выполнить транзакцию (runbook B13, раздел 5). Значения:
- `service_id = srv-dcmiijeq1p3s73ddu5tg`
- `mode = enabled`
- `boundary = 2026-12-26T06:00:00+00`

```sql
begin;
select * from public.bonus2_runner where singleton for update;
insert into public.bonus2_engine_settings(key,value)
select 'b13_release',jsonb_build_object('service','srv-dcmiijeq1p3s73ddu5tg','mode','enabled','boundary','2026-12-26T06:00:00+00')
where 'enabled' in ('shadow','enabled') and '2026-12-26T06:00:00+00'::timestamptz>now()
 and exists(select 1 from matchdays where opens_at='2026-12-26T06:00:00+00'::timestamptz)
 and exists(select 1 from public.bonus2_runner where singleton and expires_at<=clock_timestamp())
on conflict(key) do update set value=excluded.value,updated_at=now()
returning key,value;
-- Ожидаемо 1 строка: mode=enabled, boundary=2026-12-26T06:00:00+00, service=srv-dcmiijeq1p3s73ddu5tg. Иначе ROLLBACK.
commit;
```

### Шаг D — Render env (service `srv-dcmiijeq1p3s73ddu5tg`)
Сохранить текущие значения перед изменением. Установить/сверить:

| Переменная | Старое значение | Новое значение |
|---|---|---|
| `BONUS2_ENGINE_MODE` | `shadow` (проверить фактически) | `enabled` |
| `BONUS2_PROD_ENABLE_APPROVED` | отсутствует/проверить фактически | `OWNER_APPROVED_B13` |
| `BONUS2_ALLOW_API_REQUESTS` | проверить фактически | `true` |
| `BONUS2_ALLOW_BACKGROUND_JOBS` | проверить фактически | `true` |
| `BONUS2_ALLOW_ENGINE_WRITES` | проверить фактически | `true` |
| `BONUS2_ALLOW_ACCRUAL_INTEGRATION` | `false` (проверить фактически) | `true` |
| `BONUS2_UNIFIED_ACCRUAL_ENABLED` | `false` (проверить фактически) | `true` |
| `BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED` | `false` (проверить фактически) | `false` на первый прогон начислений; включить `true` только после успешной проверки основных начислений (шаг F) |
| `BONUS2_ACTIVATION_AT` | проверить фактически | `2026-12-26T06:00:00+00` |
| `BONUS2_RENDER_SERVICE` | должен быть `srv-dcmiijeq1p3s73ddu5tg` | `srv-dcmiijeq1p3s73ddu5tg` (не менять) |
| `BONUS2_DB_HOST` | должен совпадать с host `DATABASE_URL` | не менять (сверить) |
| `SSTATS_ENABLED` | `true` (проверить фактически) | `true` |
| `ACHIEVEMENTS_ENABLED` | проверить фактически | не менять до шага F; затем `true` только при отдельном решении |
| `NEXT_PUBLIC_ACHIEVEMENTS_ENABLED` | проверить фактически | не менять сейчас (применяется только при сборке; текущий production уже собран) |

Примечание: `NEXT_PUBLIC_*` применяется при сборке. Текущий production уже собран (`7170633`). Изменение NEXT_PUBLIC без пересборки эффекта не даст; пересборка — отдельное действие.

### Шаг E — Включить cron начислений
- GitHub Actions var `BONUS2_CRON_ENABLED`: `false` -> `true`.
- `BONUS2_OBSERVE_ENABLED` оставить `false` (observe route в коде работает только в shadow-режиме).
- Дождаться запуска workflow (каждые 5 мин) или выполнить workflow_dispatch (`mode=all`/`sync`) по политике репо. Проверить ответ `/api/cron/bonus2` через логи Actions: 200/202/204.

### Шаг F — Проверка после первого прогона начислений
- Проверить, что создано 136 новых начислений (`lineup_bonus`) без дублей, суммы соответствуют ведомости (итого 4620). Legacy 211/3830 не изменился.
- Проверить 5 слотов x0: финальный результат без положительного начисления.
- Если основной контур корректен — включить `BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED=true` (Render env). Для публичного отображения достижений потребуется отдельное решение по `ACHIEVEMENTS_ENABLED`/`NEXT_PUBLIC_ACHIEVEMENTS_ENABLED` и пересборка. Если есть ошибка — не включать достижения.

## 4. Исторические начисления (контрольная ведомость, не выполнены)

| Участник | Готовых слотов | x0 | x1 | x1.5 | x2 | Итог к начислению |
|---|---:|---:|---:|---:|---:|---:|
| Димасик | 11 | 0 | 6 | 3 | 2 | 380 |
| Захар | 22 | 0 | 18 | 2 | 2 | 670 |
| Клык | 12 | 0 | 7 | 5 | 0 | 405 |
| Малек | 3 | 1 | 1 | 1 | 0 | 65 |
| Мальбер | 10 | 0 | 6 | 3 | 1 | 350 |
| Прокси | 27 | 3 | 12 | 8 | 4 | 915 |
| Серхио | 17 | 0 | 9 | 5 | 3 | 605 |
| Скуби | 22 | 0 | 13 | 5 | 4 | 900 |
| Фуззян | 12 | 1 | 9 | 2 | 0 | 330 |
| **Итого** | **136** | **5** | **81** | **34** | **16** | **4620** |

Исключено (уже начислено Legacy): 40 слотов. Legacy не пересчитывать/не удалять/не дублировать.

## 5. Автоматическая работа после активации (что обеспечит код)

- `/api/cron/bonus2` (GitHub schedule `*/5`, `BONUS2_CRON_ENABLED=true`) вызывает `runBonusQueue`: daily open/settle + обработка подтверждённых карточных бонусов (привязка, подтверждение, расчёт, начисление, компенсация по очкам через snapshot, компенсация по дистанции по правилам daily/settle, обновление результатов).
- Observe-route остаётся shadow-only по коду; для enabled использовать основной cron `bonus2`.
- Искусственное ожидание для исторических матчей исправлено в B19 (уже в `7170633`).
- Ручной запуск после каждого матча не требуется при включённом cron.
- Риск двойного начисления Legacy/Bonus2: взаимоисключение по `BONUS2_UNIFIED_ACCRUAL_ENABLED` (`assertAccrualPathAllowed`) + проверки существующих score_events/результатов + идемпотентность apply.

## 6. Оставшиеся 89 выступлений

- 89 слотов в статусе `no_stats` (infinity, удержаны B16_HOLD), включая 2 проблемных матча Кубка Турции.
- Релиз не блокируют. Остаются в существующей очереди/статусе удержания.
- Бюджет SStats остаток 111. Повторять только при обоснованной вероятности появления недостающих данных; отсутствующую статистику не считать нулевой; бюджет на бессмысленные повторы не тратить.

## 7. Достижения Bonus 2.0

- Не активированы (и не должны активироваться до успешной проверки основных начислений).
- Кодовые флаги: `BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED` (server), `ACHIEVEMENTS_ENABLED` / `NEXT_PUBLIC_ACHIEVEMENTS_ENABLED` (общий контур).
- Граница учёта в коде использует activation boundary (`m.kickoff_utc >= boundary`) — при boundary `2026-12-26T06:00:00+00` ретроактивная выдача за исторические матчи до boundary не произойдёт.
- При любой некорректности основного контура начислений достижения не включать.

## 8. Интерфейсы

- Кодовая проверка: смешивание статусов исправлено в B19 (уже в `7170633`). Источники рейтингов/команды недели используют подтверждённые оценки (`resolved/finalizable_now`), не ждут фактического начисления.
- Фактический браузерный прогон 5 вкладок после начислений не выполнен (начисления не выполнены). После шага E/F выполнить ручную проверку: Обзор и форма, Выступления и очки, Личные отчёты, Умный скаутинг, Команда недели, Рейтинг менеджеров, Рейтинг коллекционеров, Match Center/архив.
- Дизайн не менялся.

## 9. Откат

- При критической ошибке: GitHub `BONUS2_CRON_ENABLED=false` (observe оставить false), дождаться свободного runner; в DB вернуть `b13_release` в disabled/shadow по runbook; на Render выключить `BONUS2_ALLOW_ACCRUAL_INTEGRATION` и `BONUS2_UNIFIED_ACCRUAL_ENABLED`, затем при необходимости вернуть предыдущий SHA. Уже выданные очки не удалять. Не восстанавливать дамп поверх прогресса.
