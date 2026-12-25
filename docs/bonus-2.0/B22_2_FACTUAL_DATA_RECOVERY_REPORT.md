# B22.2 — FACTUAL DATA RECOVERY (диагностика)

Дата среза prod (read-only): 2026-12-25T17:14:39Z (доп. проверка покрытия позже тем же днём). Cron не останавливался. Счётчики API не сбрасывались, квота не увеличивалась.

## 1) Render SHA / выполняется ли B22.1

- **Факт (git):** `origin/frontend-finish` = `d053aa99007d72c728383b6c01ea665f05d83226` (B22.1). Локальная ветка `integration/bonus-2.0-b9` = потомок (`278ef29` содержит B22.1 + HOTFIX 048.2, но не запушена в frontend-finish).
- **Факт (GH Actions):** job `bonus2` в `.github/workflows/sync-cron.yml` триггерится по cron/dispatch только для `github.ref == refs/heads/frontend-finish` и вызывает `POST $RENDER_ORIGIN/api/cron/bonus2` (код выполняется на Render).
- **Факт (prod DB):** B22 link-recovery/backoff код выполняется на Render — `bonus2_link_recovery_attempts` обновляется (последние попытки 2026-12-25T17:05:57Z, 143 строки).
- **НЕ подтверждено:** фактический deployed SHA на Render (нет доступа к Render API/панели).
- **Признак несоответствия B22.1:** после фикса B22.1 sstats-строки с неполным raw, но однозначной локальной идентичностью (например `b90a7d18` Реал Мадрид-Осасуна, external_id=1570490, raw без status/id/flashId) должны были пойти по пути `/Games/{id}`; фактически в prod они остались `no_unambiguous_candidate` с попытками 15:06-15:26Z. Это указывает, что на Render вероятно работает код до B22.1 (или без этого пути). Требуется подтверждение/деплой Render от `frontend-finish` (d053aa9) или более нового потомка.

## 2) Реальные причины отсутствия новых связей

Срез: `active_links=173`, `links_verified_24h=0`, `last_verified=2026-12-23T21:23:24Z`, `publications=0`.

Разложение 143 in-scope FT active-season матчей без link (сырые строки):
- **42 alias-linked (38 football-data + 4 sstats)** — это дубли того же реального матча, где другой локальный row уже имеет активную связь и (для проверенных контрольных) валидные снимки. Они не являются реальным пробелом покрытия; попытки линковать их давали `team_mismatch`/`sstats_game_already_linked`.
- **101 реально непокрытый уникальный матч** (по дедупу league+score+kickoff<=120s). Причины попыток: `no_unambiguous_candidate` + `headers_network_error` + `invalid_identity`; `team_mismatch/conflict` среди реально непокрытых = 0.

Почему реальные 101 не закрылись:
- Часть — sstats-строки с неполным raw (есть external_id, но raw без statusName/id/flashId) => старый путь не мог линковать; B22.1 путь `/Games/{id}` на Render не подтверждён.
- Часть — football-data/кубковые/еврокубковые матчи без однозначного локального sstats-кандидата; SStats поиск даёт не подтверждённый результат или не находится в разрешённом окне/маппинге.
- Часть — сетевые ошибки SStats (`headers_network_error`, 43 строки попыток) с backoff.
- 3 — `invalid_identity` (в т.ч. non-club/неподтверждённая идентичность по текущим правилам).

## 3) Блокировки старым backoff (и устранение)

До разблокировки: no_unambiguous_candidate=58 (next 21:06:04Z), headers_network_error=43 (next 17:31:15Z), team_mismatch=24 (next 2026-12-26 ~15:06-15:41Z, 24h), sstats_game_already_linked=15 (`infinity`), invalid_identity=3 (24h). TOTW attempts=0.

Устранено (prod DB, без сброса счётчиков, 2026-12-25):
- 42 alias-covered попытки были помечены skipped, но при safety-аудите 4 оказались ложными alias (совпали лига/счёт/время, но команды разные) и 1 — name-variant без строгого совпадения имён; эти 5 возвращены в retryable (`alias_check_reverted_needs_team_identity`). 37 подтверждены безопасно (обе команды совпали по lower(trim) home+away).
- 101 реальная непокрытая попытка разблокирована (`next_attempt_at=now()`), причины/статусы сохранены для аудита. Это не сброс счётчиков SStats.

Кодовая защита (в этом коммите): `recoverMissingSstatsLinks` исключает alias-covered rows из выборки и проставляет им skipped/infinity при запуске.

## 4) Контрольная группа (5 матчей) — трассировка

| Матч | Row | Суть | Link | player_match_stat_snapshots (valid latest по flashId) | Итог |
|---|---|---|---|---:|---|
| Ювентус — Монца (SA, 2026-12-14 19:45Z, 1-2) | football-data `4cfdf539...` | alias-linked к sstats `746b3340...` game=1550231 flash=AXyUYLNb | есть (на sstats row) | 32 | Реальный матч уже покрыт (связь+снимки есть). «Пропуск» был дубль-строкой + backoff. |
| Манчестер Сити — Челси (PL, 2026-12-12 17:30Z, 3-3) | football-data `bd945b25...` | alias-linked к sstats `74950e0e...` game=1557515 flash=riPrru25 | есть | 28 | Реальный матч уже покрыт. |
| Наполи — Милан (SA, 2026-12-13 19:45Z, 1-1) | football-data `562f2289...` + sstats `b767d6dd...` ext=1550234 raw incomplete | реальный непокрытый; sstats row без полного raw | нет | 0 | Нужен линк sstats row (или cross-provider) и загрузка снимков. B22.1 путь `/Games/{id}` применим после деплоя; backoff разблокирован. |
| Реал Мадрид — Осасуна (PD, 2026-12-13 20:00Z, 5-0) | sstats `b90a7d18...` ext=1570490 raw incomplete | реальный непокрытый | нет | 0 | Тот же случай: неполный raw, однозначная локальная идентичность. Требует B22.1 на Render + следующий cron/API проход. |
| Манчестер Сити — Лидс Юнайтед (PL, 2026-12-02 19:30Z, 2-0) | sstats `8d9544d5...` ext=1557495 raw_id=1557494 | дубль sstats row; связанный row `22df8641...` game=1557494 flash=zsEXR7fA | есть (на другом row) | 31 | Реальный матч покрыт; дубль-строка дала conflict/infinity backoff. Теперь skipped/alias_covered. |

## 5) Снимки (именно `player_match_stat_snapshots`)

- `player_match_stat_snapshots`: total=5337, valid_latest=5337, matches_with_valid=171, players_with_valid=2634, last_fetched=2026-12-24T18:27:08Z.
- Связанных матчей без валидного снимка: **2** (оба TRC, 2026-12-22/23: Fenerbahce-24 Erzincanspor hIQpaiOE, Galatasaray-Muş Sport Klübü WjfWDgYq).
- Новых снимков/роста после среза не зафиксировано (код B22.1 не подтверждён на Render; массовый запуск не выполнялся).

## 6) Единая методика покрытия недель (канон B22.2)

Методика (канон, строго Пн–Вс по МСК): неделя = `date_trunc('week', (m.kickoff_utc AT TIME ZONE 'Europe/Moscow'))::date` (Postgres week = Monday, МСК). **Уникальные матчи утверждённого охвата**: in-scope FT active season, дедуп дублей same league + same score + kickoff <= 120s (только для подсчёта покрытия; автоматический skip/link alias требует дополнительно подтверждения идентичности обеих команд). **Валидный актуальный снимок** = есть активная link и `player_match_stat_snapshots.is_latest=true AND validation_status='valid'` по `game.flashId`.

| Неделя (Пн) | Уникальных | Связано | С валидным снимком | Нет снимка | Сырых строк | Alias-дублей |
|---|---:|---:|---:|---:|---:|---:|
| 2026-11-10 | 38 | 36 | 36 | 2 | 44 | 6 |
| 2026-11-17 | 15 | 5 | 5 | 10 | 18 | 3 |
| 2026-11-24 | 51 | 10 | 10 | 41 | 54 | 3 |
| 2026-12-01 | 34 | 10 | 10 | 24 | 36 | 2 |
| 2026-12-08 | 51 | 3 | 3 | 48 | 53 | 2 |
| 2026-12-15 | 40 | 29 | 29 | 11 | 40 | 0 |
| 2026-12-22 | 2 | 2 | 0 | 2 | 2 | 0 |
| **Итого** | **231** | **95** | **93** | **138** | **247** | **16** |

Сравнение с B21/B22: предыдущие отчёты считали сырые in-scope строки без дедупа alias-дублей и с другой группировкой недели/критерием (linked vs snapshot). Поэтому B22 давал «143 без link» по сырым строкам; канонический unique-pool = 231 (сырых 247), из них реально не покрыто снимком 138. Число 101 = реальные непокрытые уникальные матчи без link (после дедупа alias-linked строк); число 138 = unique missing snapshot (93 covered + 2 linked-without-snapshot + 101 без link = 138).

## 7) Расход API (факты + диагностика)

- `sstats_budget.daily_starts_24h=1840` (рост с 1009), `b16_reserved=408`, `cooldown=0`, лимиты 10000/day, 150 RPM. Счётчики не сбрасывались.
- Ретроспективный per-endpoint split за уже потраченные 1840 **невозможен** (в prod не было per-endpoint лога; только timestamps/attempt reasons).
- Косвенная причина: повторные cron-запуски link recovery (до 30 внешних запросов/запуск) по alias-дублям и неразрешённым кандидатам; network errors (43) также потребляли попытки. Alias-дубли устранены кодом+DB-разметкой.
- Добавлена минимальная диагностика без секретов: `SstatsClient.stats.diag` (endpoint class / result / lane) возвращается в `runBonusQueue` как `sstatsDiag` (только классы путей, без ключей/URL-параметров).

## 8) Что устранено / что осталось

Устранено сейчас:
- 37 безопасно подтверждённых alias-covered помечены skipped/infinity; 4 ложных alias + 1 нестрогий name-variant возвращены в retryable.
- Реальные 101 попытки разблокированы по расписанию (next_attempt_at=now), без сброса счётчиков.
- Код: alias-covered пропуск ТОЛЬКО при строгом совпадении обеих команд (lower(trim) home+away) + league+score+kickoff; минимальная sstats diag.

Осталось (внешнее/следующий шаг):
- **Подтвердить/выполнить деплой Render с B22.1+ (frontend-finish=d053aa9 или новее)**. Без этого фикс RU/EN+`/Games/{id}` для incomplete-raw sstats rows не применяется в production.
- После деплоя дождаться cron (или ручного owner-запуска) и снять post-run факт: новые links, новые `player_match_stat_snapshots`, изменение покрытия по канонической таблице.
- 2 TRC linked-without-snapshot (hIQpaiOE, WjfWDgYq) — проверить на следующем проходе TOTW/snapshot collect.

## Проверки
- `npx tsc --noEmit -p tsconfig.json` — PASS.
- `npm run build` — PASS.
- Глобальный регресс не запускался.
