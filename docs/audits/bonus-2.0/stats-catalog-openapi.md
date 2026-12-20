# B2 — Расширенный аудит индивидуальных статистических показателей SSTATS

Дата: 2026-12-20
Источник: OpenAPI `https://api.sstats.net/openapi/v1.json` + реальные ответы API (см. секцию покрытия).
Статус: аудит без внедрения новых критериев/без изменения экономики.

## 1) Endpoints со статистикой игрока

| Endpoint | ID пространство | Что даёт | Примечание |
|---|---|---|---|
| `GET /Games/{id}.playerStats[]` (ApiSaPlayerStats) | numeric SSTATS gameId/playerId | базовая матч-статистика (удары, пасы, дуэли, отборы total/blocks/interceptions, saves, goals, cards) | **Нет `tacklesWon`**, нет rating, нет xG/xA, нет clean sheet, нет penalties saved |
| `GET /Ls/GameLineups?id={flashId}` (ApiLsLineupPlayer.statistics = ApiLsPlayerStatistics) | Flashscore 8-char gameId/playerId | богатая PMS-статистика (68 полей): rating, xG/xA/xGOT, tacklesWon, dribbles, passes, GK, ошибки, бонусы, MOM | Основной источник для бонуса 2.0 (tacklesWon подтверждён) |
| `GET /Players/{id}` / `/Players/list` | numeric SA | профиль (DOB, имя, currentTeam, transfers) | Для маппинга, не для матчевой статистики |
| `GET /Ls/PlayerInfo?id=` / `/Ls/Players` | LS 8-char | профиль (DOB, role, currentTeamId, career/transfers) | Для маппинга |

## 2) Полный каталог полей LS (GameLineups player statistics)

| Поле | Семантика (OpenAPI) | Тип/NULL |
|---|---|---|
| `lineupPlayerId` | Участие человека в составе, LineupPlayers.Id (PK/FK, отношение максимум 1:1); не Players.UniqueId. Отсутствие строки PMS не доказывает нулевую статистику. | ["integer","string"] / nullable=false |
| `rating` | Матчевый рейтинг из PMS ratings[].value, если передан, хранится float. NULL — нет оценки; не заменять нулём. | ["null","number","string"] / nullable=true |
| `isBestRating` | Исходный ratings.isBestRating: отметка лучшего рейтинга матча; NULL — не сообщено. | ["null","boolean"] / nullable=true |
| `isBestInTeam` | Исходный ratings.isBest: отметка лучшего рейтинга в команде; NULL — не сообщено. | ["null","boolean"] / nullable=true |
| `minutesPlayed` | Сыграно минут (MATCH_MINUTES_PLAYED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `goals` | Голы (GOALS) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `goalsOwn` | Автоголы (GOALS_OWN) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `goalsPenalty` | Голы с пенальти (GOALS_PENALTY) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `assists` | Голевые передачи (ASSISTS_GOAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `yellowCards` | Жёлтые карточки (CARDS_YELLOW) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `redCards` | Красные карточки (CARDS_RED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `foulsCommitted` | Совершено фолов (FOULS_COMMITTED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `foulsSuffered` | Фолов в отношении игрока (FOULS_SUFFERED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `offsides` | Офсайды (OFFSIDES) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `touches` | Касания мяча (TOUCHES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `touchesInOppositionBox` | Касания мяча в штрафной соперника (TOUCHES_BOX_OPPOSITE) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `turnovers` | Потери мяча (TURNOVERS) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `penaltiesWon` | Заработано пенальти (PENALTIES_WON) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `penaltiesCommitted` | Назначено пенальти за фол игрока (PENALTIES_COMMITTED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `penaltiesNotConverted` | Нереализованные пенальти (PENALTIES_NOT_CONVERTED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `totalShots` | Всего ударов (SHOTS_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `shotsOnTarget` | Удары в створ (SHOTS_ON_TARGET) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `shotsOffTarget` | Удары мимо ворот (SHOTS_OFF_TARGET) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `shotsBlocked` | Заблокированные удары игрока (SHOTS_BLOCKED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `shotsInsideBox` | Удары из штрафной (SHOTS_BOX_IN) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `shotsOutsideBox` | Удары из-за штрафной (SHOTS_BOX_OUT) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `shotsHead` | Удары головой (SHOTS_HEAD) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `hitWoodwork` | Попадания в штангу или перекладину (HIT_WOODWORK) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `bigChancesCreated` | Созданные голевые моменты (BIG_CHANCES_CREATED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `bigChancesMissed` | Нереализованные голевые моменты (BIG_CHANCES_MISSED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `expectedGoals` | xG, PMS EXPECTED_GOALS. Берётся rawValue, fallback value; SQL float — приближённое число, не точная исходная десятичная строка. NULL не равен 0. | ["null","number","string"] / nullable=true |
| `expectedGoalsOnTarget` | xGOT, PMS EXPECTED_GOALS_ON_TARGET. rawValue/fallback value сохраняется как float, без гарантии точного десятичного представления. | ["null","number","string"] / nullable=true |
| `expectedAssists` | xA, PMS EXPECTED_ASSISTS; rawValue/fallback value преобразуется в float. NULL — неизвестно. | ["null","number","string"] / nullable=true |
| `passesTotal` | Всего передач (PASSES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `passesAccurate` | Точные передачи (PASSES_ACCURATE) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `keyPasses` | Ключевые передачи (KEY_PASSES) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `longBallsTotal` | Всего длинных передач (LONG_BALLS_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `longBallsAccurate` | Точные длинные передачи (LONG_BALLS_ACCURATE) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `crossesTotal` | Всего навесов (CROSSES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `crossesAccurate` | Точные навесы (CROSSES_ACCURATE) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `passesFinalThirdTotal` | Всего передач в финальной трети (PASSES_FINAL_THIRD_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `passesFinalThirdAccurate` | Точные передачи в финальной трети (PASSES_FINAL_THIRD_ACCURATE) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `progressivePassesAccurate` | Точные прогрессивные передачи (PROGRESSIVE_PASSES_ACCURATE) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `progressiveCarries` | Прогрессивные проносы мяча (PROGRESSIVE_CARRIES) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `dribblesTotal` | Попытки дриблинга (DRIBBLES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `dribblesWon` | Успешные попытки дриблинга (DRIBBLES_WON) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `dribbledPast` | Сколько раз игрока обыграли (CHALLENGE_LOST) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `duelsTotal` | Всего единоборств (DUELS_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `duelsWon` | Выигранные единоборства (DUELS_WON) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `duelsGroundTotal` | Всего единоборств в поле (DUELS_GROUND_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `duelsGroundWon` | Выигранные единоборства в поле (DUELS_GROUND_WON) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `duelsAerialTotal` | Всего единоборств в воздухе (DUELS_AERIAL_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `duelsAerialWon` | Выигранные единоборства в воздухе (DUELS_AERIAL_WON) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `tacklesTotal` | Всего отборов (TACKLES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `tacklesWon` | Успешные отборы (TACKLES_WON) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `interceptions` | Перехваты (INTERCEPTIONS) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `clearances` | Выносы мяча (CLEARANCES) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `ballRecoveries` | Подборы/возвраты владения, PMS BALL_RECOVERIES. typeId может отсутствовать в stats.types; отсутствие определения не повод отбрасывать значение. | ["null","integer","string"] / nullable=true |
| `errorsLeadToShot` | Ошибки, приведшие к удару по своим воротам (ERRORS_LEAD_TO_SHOT) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `errorsLeadToGoal` | Ошибки, приведшие к голу (ERRORS_LEAD_TO_GOAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `saves` | Сэйвы вратаря (SAVES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `goalsConceded` | Пропущенные голы (GOALS_CONCEDED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `expectedGoalsOnTargetFaced` | xGOT ударов, с которыми столкнулся вратарь (EXPECTED_GOALS_ON_TARGET_FACED), float из rawValue/fallback value. Не число сэйвов. | ["null","number","string"] / nullable=true |
| `goalsPrevented` | PMS GOALS_PREVENTED, исходный показатель предотвращённых голов вратаря. Float может быть отрицательным; не целочисленное число голевых событий. | ["null","number","string"] / nullable=true |
| `penaltiesSaved` | Отражённые пенальти (PENALTIES_SAVED) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `punches` | Выбивания мяча кулаками (PUNCHES_TOTAL) Источник PMS; NULL — значение отсутствует либо не прошло преобразование, не ноль. | ["null","integer","string"] / nullable=true |
| `bonuses` | Уникальные коды PMS bonuses.types, объединённые через запятую (например CLEAN_SHEET). Не числовая метрика и не самостоятельный рейтинг. | ["null","string"] / nullable=true |
| `extraData` | Дополнительные исходные значения по typeId; не полный ответ PMS. | ["null","object"] / nullable=true |

## 3) Полный каталог полей SA (Games/{id}.playerStats)

| Поле | Семантика (OpenAPI) | Тип/NULL |
|---|---|---|
| `playerId` |  | ["integer","string"] / nullable=false |
| `minutes` |  | ["null","integer","string"] / nullable=true |
| `capitan` |  | ["null","boolean"] / nullable=true |
| `substitute` |  | ["null","boolean"] / nullable=true |
| `offsides` |  | ["null","integer","string"] / nullable=true |
| `shotsTotal` |  | ["null","integer","string"] / nullable=true |
| `shotsOn` |  | ["null","integer","string"] / nullable=true |
| `goalsTotal` |  | ["null","integer","string"] / nullable=true |
| `goalsConceded` |  | ["null","integer","string"] / nullable=true |
| `goalsAssists` |  | ["null","integer","string"] / nullable=true |
| `goalsSaves` |  | ["null","integer","string"] / nullable=true |
| `passesTotal` |  | ["null","integer","string"] / nullable=true |
| `passesKey` |  | ["null","integer","string"] / nullable=true |
| `passesAccuracy` |  | ["null","integer","string"] / nullable=true |
| `tacklesTotal` |  | ["null","integer","string"] / nullable=true |
| `tacklesBlocks` |  | ["null","integer","string"] / nullable=true |
| `tacklesInterceptions` |  | ["null","integer","string"] / nullable=true |
| `duelsTotal` |  | ["null","integer","string"] / nullable=true |
| `duelsWon` |  | ["null","integer","string"] / nullable=true |
| `dribblesAttempts` |  | ["null","integer","string"] / nullable=true |
| `dribblesSuccess` |  | ["null","integer","string"] / nullable=true |
| `dribblesPast` |  | ["null","integer","string"] / nullable=true |
| `foulsDrawn` |  | ["null","integer","string"] / nullable=true |
| `foulsCommitted` |  | ["null","integer","string"] / nullable=true |
| `cardsYellow` |  | ["null","integer","string"] / nullable=true |
| `cardsRed` |  | ["null","integer","string"] / nullable=true |
| `penaltyWon` |  | ["null","integer","string"] / nullable=true |
| `penaltyCommited` |  | ["null","integer","string"] / nullable=true |
| `penaltyScored` |  | ["null","integer","string"] / nullable=true |
| `penaltyMissed` |  | ["null","integer","string"] / nullable=true |
| `penaltySaved` |  | ["null","integer","string"] / nullable=true |
| `rating` |  | ["null","number","string"] / nullable=true |

## 4) Маппинг запрошенных метрик

| Метрика (запрос) | Поле/источник | Endpoint | Примечание |
|---|---|---|---|
| Сухие матчи | LS: `bonuses` (коды, напр. CLEAN_SHEET) — не числовое поле; нужен парсинг строки бонусов. SA: нет. | /Ls/GameLineups | Требует подтверждения реальным примером (см. coverage). |
| Отбитые пенальти | LS: `penaltiesSaved` (SAVES_PENALTY). SA: нет. | /Ls/GameLineups | Прямое поле есть в схеме. |
| Ключевые передачи | LS: `keyPasses` (KEY_PASSES). SA: `passesKey`. | /Ls/GameLineups, /Games/{id} | Есть в обоих источниках; имена разные. |
| Созданные голевые моменты | LS: `bigChancesCreated` (BIG_CHANCES_CREATED). SA: нет. | /Ls/GameLineups | Прямое поле. |
| Перехваты | LS: `interceptions` (INTERCEPTIONS). SA: `tacklesInterceptions`. | /Ls/GameLineups, /Games/{id} | Есть в обоих; в SA имя другое. |
| Выносы | LS: `clearances` (CLEARANCES). SA: нет прямого поля. | /Ls/GameLineups | Только LS. |
| Заблокированные удары | LS: `shotsBlocked` (SHOTS_BLOCKED — удары игрока заблокированы). SA: `tacklesBlocks` (блоки/отборы-блоки, другая семантика). | /Ls/GameLineups | Не путать с tacklesBlocks. |
| Удары в створ | LS: `shotsOnTarget`. SA: `shotsOn`. | /Ls/GameLineups, /Games/{id} | Есть в обоих. |
| Успешные обводки | LS: `dribblesWon` (DRIBBLES_WON). SA: нет. | /Ls/GameLineups | Есть total+won в LS. |
| Выигранные единоборства | LS: `duelsWon` / `duelsTotal` (+ground/aerial). SA: `duelsWon` / `duelsTotal`. | /Ls/GameLineups, /Games/{id} | Есть в обоих. |
| Количество и точность передач | LS: `passesTotal`, `passesAccurate` (+long/crosses/finalThird/progressive). SA: `passesTotal`, `passesAccuracy` (процент/точность по схеме — проверить). | /Ls/GameLineups, /Games/{id} | Есть в обоих; формат accuracy отличается по названию. |
| xG | LS: `expectedGoals` (float). SA: нет. | /Ls/GameLineups | Есть. |
| xA | LS: `expectedAssists` (float). SA: нет. | /Ls/GameLineups | Есть. |
| xGOT | LS: `expectedGoalsOnTarget` (float), также `expectedGoalsOnTargetFaced` для GK. SA: нет. | /Ls/GameLineups | Есть. |
| Лучший игрок матча | LS: `isBestRating` (лучший рейтинг матча), `isBestInTeam` (лучший в команде). SA: нет. | /Ls/GameLineups | Булевы флаги. |
| Негативная статистика | LS: `goalsOwn`, `foulsCommitted`, `offsides`, `turnovers`, `dribbledPast`, `errorsLeadToShot`, `errorsLeadToGoal`, `penaltiesCommitted`, `penaltiesNotConverted`, `bigChancesMissed`, `yellowCards`, `redCards`, `goalsConceded`. SA: частично (`offsides`, `goalsConceded`, cards через team stats не в playerStats). | /Ls/GameLineups | Богатый набор в LS. |

## 5) Покрытие/частота/примеры (реальные ответы)

См. генерируемый артефакт `data/bonus2/out/stats_audit_ls.json` (скрипт `scripts/bonus2/audit_stats_coverage.mjs`).
Запуск выполняется после завершения маппинга, чтобы не нарушать rate limit.

## 6) Предварительные наблюдения (по схеме)

- LS даёт значительно более полный набор, чем SA playerStats.
- Для текущего бонуса 2.0 критичны: `rating`, `goals`, `assists`, `saves` (LS: `saves`), `tacklesWon`.
- `tacklesWon` присутствует только в LS схеме/ответах; в SA нет — подтверждает вариант A.
- `cleanSheet` как отдельного числового поля в LS нет; признак может быть в `bonuses` (код CLEAN_SHEET) — требует подтверждения на реальных данных.
- Многие поля nullable; NULL не равен 0 (явно указано в описаниях OpenAPI).
- `passesAccuracy` (SA) vs `passesAccurate`/`passesTotal` (LS) — разные форматы, нужна нормализация при сравнении.
