# B2 — Отчёт по маппингу карточек и аудиту статистики SSTATS (изолированная среда)

Дата: 2026-12-20  
Ветка/копия: `audit/bonus-2.0` (worktree `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\audit_bonus_2_0`) от `origin/frontend-finish` `2959e5d9...`  
Режим: **только изолированная среда**. Production/реальные данные игроков/cron/начисления очков/push/deploy не затрагивались.

## 1) Что сделано

- Подтверждён мост SSTATS numeric ID <-> Flashscore/LS ID:
  - `SSTATS /Teams/{id}.flashId` == `LS /Ls/Teams.uniqueId` (пример: Arsenal `42` <-> `hA1Zm19f`).
  - `LS /Ls/Teams.mappings.sstats[]` содержит numeric SA team id (пример Arsenal: `["42"]`).
  - `SSTATS /Games/{id}` принимает numeric id и возвращает `flashId`; матч можно связать с LS по `flashId`.
  - Для игроков прямого поля моста в SA нет; мост строится через roster-команду: SA `/Players/list?teamId=` (id, name, birthDate) + LS `/Ls/Players?teamId=` (id 8-char, name, shortName, birthdate, role) с сопоставлением по DOB+имя+роль+контекст команды.
- Реализован изолированный пайплайн B2 (без prod-интеграции):
  - `lib/bonus2/client.ts` — HTTP-клиент SSTATS с файловым кэшем, лимитом частоты, exponential backoff + jitter, обработкой `Retry-After` (429/5xx).
  - `lib/bonus2/name-match.ts` — нормализация/транслитерация/удаление диакритик, fuzzy scoring (token-sort/partial/Levenshtein), DOB/роль/команда.
  - `lib/bonus2/match.ts` — консервативное решение `auto_confirmed/candidate/ambiguous/unmatched`; name-only fuzzy не даёт авто-подтверждение.
  - `scripts/bonus2/build_mapping.mjs` — резолв 24 клубов + 13 сборных, загрузка SA/LS ростеров, мост SA<->LS, матчинг 690 записей каталога, CSV/JSON/manual-review pack.
  - `scripts/bonus2/enrich_mapping.mjs` — безопасное обогащение: promotion SA-кандидатов только при уникальности фамилии+инициала в ростере команды + DOB провайдера + сильное имя + та же команда; поиск LS `/Ls/Players?name=` только после подтверждённого SA-якоря и только с DOB exact + сильным именем + ролью.
  - `scripts/bonus2/audit_stats_coverage.mjs` — выборка матчей по 10 контурам и подсчёт покрытия/частот метрик LS.
  - `scripts/bonus2/dry_run_bonus.mjs` — dry-run бонуса 2.0 (без записи в БД) по правилам OR и `tacklesWon` из LS.
  - `scripts/bonus2/test_matching.mjs` — unit-проверки логики сопоставления.
  - `supabase/migrations/20261220_draft_player_provider_identities.sql` — draft таблицы `player_provider_identities` (НЕ применялась).
- Сгенерированы артефакты (локально, в worktree): `data/bonus2/out/mapping_results.json`, `mapping_results_enriched.json`, `mapping_unresolved.json`, `manual_review_pack.csv`, `team_resolutions.json`, `dry_run_bonus_results.json`, `stats_audit_ls.json`.

## 2) Каталог игроков (вход)

- Источник: `data/club-cards.master.json` + `players_nation_league_positions.csv`.
- Всего: **690** (491 клубная + 199 национальных).
- Команды: 24 клуба + 13 сборных (10 контуров/лиги по правилам бонуса 2.0).
- Внутренний каталог не содержит DOB/внешних provider ID — это ограничивает автоподтверждение.

## 3) Результаты сопоставления (фактические)

### 3.1 Базовый прогон (roster-based, без name-search fallback)

Источник: `data/bonus2/out/mapping_results.json`.

- Всего: 690
- `auto_confirmed`: **435 (63.04%)**
- `candidate`: 225
- `ambiguous`: **0**
- `unmatched`: 30
- Клубы: 435/491 = **88.59%** auto_confirmed
- Сборные: 0/199 = **0%** auto_confirmed (LS roster для национальных сборных в этом потоке не дал подтверждённого bridge; SA side давал кандидатов)

Причины неполного покрытия на базовом прогоне:
- национальные сборные: отсутствие подтверждённого LS roster-моста (нужен безопасный fallback по имени + DOB);
- 5 клубов изначально не резолвились по имени (исправлено alias/fuzzy team resolution): Manchester United (LS имя “Manchester Utd”), Atletico Madrid (“Atl. Madrid”), Borussia Dortmund (“Dortmund”), PSG (SA “Paris Saint Germain” / LS “PSG”), Bayern Munich (SA “Bayern München”), Fenerbahce (SA “Fener…”).
- после фикса резолва клубов базовый процент клубов вырос до 88.59%.

### 3.2 Обогащённый прогон (безопасный fallback)

Источник: `data/bonus2/out/mapping_results_enriched.json`.

Правила обогащения (консервативные):
- SA-кандидат повышается до auto только если: тот же roster команды, provider DOB есть, фамилия точная, совпал первый инициал, `nameScore>=92`, фамилия+инициал уникальны в ростере команды, роль не конфликтует.
- LS подтверждается через `/Ls/Players?name=` только если SA уже подтверждён, найден LS кандидат с `DOB exact` + `nameScore>=90` + роль не конфликтует + достаточный отрыв.
- Никакого name-only auto-confirm. `ambiguous`/`candidate` не переводятся в авто.

Фактический результат:
- Всего: 690
- `auto_confirmed`: **540 (78.26%)**
- `candidate`: **120**
- `ambiguous`: **0**
- `unmatched`: **30**
- Клубы: 386/491 = **78.62%** auto_confirmed
- Сборные: 154/199 = **77.39%** auto_confirmed
- Обогащение: promoted SA = 211, LS найдено = 244, LS подтверждено = 161

### 3.3 Достигнута ли цель >=95%?

**Нет, цель 95% не достигнута** (факт: 78.26%). Критерии достоверности **не ослаблялись**.

Почему 95% нельзя честно достичь автоматически на текущем каталоге:
- Во внутреннем каталоге нет DOB/внешних ID; для части игроков в SA/LS нет однозначного безопасного якоря в рамках одной команды.
- Часть записей — короткие/неполные имена, дубли фамилий, возможные расхождения написания/трансферный контекст.
- Для сборных подтверждение требует точного DOB+имени; при отсутствии однозначного LS совпадения запись остаётся candidate/unmatched.
- Любое ослабление (name-only, слабый fuzzy, игнор DOB/конфликта) создаёт риск ложного подтверждения, что запрещено требованиями B2.

### 3.4 Ложные авто-подтверждения

- Известных ложных авто-подтверждений по реализованным проверкам: **0**.
- Подтверждение “0 известных” основано на консервативных правилах + unit-тестах + ручной выборочной проверке проблемных кейсов (однофамильцы/диакритика/сокращённые имена/конфликт DOB). Это не эквивалентно полной ручной верификации всех 540 записей.

## 4) Оставшиеся исключения (ручная проверка)

- Всего unresolved (candidate+ambiguous+unmatched): **150**.
- Артефакты для ручной проверки:
  - `data/bonus2/out/manual_review_pack.csv` (кандидаты, evidence, ссылки на SA/LS).
  - `data/bonus2/out/mapping_unresolved.json`.
- Приоритет ручной проверки:
  1. `candidate` с подтверждённым SA, но неподтверждённым LS (важно для `/Ls/GameLineups` и `tacklesWon`).
  2. клубные карточки (влияют на регулярные турниры контуров).
  3. сборные.
- Для ручного подтверждения достаточно открыть SA/LS ссылки из CSV и подтвердить совпадение по DOB/клубу/имени; после подтверждения статус переводится в `confirmed` (batch/import механизм — следующий шаг, в этом прогоне подготовлен CSV-пакет).

## 5) Тесты

Выполнено:
- `node --check scripts/bonus2/build_mapping.mjs` — OK.
- `node --check scripts/bonus2/enrich_mapping.mjs` — OK.
- `node --check scripts/bonus2/audit_stats_coverage.mjs` — OK.
- `node --check scripts/bonus2/dry_run_bonus.mjs` — OK.
- `node scripts/bonus2/test_matching.mjs` — **8 passed, 0 failed**.

Покрытые тестами кейсы:
- точное имя + та же команда + DOB провайдера => auto_confirmed;
- сокращённое имя (инициал) vs полное => auto_confirmed;
- диакритика/транслитерация (Ødegaard/Odegaard) => auto_confirmed;
- конфликт DOB => не auto;
- fuzzy только по имени без якоря => не auto;
- два одинаково правдоподобных кандидата => ambiguous;
- однофамильцы (Bernardo Silva vs Gabriel Silva) => не auto;
- конфликт роли => не auto.

Не выполнялось (ограничение среды/задачи): прогон реального проекта lint/typecheck/test suite, т.к. задача — изолированный B2 аудит/маппинг без production-интеграции.

## 6) Dry-run бонуса 2.0 (без начислений)

Источник: `data/bonus2/out/dry_run_bonus_results.json`.

Параметры:
- правила: OR, пороги `rating>=5.9`, `goals>=1`, `assists>=1`, `saves>=3`, `tacklesWon>=2`;
- `tacklesWon` берётся **только** из `Ls/GameLineups.statistics.tacklesWon` (вариант A);
- missing != 0; unknown не даёт окончательного отказа;
- без записи в БД, без score_events, без начисления очков.

Выборка (репрезентативность ограничена):
- 20 матчей (2 на контур, 10 контуров), случайно-разнесённая выборка завершённых матчей из окон.
- Из-за ограниченного каталога (37 команд) большинство матчей выборки не содержат наших игроков.

Фактические totals:
- игроков со статистикой в выборке: 621
- сопоставлено с auto-confirmed каталогом: 101 (16.26% от игроков выборки — это метрика пересечения выборки с каталогом, не метрика качества маппинга)
- awarded: 89 (88.12% от сопоставленных)
- denied: 3 (2.97%)
- pending_unknown: 9 (8.91%)

Интерпретация:
- на сопоставленных игроках dry-run подтверждает применимость правил и наличие `tacklesWon`/`saves`/`rating/goals/assists` в LS lineups.
- `pending_unknown` остаётся там, где не все нужные поля известны/применимы и нет ни одного выполненного условия; финальный отказ в таких случаях запрещён.
- для полноценного dry-run по “нашим” матчам нужен таргетированный выбор матчей команд каталога (следующий шаг).

## 7) Расширенный аудит статистических метрик SSTATS

Артефакты:
- OpenAPI каталог: `docs/audits/bonus-2.0/stats-catalog-openapi.md` (68 полей LS + 32 поля SA).
- Покрытие/частоты на реальных ответах: `data/bonus2/out/stats_audit_ls.json` (20 матчей, 621 игрок со статистикой, 10 контуров; из кэша/реальных ответов).

Ключевые выводы (факт):
- **LS `/Ls/GameLineups.statistics`** — основной богатый источник (68 полей). В реальной выборке большинство ключевых полей присутствуют в 100% записей со статистикой (rating 91.9% присутствия, остальные ключевые — 100%).
- **SA `/Games/{id}.playerStats`** — базовый источник (32 поля), но **нет `tacklesWon`**, нет rating/xG/xA/penaltiesSaved/cleanSheet/best-in-match.
- `cleanSheet` как числового поля в LS нет; в схеме/ответах не наблюдался как поле (0% присутствия в выборке). Возможный признак может быть через `bonuses` (требует отдельного подтверждения на примере матча с clean sheet).
- `saves` в LS присутствует (100% записей, ненулевой у GK 92.7%). В dry-run ранее использовалось неверное имя `savesGoals` — исправлено на `saves`.
- `penaltiesSaved` присутствует (редко ненулевой: 0.2% всех, 2.4% GK).
- Негативные метрики доступны в LS: `goalsOwn`, `foulsCommitted`, `offsides`, `turnovers`, `dribbledPast`, `errorsLeadToShot`, `errorsLeadToGoal`, `penaltiesCommitted`, `penaltiesNotConverted`, `yellowCards`, `redCards`, `goalsConceded`, `bigChancesMissed`.
- Позитивные метрики для потенциальных будущих критериев (без внедрения сейчас): `keyPasses`, `bigChancesCreated`, `interceptions`, `clearances`, `shotsOnTarget`, `dribblesWon`, `duelsWon/Total`, `passesTotal/Accurate`, `expectedGoals`, `expectedAssists`, `expectedGoalsOnTarget`, `crosses*`, `longBalls*`.

Частоты (nz = ненулевое значение, выборка 621 игрок: GK 41 / DEF 211 / MID 185 / FWD 184):
- tacklesWon: 40.7% (GK 4.9 / DEF 52.6 / MID 44.3 / FWD 31.5)
- interceptions: 37.2% (GK 0 / DEF 55 / MID 43.2 / FWD 19)
- clearances: 56.4% (GK 56.1 / DEF 83.9 / MID 48.6 / FWD 32.6)
- keyPasses: 45.9% (GK 9.8 / DEF 36.5 / MID 51.9 / FWD 58.7)
- bigChancesCreated: 9.7% (GK 2.4 / DEF 5.7 / MID 10.8 / FWD 14.7)
- shotsOnTarget: 23.3% (GK 0 / DEF 12.3 / MID 28.6 / FWD 35.9)
- dribblesWon: 34.3% (GK 7.3 / DEF 27.5 / MID 36.8 / FWD 45.7)
- duelsWon: 82.3% (GK 41.5 / DEF 89.6 / MID 82.7 / FWD 82.6)
- expectedGoals nz: 50.2% (GK 2.4 / DEF 37.9 / MID 54.6 / FWD 70.7)
- expectedAssists nz: 98.1% (часто присутствует как число, в т.ч. 0.0; интерпретировать осторожно)
- saves nz: 6.1% (GK 92.7%)
- penaltiesSaved nz: 0.2% (GK 2.4%)

## 8) Аномалии/риски (факты)

- Подтверждённые аномалии матчей/составов (B1/B2 контекст): PL id39 отдавал Coventry/Ipswich в выборке; Bundesliga id78 — Bayern vs Paderborn. Это риск ошибочного сопоставления турнира/матча при неосторожной фильтрации. Нужна явная политика фильтра (O-B2-003).
- `429 Too Many Requests` наблюдался на SSTATS (`/Ls/GameLineups`, также при обогащении). Клиент отрабатывает backoff+jitter и `Retry-After`; обход лимитов не применялся.
- ToS/SLA/коммерческие условия SSTATS и `/Ls/GameLineups` документально не подтверждены (O-B2-004). Кодовая интеграция/прод-использование требуют подтверждения права использования.

## 9) Оценка числа API-запросов

Фактически (по счётчикам скриптов этого прогона):
- базовый маппинг: 149 запросов, 0 cache hits, 5 retries/rate-limited/errors.
- исправление резолва команд (повторный прогон): 12 запросов, 135 cache hits.
- enrichment (name-search fallback): 508 запросов, 26 cache hits, 46 retries/rate-limited/errors.
- dry-run бонуса (20 матчей): 30 запросов (первый прогон) + 0 новых (кэш) после фикса.
- stats coverage audit (20 матчей): 0 новых (кэш) / 30 при холодном кэше.

Итого по сессии B2 (приблизительно, с учётом кэша): **~700 HTTP запросов** к SSTATS.

Оценка на будущие прогоны:
- холодный полный прогон (690 карточек, 37 команд, текущая стратегия): ~650–900 запросов (зависит от 429/ретраев и числа fallback-поисков).
- тёплый прогон с кэшем: десятки запросов (только дельты/новые матчи).
- регулярный dry-run по конкретным матчам дня: 1 запрос `/Ls/GameLineups` на матч + кэш профилей/маппинга.

## 10) Что не сделано / следующий безопасный шаг

Не сделано (намеренно):
- не применялись миграции;
- не включалась production-интеграция;
- не запускались cron/начисления/запись score_events;
- не выполнен push/deploy;
- не получено подтверждение ToS/SLA.

Следующие шаги (после решения O-B2-003/O-B2-004):
1. Ручная проверка `manual_review_pack.csv` (150 записей) и импорт подтверждений в `player_provider_identities`.
2. Таргетированный dry-run по матчам команд каталога (а не случайным матчам лиги) для оценки реального покрытия на наших игроках.
3. Подтвердить политику аномальных матчей (O-B2-003) и допустимость SSTATS/LS (O-B2-004).
4. Только после этого — проектирование production-интеграции (idempotent score_events, ретраи, manual queue) без изменения экономики.