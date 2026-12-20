# Бонусы состава 2.0 — технический аудит (без реализации)

Дата аудита: 2026-12-20  
Ветка: `audit/bonus-2.0` (от актуального `origin/frontend-finish`)  
Базовый коммит: `2959e5d9f5c7a112d36814d219575f0ad690e8c3` (`frontend-finish`, актуальный на момент аудита)  
Статус: **только аудит, код/баланс/production не менялись**.

## 0. Ограничения и оговорки

- Production/БД/cron/игровой прогресс не трогались.
- Платные подписки не оформлялись. Секреты API не выводились.
- Реальные API-проверки выполнены только по доступным без ключа endpoint’ам (SSTATS public). Для Football-Data и API-Football ключи в окружении отсутствовали; реальные ответы с данными по ним не получены (зафиксированы фактические ответы об ограничении доступа).
- Любые выводы по API-Football, где нет реального ответа, помечены как «по документации/схеме (не подтверждено ключом)».
- Отсутствующее значение статистики **не считается нулём** (в аудите трактуется как `unknown/missing`).

## 1. Существующая архитектура (как сейчас)

### 1.1 Что такое «бонус состава» сейчас

Текущая функция — **ручной бонус за слот состава** (линейка состава на матч), а не автоматический бонус по статистике реального футболиста.

- Состав на матч: 3 слота на матч (`GK`, `OF1`, `OF2`). Данные: `lineup_slots` (`supabase/migrations/0011_cards_national_mvp.sql`).
- Пользователь выставляет карточки в слоты до блокировки (до kickoff / по правилам блокировки). Чтение/валидация: `lib/repo/lineups.ts`, eligibility: `lib/game/lineup-eligibility.ts`, матчинг карточки к стороне матча: `getLineupCardMatchSide` / `matchCardToMatchSide`.
- Бонус **не считается автоматически**. Админ вручную отмечает «начислить/не начислить» после FT:
  - одиночный ручной режим: `manualSetLineupBonus` (`lib/repo/admin-tools.ts`, `lib/actions/admin.ts` + `lineupBonusManualSchema`).
  - batch-режим (основной): `submitManualLineupBonusBatch` (`lib/repo/admin-tools.ts`) — админ выбирает начисленные слоты среди видимых; для остальных фиксируется «без очков».
  - ревью-отметка: `reviewManualLineupBonus`.
- Проверки перед начислением: слот существует, матч в статусе `FT`, матч уже начался, роль/редкость валидны. Начисление идемпотентно по `lineup_slot` (`upsert` в `lineup_card_results`, `score_events` с конфликтом по `season/profile/kind/ref_table/ref_id`).

### 1.2 Стоимость бонуса (существующее правило, не менять)

Стоимость зависит от редкости карточки (`lib/game/cards.ts`, `LINEUP_POINTS`):

| Редкость | Очки |
|---|---:|
| common | 10 |
| rare | 20 |
| epic | 30 |
| legend | 40 |

`computeBonusPoints` (`lib/game/card-bonus-batch.ts`) возвращает значение из `LINEUP_POINTS`.

### 1.3 Хранение и эффекты начисления

- Результат по слоту: `lineup_card_results` (уникально по `lineup_slot_id`; также уникальность по `match_id, profile_id, card_instance_id`). Поля: awarded/points/method(`manual`/`auto`)/reason/reviewed_at/awarded_by.
- Начисление очков в общий рейтинг: `score_events` с `kind='lineup_bonus'`, `ref_table='lineup_slot'`, `ref_id=slot.id`, `points`.
- Отчёт игроку (batch): `card_bonus_reports` + `card_bonus_report_items` + `card_bonus_report_seen` (`supabase/migrations/0017_card_bonus_reports.sql`, `lib/repo/card-bonus-reports.ts`). Игрок видит только начисленные (`awarded=true`).
- Достижения/прогресс: при первом успешном начислении (`!before.awarded`) пишется прогресс `lineup_bonuses_received` (achievements) и вызывается `ingestLineupBonusAward` (triumph achievements / winter). Ошибки отсутствующей triumph-схемы логируются предупреждением, не ломая ручную операцию.
- Аудит админ-действий: `admin_audit_log` (`lineup_bonus.manual/review/batch_submit`).

### 1.4 Что НЕ является «бонусом состава»

- `is_bonus` / `bonus_hit` в `questions`/matchday results — это **бонусный вопрос тура** (прогнозы), не бонус карточек состава.
- `full_team` achievement (`lib/achievements/catalog.ts`) — полнота коллекции карточек команды, не статистика реальных матчей.
- Triumph chests / Santa gift / dice — отдельные механики наград.

### 1.5 Связанные домены

- Карточки/владение: `cards`, `card_instances`, `pack_grants`, `lib/repo/cards.ts`.
- Идентификаторы игрока в карточке: `cards.player_slug`, `cards.player_id`, `cards.external_player_id`, `cards.player_name`, `cards.club_id`, `cards.national_team_id`, `cards.team_name` (используются в lineup/collection; см. `lib/repo/full-team.ts`, `lib/repo/lineups.ts`).
- Матчи/синк: `matches`/`matchdays`/`sync_runs` + `lib/repo/sync.ts`, `lib/data/footballData.ts`, `lib/data/sstats.ts`, `lib/data/normalize.ts`.
- Крон: `app/api/cron/sync/route.ts` (sync fixtures, mode full/live), `app/api/cron/triumph-maintenance/route.ts` и др. (отдельно).

## 2. Подключённые футбольные API (фактически)

| Провайдер | Статус в коде | Где используется | Ключ env | Что даёт сейчас |
|---|---|---|---|---|
| Football-Data.org v4 | Подключён (runtime fetch) | `lib/data/footballData.ts`, `lib/repo/sync.ts` | `FOOTBALL_DATA_TOKEN` / `FOOTBALL_DATA_ORG_TOKEN` | Список матчей (`/v4/matches`), матч по ID (`/v4/matches/{id}`): статус/счёт/время/команды/лиги. Без player stats. |
| SSTATS (`api.sstats.net`) | Подключён (runtime fetch) | `lib/data/sstats.ts`, `lib/repo/sync.ts` | `SSTATS_API_KEY` (опционально, код работает и без него) | Список игр (`/games/list`), детали игры (`/games/{id}`): команда/счёт/статусы/командная статистика; **в деталях также есть `playerStats`, `lineups`, `lineupPlayers`, `events`** (важно для 2.0). |
| RapidAPI (football-leagues1) | Только конфиг/упоминание | `lib/env.ts`, `app/(game)/admin/page.tsx` (подпись «логотипы и обложки») | `RAPIDAPI_KEY`, `RAPIDAPI_HOST` | Реальных fetch-вызовов в `lib/`/`app/` не найдено. Для матчевой/игроковой статистики не используется. |
| API-Football (api-sports) | Не подключён | только задача аудита | — | Альтернатива для рассмотрения (см. раздел 7). |

## 3. Доступность 5 метрик в провайдерах

Целевые метрики (ИЛИ): рейтинг ≥ 5.9; голы ≥ 1; голевые передачи ≥ 1; сейвы ≥ 3; успешные отборы ≥ 2.

| Метрика | Football-Data.org v4 | SSTATS `/games/{id}` playerStats | API-Football (документация, не подтверждено ключом) |
|---|---|---|---|
| Рейтинг | Нет (в текущем использовании/обычном v4 матчевом ответе) | **Да** (`rating`, число/`null`) | Да (`players.statistics[].games.rating`) |
| Голы | Нет player stats | **Да** (`goalsTotal`) | Да (`goals.total`) |
| Голевые передачи | Нет player stats | **Да** (`goalsAssists`) | Да (`goals.assists`) |
| Сейвы | Нет player stats | **Да** (`goalsSaves`) | Да (`goals.saves`) |
| Успешные отборы | Нет player stats | **Частично/неоднозначно**: есть `tacklesTotal`, `tacklesBlocks`, `tacklesInterceptions`; отдельного `tacklesWon/successfulTackles` не видно. `duelsWon` есть, но это **не** успешные отборы (запрещено путать). | Обычно есть `tackles.total/blocks/interceptions`; «won tackles» зависит от покрытия/поля и требует проверки на реальном ответе. |
| Идентификатор игрока | Нет (для этой задачи) | **Да** (`playerId` в playerStats/lineupPlayers) | Да (`player.id`) |
| Минуты/участие | Нет player stats | **Да** (`minutes`, `substitute`, `startXI` в lineupPlayers) | Да (`games.minutes`, `games.substitute`) |
| Позиция | Нет player stats | **Да** (в `lineupPlayers.position`: G/D/M/F/...) | Да (позиция игрока) |
| Сопоставление с командой матча | Команды матча есть | **Да** (`teamId` в lineupPlayers; home/away team IDs в game) | Да (team/player/match IDs) |

### 3.1 Критичный вывод по метрике «успешные отборы»

Текущее требование: **успешные отборы ≥ 2**. В SSTATS в реальном ответе видны `tacklesTotal/tacklesBlocks/tacklesInterceptions`, но не видно явного поля «successful tackles won». Использовать `duelsWon` нельзя по условию задачи. Использовать `tacklesTotal` как «успешные отборы» без подтверждения семантики рискованно (может означать попытки/всего отборов).

**Риск:** ложные начисления/не начисления. Перед реализацией нужен подтверждённый источник поля «successful tackles» (или явное маппинг-решение владельца).

## 4. Реальные ответы API (обезличенные)

### 4.1 SSTATS — список игр (публичный, без ключа)

Запрос (структура): `GET https://api.sstats.net/games/list?LeagueId=140&Year=2026&From=2026-12-10&To=2026-12-16&TimeZone=3`  
Фактический результат: HTTP 200, `status=OK`, список завершённых игр присутствует.

Обезличенный пример элемента (поля сокращены):

```json
{
  "id": "<GAME_ID>",
  "date": "2026-12-12T18:30:00+03:00",
  "status": 8,
  "statusName": "Finished",
  "elapsed": 90,
  "homeResult": 2,
  "awayResult": 0,
  "homeTeam": { "id": "<TEAM_ID_HOME>", "name": "<HOME_TEAM>" },
  "awayTeam": { "id": "<TEAM_ID_AWAY>", "name": "<AWAY_TEAM>" },
  "season": { "year": 2026, "league": { "id": 140, "name": "La Liga" } }
}
```

### 4.2 SSTATS — детали игры / player stats (публичный, без ключа)

Запрос: `GET https://api.sstats.net/games/<GAME_ID>` (проверены завершённые матчи: лиговый и UNL).  
Фактический результат: HTTP 200. Корневые ключи данных: `game, statistics, lineups, lineupPlayers, playerStats, events, venue, refereeName`.

Обезличенный пример `playerStats[]` (вратарь, реальная структура, имена/ID удалены):

```json
{
  "playerId": "<PLAYER_ID>",
  "minutes": 90,
  "capitan": false,
  "substitute": false,
  "offsides": null,
  "shotsTotal": 0,
  "shotsOn": 0,
  "goalsTotal": 0,
  "goalsConceded": 2,
  "goalsAssists": 0,
  "goalsSaves": 4,
  "passesTotal": 29,
  "passesKey": 0,
  "passesAccuracy": 18,
  "tacklesTotal": 0,
  "tacklesBlocks": 0,
  "tacklesInterceptions": 0,
  "duelsTotal": null,
  "duelsWon": 0,
  "dribblesAttempts": 0,
  "dribblesSuccess": 0,
  "dribblesPast": null,
  "foulsDrawn": 0,
  "foulsCommitted": 0,
  "cardsYellow": 0,
  "cardsRed": 0,
  "penaltyWon": 0,
  "penaltyCommited": 0,
  "penaltyScored": 0,
  "penaltyMissed": 0,
  "penaltySaved": null,
  "rating": 7.5
}
```

Обезличенный пример `playerStats[]` (полевой игрок, с отборами/дуэлями):

```json
{
  "playerId": "<PLAYER_ID>",
  "minutes": 90,
  "goalsTotal": 0,
  "goalsAssists": 0,
  "goalsSaves": 0,
  "tacklesTotal": 1,
  "tacklesBlocks": 2,
  "tacklesInterceptions": 2,
  "duelsTotal": 13,
  "duelsWon": 7,
  "rating": 7.3
}
```

Обезличенный пример `lineupPlayers[]` (для сопоставления playerId с матчем/командой/позицией):

```json
{
  "teamId": "<TEAM_ID>",
  "playerId": "<PLAYER_ID>",
  "playerName": "<PLAYER_NAME>",
  "number": 12,
  "position": "M",
  "grid": null,
  "startXI": false
}
```

Наблюдение по null: у игроков, не выходивших на поле, встречаются `null` в `minutes/rating/saves/...` (а не 0). Это подтверждает правило «missing ≠ 0».

### 4.3 Football-Data.org — реальный ответ без ключа

Запрос: `GET https://api.football-data.org/v4/matches/537884` (без токена)  
Фактический ответ: HTTP 403

```json
{
  "message": "The resource you are looking for is restricted and apparently not within your permissions. Please check your subscription.",
  "errorCode": 403
}
```

### 4.4 API-Football (api-sports) — реальный ответ без ключа

Запрос: `GET https://v3.football.api-sports.io/status` (без ключа)  
Фактический ответ: HTTP 403

```json
{
  "get": "",
  "parameters": [],
  "errors": {
    "token": "Missing application key, Check our documentation on how to add your API key in headers.",
    "error": "4xHe"
  },
  "results": 0,
  "paging": { "current": 1, "total": 1 },
  "response": []
}
```

## 5. Покрытие чемпионатов (текущее фактическое)

### 5.1 Что сконфигурировано в коде

`lib/data/leagues.ts` (разрешённые лиги): PL, PD, SA, BL1, FL1, CL, UNL, EC, WC, FR (FR — только топ-сборные).

`lib/data/club-phase.ts` (SSTATS club competitions, реально подключены к sync): CL, EL, ECL, PL, PD, BL1, SA, FL1, SLTR (SSTATS league IDs: 2,3,848,39,140,78,135,61,203; year=2026). Scope: CL = all; остальные = whitelist_only.

### 5.2 Что реально проходит в sync (важно)

По `lib/repo/sync.ts`:
- UNL: явно загружается из SSTATS (`/games/list`, leagueId=5, year=2026) и проходит scope-filter.
- Club comps: загружаются из SSTATS по `CLUB_COMPETITIONS`; whitelist_only фильтруются по whitelist.
- Football-Data `/matches` тоже загружается, но в in-scope попадают только `UNL` + in-scope club comps (EC/WC/FR из Football-Data в scope не пропускаются текущим фильтром).

**Итог покрытия (текущее):** клубные лиги/еврокубки из `CLUB_COMPETITIONS` + UNL (нац.). EC/WC/FR присутствуют в конфиге лиг, но не подтверждены как фактически ingest-имые текущим sync-scope.

### 5.3 Покрытие player stats в SSTATS (по проверке)

Подтверждено реальными ответами (без ключа): `playerStats` присутствуют для завершённых матчей La Liga (league 140), UNL (league 5), UCL (league 2), Serie A (league 135) — во всех проверенных случаях есть rating/saves/tackles (и другие поля).

Для остальных лиг из `CLUB_COMPETITIONS` (EL 3, ECL 848, BL1 78, FL1 61, SLTR 203) структура endpoint та же (`/games/{id}`), но перед реализацией нужен smoke-check по каждой лиге и по национальным турнирам, которые планируется включить.

### 5.4 Важное наблюдение о маппинге лиг (риск)

При smoke-проверке `LeagueId=39` (в конфиге проекта помечен как PL/АПЛ) SSTATS вернул игры с `league.name = "Premier League"`, но пример завершённого матча был `Coventry vs Ipswich` (команды уровня EFL Championship). Это **несоответствие требует отдельной проверки** перед автоматизацией: неверный leagueId приведёт к неверному покрытию/матчам. Аналогично стоит сверить все `sstatsLeagueId` в `CLUB_COMPETITIONS` и UNL id.

## 6. Идентификаторы футболистов и сопоставление с каталогом карточек

### 6.1 Что есть в карточках

В коде/БД карточки содержат (см. `lib/repo/lineups.ts`, `lib/repo/full-team.ts`, миграции cards): `player_name`, `player_slug`, `player_id`, `external_player_id`, `club_id/club_name`, `national_team_id/national_team_name/nationality`, `role_group`, `rating` (карточный рейтинг, не матчевый), `photo_url`.

`full-team.ts` использует устойчивый ключ игрока: `player_slug` -> `pid:<player_id>` -> `external_player_id` -> `player_name` (fallback).

### 6.2 Что даёт SSTATS

- `lineupPlayers[].playerId` + `playerName` + `teamId` + `position` + `startXI`.
- `playerStats[].playerId` + статистика.

Это даёт стабильный **SSTATS playerId** внутри SSTATS. Но прямой связи `cards.external_player_id/player_id/player_slug` с `sstats playerId` в текущей схеме не видно.

### 6.3 Риск сопоставления

Надёжное сопоставление «только по имени» запрещено задачей и действительно рискованно (однофамильцы, разные написания, локализация, клубные переходы).

**Требуемый минимум для автоматизации:**
- явное поле соответствия `cards.sstats_player_id` (или общий `external_player_id` с source-префиксом) + `source`;
- fallback-сопоставление только как ручная очередь review (не автоначисление);
- логировать матч/игрока/источник/уверенность сопоставления.

## 7. API-Football (альтернатива) — оценка

| Параметр | API-Football (api-sports, v3) |
|---|---|
| Реальный ответ в этом аудите | Только 403 без ключа (endpoint `/status`) |
| Метрики из ТЗ | По документации обычно есть rating/goals/assists/saves/tackles (но «successful tackles won» надо подтверждать реальным ответом). |
| Покрытие | Широкое (лиги/кубки/сборные), но конкретные лиги/сезоны и глубина player stats зависят от плана и матча. |
| ID игроков | Есть стабильный `player.id` (по документации). |
| Бесплатный план | Ограниченный квотой (на практике часто ~100 req/day на free; актуальное значение подтвердить в кабинете/документации перед внедрением). |
| Ограничения | Ключ обязателен, квота/день, rate limit, платные уровни за объём/сезоны. |
| Плюсы | Единый API, популярная схема, много лиг. |
| Минусы для нас | Нужен ключ/квота; риск лимитов; «успешные отборы» всё равно нужно семантически подтвердить; потребует маппинга ID. |

**Вывод:** как единственный источник на бесплатном плане рискован по квоте; как fallback возможен, но только после подтверждения полей и квоты.

## 8. Сравнительная таблица провайдеров

| Критерий | Football-Data.org v4 | SSTATS | API-Football |
|---|---|---|---|
| Уже подключён | Да | Да | Нет |
| Реальный доступ без ключа в аудите | 403 (ключ нужен) | 200 на `/games/list` и `/games/{id}` | 403 (ключ нужен) |
| Player match stats | Нет (в текущем использовании) | Да (`playerStats`) | Да (по документации) |
| rating | Нет | Да | Да |
| goals | Нет | Да | Да |
| assists | Нет | Да | Да |
| saves | Нет | Да | Да |
| successful tackles (точно) | Нет | Не подтверждено (есть tacklesTotal/blocks/interceptions; нет явного won) | Требует подтверждения реальным ответом |
| player ID | Нет | Да (`playerId`) | Да (`player.id`) |
| Командный матч-ID | Да | Да | Да |
| Покрытие текущих клубных лиг проекта | Частично (fixtures) | Да для настроенных SSTATS comps | Вероятно да (нужна проверка) |
| Покрытие UNL | Конфиг есть; sync-scope сейчас ограничен | Да (league 5 используется) | Вероятно да |
| Покрытие EC/WC/FR под текущий sync | Не ingest-ятся текущим scope | Не настроены ID в sync | Вероятно да |
| Стоимость | Есть free/paid; лимиты по плану | Текущие endpoint’ы отвечают без ключа; SLA/лимиты не зафиксированы в коде | Free ограничен, далее платно |
| Риск для автоматизации | Высокий (нет player stats) | Средний: данные есть, но нужно подтвердить tackles semantics + стабильность/лимиты + ID mapping | Средний/высокий: квота/ключ/стоимость |

## 9. Оценка стоимости и лимитов (предварительно)

### 9.1 Что известно фактически

- Football-Data: ключ обязателен (403 без токена). В коде уже учитываются 429/ошибки провайдера.
- SSTATS: текущие запросы работают без ключа; в коде есть таймауты, дедлайн, ограничение detail-запросов (`maxDetails`), concurrency. Явных rate-limit headers/квоты в коде не зафиксировано.
- API-Football: ключ обязателен (403 без ключа).

### 9.2 Нагрузка для бонусов 2.0 (оценка)

Допущения (нужно подтвердить продуктово): матчей в день D (обычно 5-30), игроков со статами в матче ~40-44, слотов состава в системе S (активные слоты на эти матчи), проверка после FT.

Вариант A (SSTATS, матч-уровень кеш):
- 1 запрос `/games/{id}` на матч = D запросов/день.
- Даже 30 матчей/день = 30 запросов/день = ~900/мес. (без ретраев) — очень дёшево по объёму.
- Плюс текущий sync fixtures/list — отдельная существующая нагрузка.

Вариант B (плохой): запрашивать stats на каждого игрока отдельно — до D*44 запросов/день (не нужно, т.к. SSTATS отдаёт всех игроков матча одним ответом).

Вариант C (API-Football free): при ~100 req/day легко упереться в потолок при росте матчей/ретраях/других фичах; риск пропусков.

### 9.3 Рекомендация по стоимости

Предпочтительный бесплатный путь: **SSTATS match-detail playerStats** (один запрос на матч, кеш по `provider+externalId+status=FT`), с жёстким лимитом попыток и ручной очередь ошибок. API-Football — только fallback при подтверждённой необходимости.

## 10. Рекомендуемая архитектура автоматизации (предложение, без реализации)

### 10.1 Принцип

Автоматический расчёт только для матчей `FT`, только по подтверждённым данным провайдера, только при надёжном сопоставлении card↔player. Никаких догадок.

### 10.2 Поток

1. **Триггер**: существующий cron/пост-обработка после перехода матча в FT (или отдельный cron job, но в существующей cron-инфраструктуре) — после sync/resolve, когда матч финализирован.
2. **Выбор кандидатов**: все `lineup_slots` для FT-матчей без финального auto-решения (или с `pending`).
3. **Загрузка статистики**: получить player stats матча из провайдера **один раз на матч** (кеш в БД/таблица snapshot по match+provider+hash).
4. **Нормализация**: привести к внутренней структуре `PlayerMatchStat` (match_id, provider_player_id, team_side, minutes, rating, goals, assists, saves, tackles_success, raw, fetched_at, completeness).
5. **Сопоставление**: card -> provider_player_id через явный mapping (новый справочник/поля). Если mapping отсутствует/неоднозначен — не начислять, отправить в ручную очередь.
6. **Правило бонуса (2.0)**: бонус = `rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tackles_success>=2`.
   - `missing/null` => неизвестно (не 0).
   - если метрика неизвестна, но другая метрика достоверно удовлетворяет условию ИЛИ — можно начислить.
   - если ни одна метрика не подтверждена как выполненная, а часть неизвестна — статус `pending/incomplete`, retry позже; не отказ автоматически.
7. **Запись результата**: upsert в `lineup_card_results` (method=`auto`), `score_events` при awarded, report item/source=`auto` (расширение текущей модели отчётов).
8. **Идемпотентность**: уникальный ключ на slot/match+provider snapshot; повторный запуск не создаёт дубль score_event (уже есть конфликт-ключ).
9. **Ретраи**: экспоненциальный backoff/limited retries для provider errors; отдельный статус `stats_unavailable`/`mapping_missing`/`ambiguous`.
10. **Ручные исключения**: admin override (award/deny/ignore) с reason + audit_log; auto не перетирает ручное решение без явного режима.

### 10.3 Защита от ошибок

- Не начислять при не-FT.
- Не начислять при неоднозначном маппинге игрока.
- Не трактовать `null` как 0.
- Не использовать `duelsWon` как успешные отборы.
- Логировать сырой источник + нормализованные значения + версию правила.
- Feature flag / dry-run режим перед включением.
- Репорт «неполные/непоставленные» для админа.

### 10.4 Что нужно уточнить до реализации (блокеры)

1. Семантика «успешные отборы» в выбранном провайдере (какое поле = успешные отборы, не попытки и не duels).
2. Стратегия маппинга `card` -> `provider player ID` (заполнение `external_player_id`/новая таблица соответствий).
3. Политика при неполной статистике: ждать retry до дедлайна или ручное решение.
4. Включать ли национальные турниры EC/WC/FR в sync-scope (сейчас фактически не ingest-ятся).
5. Источник истины для рейтинга матча (SSTATS rating) и допустимость этого рейтинга как игрового критерия.

## 11. Рекомендация (кратко)

- **Лучший кандидат для MVP-автоматизации:** SSTATS `/games/{id}` + `playerStats/lineupPlayers` (уже подключён, даёт rating/goals/assists/saves/playerId/position/minutes/team; реальный ответ подтверждён).
- **Не использовать Football-Data v4** как источник player stats.
- **API-Football** оставить запасным вариантом после подтверждения ключом/квотой и семантики tackles.
- **Перед кодом обязателен продуктово-технический выбор:** поле «успешные отборы» и схема надёжного ID-маппинга.

## 12. Проверки, выполненные в рамках аудита

- Кодовый аудит: прочитаны `lib/repo/lineups.ts`, `lib/repo/admin-tools.ts`, `lib/repo/card-bonus-reports.ts`, `lib/game/cards.ts`, `lib/game/card-bonus-batch.ts`, `lib/actions/admin.ts`, `lib/actions/card-bonus-reports.ts`, `lib/data/sstats.ts`, `lib/data/footballData.ts`, `lib/data/normalize.ts`, `lib/data/leagues.ts`, `lib/data/club-phase.ts`, `lib/repo/sync.ts`, `lib/env.ts`, миграции `0011`, `0017`.
- Реальные API-проверки (без ключей/без секретов в выводе):
  - SSTATS `GET /games/list` (La Liga, 2026-12-10..16) — HTTP 200, завершённые матчи получены.
  - SSTATS `GET /games/{id}` (La Liga finished match) — HTTP 200, `playerStats/lineupPlayers/lineups` присутствуют; метрики rating/goals/assists/saves/tackles/duels/minutes/position подтверждены.
  - SSTATS `GET /games/{id}` (UNL finished match) — HTTP 200, `playerStats` присутствуют.
  - Football-Data `GET /v4/matches/{id}` без токена — HTTP 403 (ограничение доступа).
  - API-Football `GET /status` без ключа — HTTP 403 (missing key).
- Не выполнялось: изменение кода, миграции, тесты/сборка приложения (не требовалось для audit-only), production/DB/cron операции.
