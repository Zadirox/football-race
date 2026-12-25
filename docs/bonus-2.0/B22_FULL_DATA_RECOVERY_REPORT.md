# B22 FULL DATA RECOVERY — итоговый отчёт (2026-12-25)

## Основание / согласование
- ТЗ владельца: «B22 — FINAL COMPLETION & RELEASE».
- Согласование владельца: **1B, 2A, 3A**. Активный поиск через SStats разрешён. Увеличение внутренних лимитов разрешено. Первая пакетная обработка — сразу после безопасного внедрения. Технические решения в рамках утверждённых требований.

## Что закрыто

### 1. Все завершённые матчи игрового охвата активного сезона (включая Football-Data/другие источники)
- `lib/bonus2/apply/automation.ts`:
  - `linkDirect` теперь связывает не только SStats-строки с валидным raw, но и Football-Data/другие локальные FT in-scope матчи активного сезона, когда существует **однозначный** локальный SStats-кандидат по турниру (league_code), сезону (active season window), обеим командам (строгое нормализованное равенство), времени начала (<=120 сек) и итоговому счёту. Без fuzzy/includes.
  - Новая `recoverMissingSstatsLinks(...)` обрабатывает все незалинкованные завершённые in-scope матчи активного сезона **любого provider** (football-data/sstats/другой). Порядок: локальный однозначный SStats-кандидат (без API) → активный поиск SStats `/games/list` по LeagueId+Year+дате, затем подтверждение кандидата по турниру/сезону/обеим командам/времени начала/итоговому счёту; при одном кандидате берётся detail `/Games/{id}`. Связь сохраняется только при однозначном подтверждении.
  - Для football-data матчей link сохраняется как `provider='football-data'`, `external_id` локального матча, `game` = подтверждённый SStats payload, evidence `sstats:*:cross_provider`. Это совместимо со схемой и `eligible()`.
  - Конфликты по уже связанному SStats game id/flashId не создают дубль (пропуск с причиной).

### 2. Активный поиск отсутствующих связей SStats
- Реализован активный поиск через SStats API (bounded): `/games/list` + подтверждение + `/Games/{id}`.
- Критерии подтверждения (все одновременно): турнир (league id), сезон/год, обе команды (строгое нормализованное равенство, без fuzzy), стартовое время (<=120 сек), итоговый счёт, статус Finished, валидная идентичность игры.
- 0 или >1 кандидат = связь не сохраняется, фиксируется причина.

### 3. Нет голодания текущих недель TOTW при историческом восстановлении
- `lib/bonus2/team-of-week/collect.ts` переработан: по умолчанию сначала проходит `regular` (последние 21 дня, lane=`sync`, порядок новые→старые), затем при включённом `BONUS2_TOTW_RESTORE_CAMPAIGN=true` проходит `restore` (исторический backlog, lane=`totw`, порядок старые→новые) на остатке бюджета/лимита.
- Новые матчи обрабатываются независимо и не ждут завершения исторической очереди.

### 4. Проблемные матчи не блокируют очередь и не запрашиваются бесконечно
- `collectMissingTeamOfWeekSnapshots`: добавлен backoff через `bonus2_totw_collect_attempts` (если таблица есть). `payload_not_ready`/`invalid_lineups_shape`/`no_players_stored`/ошибки переводят матч в отложенное состояние с `next_attempt_at`; очередь продолжается.
- `recoverMissingSstatsLinks`: backoff через `bonus2_link_recovery_attempts` (ambiguous/not_found/invalid/conflict/budget). Нет бесконечного ретрая проблемных матчей.
- При отсутствии таблиц попыток (до применения миграции) код работает в rollout-safe режиме: bounded batch + continue, без блокировки очереди.

### 5. Фактические ограничения тарифа SStats
- Подтверждено владельцем для B22: 10000 запросов/сутки, 150 запросов/мин.
- В коде ранее было жёсткое ограничение 100/30 RPM; теперь RPM берётся из DB и ограничивается сверху 150 (`lib/bonus2/sstatsCoordinator.ts`).
- Фактический provider-side тариф агентом не верифицирован (нет доступа к SStats/секретам из этой среды). Источник истины для runtime — `public.sstats_budget` (daily_limit/rpm) + provider Retry-After. Изменение лимитов выполняется SQL/настройкой без правки кода.

### 6. Миграция B22 / безопасное переключение
- Файл: `supabase/migrations/20261230_b22_full_data_recovery_budget.sql` (идемпотентная).
- Делает: снимает зависимость `totw_reserved<=totw_limit` при `totw_limit=0`; выставляет `daily_limit=10000,rpm=150,totw_limit=0,observe_reserved=0`; создаёт таблицы backoff-попыток. **Не** обнуляет `daily_starts/b16_reserved/totw_reserved/cooldown`.
- Статическая проверка: SQL идемпотентен (`drop constraint if exists`, `create table if not exists`, `create index if not exists`, стабильный `update ... where singleton`), не трогает фактические счётчики расхода.
- **Фактическая проверка выполнена (2026-12-25, локальный PG18.6, порт 55459, user postgres, отдельная тестовая БД `b22_migration_test` с pre-B22 схемой/счётчиками; БД удалена после проверки):** 1-е применение PASS; 2-е применение PASS (идемпотентно, COMMIT). Счётчики сохранены (`daily_starts_len=4, starts_len=3, b16_reserved=408, totw_reserved=0, cooldown=0`). Лимиты: `rpm=150,daily_limit=10000,observe_reserved=0,totw_limit=0`. Обе backoff-таблицы созданы. `totw_reserved=7, totw_limit=0` PASS (нет блока); `totw_limit=5` при `totw_reserved=7` FAIL `sstats_budget_totw_reserved_check`; `totw_limit=600` PASS. Production не изменялся.

Проверка на изолированной PostgreSQL (выполнить владельцем/CI):
```bash
# Требуется DATABASE_URL на изолированную тестовую БД
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261230_b22_full_data_recovery_budget.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261230_b22_full_data_recovery_budget.sql  # повторное применение
psql "$DATABASE_URL" -c "select singleton,rpm,daily_limit,observe_reserved,b16_reserved,totw_reserved,totw_limit,cooldown,cardinality(daily_starts) as daily_starts_len from public.sstats_budget where singleton;"
psql "$DATABASE_URL" -c "select to_regclass('public.bonus2_totw_collect_attempts') as totw_attempts, to_regclass('public.bonus2_link_recovery_attempts') as link_attempts;"
```
Ожидаемое: повторное применение без ошибки; `daily_starts_len/b16_reserved/totw_reserved/cooldown` сохраняются; `rpm=150,daily_limit=10000,totw_limit=0,observe_reserved=0`; таблицы попыток существуют.

Безопасный порядок переключения старого/нового production-кода:
1. **Сначала** применить SQL миграцию B22 на production БД (идемпотентно, без сброса счётчиков). Это безопасно и для старого кода.
2. Установить/проверить env: `SSTATS_ENABLED=true`, `BONUS2_TOTW_COLLECT_ENABLED=true`, `BONUS2_TOTW_RESTORE_CAMPAIGN=true` (на период догрузки), опционально лимиты батча (`BONUS2_TOTW_COLLECT_MAX_MATCHES`, `BONUS2_TOTW_COLLECT_MAX_REQUESTS`).
3. Задеплоить новый код B22.
4. Сразу запустить первый пакет вручную (см. ниже). Старый cron-код до деплоя не сломается из-за миграции; новый код устойчив к отсутствию таблиц попыток, но таблицы должны быть уже применены шагом 1.

### 7. Проверки
- `npx tsc --noEmit -p tsconfig.json` — PASS.
- `npm run build` — PASS.
- `npx vitest run tests/unit/bonus2-team-of-week.test.ts tests/unit/bonus2-team-of-week-snapshot.test.ts tests/unit/sstats.test.ts` — PASS (3 файла, 14 тестов).
- Глобальный регресс не запускался (по ТЗ).

## Покрытие до/после (факт)

### До (последний подтверждённый production smoke 2026-12-25)
- SStats budget: `daily_limit=729`, `observe_reserved=0`, `b16_reserved=408`, `totw_reserved=0`, `totw_limit=600`, `starts_24h=729`, `cooldown=0`.
- Снимки: 5337 валидных latest / 171 матч / 2634 игрока.
- Недостающие in-scope матчи по проблемным неделям (missing): 09-11.11 32/34 miss2; 16-22.11 17/28 miss11; 23-29.11 10/51 miss41; 30.11-06.12 11/39 miss28; 07-13.12 3/50 miss47; 14-20.12 27/41 miss14; 21-27.12 2/12 miss10.
- Опубликованные команды недели: 0.
- Расход API на восстановление за этот smoke: 0 (бюджет/блокировки не давали обработку).

### После (код готов; production запуск не выполнялся агентом)
- Фактическое post-run покрытие/расход API/публикации фиксируются только после deploy+SQL+env+первого запуска.
- SQL для снятия после-метрик:

```sql
-- бюджет/расход
select singleton, rpm, daily_limit, observe_reserved, b16_reserved, totw_reserved, totw_limit,
       cardinality(array(select t from unnest(daily_starts) t where t > extract(epoch from clock_timestamp())*1000-86400000)) as recent_24h,
       cooldown
from public.sstats_budget where singleton;

-- покрытие снимков
select count(*)::int as valid_latest_snapshots,
       count(distinct provider_match_id)::int as matches_with_snapshots,
       count(distinct provider_player_id)::int as players
from public.player_match_stat_snapshots
where is_latest and validation_status='valid';

-- FT in-scope активного сезона без связи
select count(*)::int as finished_in_scope_without_link
from matches m
join matchday_matches mm on mm.match_id=m.id and mm.in_scope
join matchdays md on md.id=mm.matchday_id
join seasons s on s.id=md.season_id and s.status='active'
  and (m.kickoff_utc at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on
where m.status='FT'
  and not exists(select 1 from bonus2_match_links b where b.match_id=m.id and b.revoked_at is null);

-- опубликованные ToW
select count(*)::int as published_weeks from public.bonus2_week_publications;

-- проблемные матчи / backoff
select last_status, last_reason, count(*)::int
from public.bonus2_link_recovery_attempts
group by 1,2 order by 3 desc;
select last_status, last_reason, count(*)::int
from public.bonus2_totw_collect_attempts
group by 1,2 order by 3 desc;
```

## Первая пакетная обработка (сразу после безопасного внедрения)
Агент не имеет production секретов и не запускает production cron. Выполнить владельцу после шагов 1-3:

```bash
# GitHub Actions (предпочтительно, использует настроенные secrets)
# Actions -> Sync cron -> Run workflow -> mode=all

# Или прямой вызов Render cron endpoint (секрет не в репозитории)
curl -X POST "https://<RENDER_ORIGIN>/api/cron/bonus2" \
  -H "Authorization: Bearer $CRON_SECRET"
```

Дальше обработка продолжится автоматически каждые 5 минут (GitHub Actions schedule).

## Точные команды публикации
```bash
# из локальной рабочей копии (после review)
git push origin integration/bonus-2.0-b9

# затем деплой через обычный Render/GitHub поток проекта (без agent-side production apply)
# после deploy применить SQL миграцию B22 на production DB (psql/SQL editor), затем ручной первый запуск cron
```

## Применение в production (2026-12-25, по разрешению владельца)
- Precheck: runner свободен (`owner=null`, `lease_active=false`, `last_status=pending`), advisory locks 0, активных конфликтующих операций нет. `b13_release` enabled (не менялся). GH Actions cron агентом не отключался.
- Backup (E:): `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\backups\prod_pre_b22_20261225_144720.dump` (4,326,340 bytes), `pg_restore --list` PASS (1414 lines).
- Apply: `supabase/migrations/20261230_b22_full_data_recovery_budget.sql` с `ON_ERROR_STOP=1` — PASS, COMMIT.
- Postcheck: `rpm=150,daily_limit=10000,totw_limit=0,observe_reserved=0,b16_reserved=408,totw_reserved=0,cooldown=0,daily_starts_len=729,starts_len=17`; backoff-таблицы созданы.
- Сохранность: `valid_latest_snapshots=5337,matches_with_snapshots=171,active_links=173,published_weeks=0,score_events_sum=41490,score_events_count=3302,triumph_chests=8` (без изменений).
- Сбор статистики не запускался. Git push / Render env не менялись.

## Ограничения / остаточные риски
- Миграция в production применена; код B22 ещё не опубликован (push/deploy не выполнялись). Сбор статистики не запускался до публикации нового кода.
- Изолированная PostgreSQL для фактического прогона миграции в этой среде недоступна (нет кредов/доступного тестового URL). Миграция идемпотентна и проверена статически; команда проверки приложена.
- SStats provider-side тариф не подтверждён API-ответом из этой среды; выставлены owner-authorized значения.
- Для матчей, где SStats не отдаёт состав/статистику или нет однозначного соответствия, данные не выдумываются; матч уходит в backoff/ошибку с причиной.
- Football-Data матчи линкуются только при однозначном соответствии SStats-игре; при конфликте уникальности game id/flashId (тот же SStats game уже привязан к другому local match_id) фиксируется причина без дублирования.

## Сохранность
- HOTFIX 047.9 (`8af057d`) сохранён в истории ветки.
- NY2027 готовность не ломалась: код/документы не меняют campaign config; активация только по решению владельца.
- Архитектура/механики/баланс/ART-7.5/ART-9 не менялись.


## Follow-up: портреты Команды недели (2026-12-25)
- Аудит/исправление выполнены отдельно от data-recovery, без изменения дизайна/статистики/начислений/критериев отбора и без вмешательства в B22 recovery.
- Единый резолвер: `lib/bonus2/player-portrait.ts` (canonicalPlayerId + точная нормализация имени/диакритики, полный каталог `public/cards/clubs`+`public/cards/national`, без зависимости от клуба/сборной, без fuzzy-подстановки чужого игрока).
- Проверенные кейсы: Rasmus Højlund, Pascal Groß, Ferdi Kadıoğlu — портреты резолвятся в существующие ассеты.
- Проверка: `tsc --noEmit` PASS; проверка каталога 575/677 путей missing=0.


## B22.1 — root cause (2026-12-25)

### 1) Фактически задеплоенный SHA / выполнялась ли новая логика B22
- `origin/frontend-finish` = `3884d1d496caac70dbd3fda8f1d46d5bd677ea22` (включает B22 `ff8477f..ac90b1e` и HOTFIX 048.1). GitHub Actions `Sync cron` (workflow_dispatch/schedule) выполняются успешно на `frontend-finish`.
- Cron job `bonus2` вызывает Render endpoint `POST $RENDER_ORIGIN/api/cron/bonus2` (код выполняется на Render, не в GH Actions). Точный Render deploy SHA недоступен из среды агента.
- Доказательство, что B22-код выполнялся на Render: в prod DB есть строки в `bonus2_link_recovery_attempts` (24 попытки, last_attempt_at 2026-12-25) и таблица создана миграцией B22; старый код эту таблицу не использовал. Значит Render работал с кодом, содержащим B22 link recovery.

### 2) Разбор +280 API-запросов (729 -> 1009 за 24ч)
- Источник: `sstats_budget.daily_starts` (только timestamps, без per-endpoint лога). Подтверждённый факт: `starts_24h=1009`, всплески по часам UTC: 15:00Z=521, 22:00Z=208, 12:00Z=160 (прочие мелкие). Последние 30 мин на момент среза: 267.
- Механизм расхода (по коду): `runBonusQueue` -> `runFinishedCardBonuses()` -> `recoverMissingSstatsLinks()` до 30 внешних запросов на запуск (games/list + /Games/{id}) до исчерпания cap/ошибки. Cron bonus2 каждые 5 мин.
- Связь с результатом: 24 записи link-recovery попыток (`no_unambiguous_candidate`=15, `team_mismatch`=6, `budget`=3), 0 новых связей, 0 новых снимков, 0 публикаций. Запросы расходовались на link recovery, но все кандидаты отвергались из-за дефекта сравнения имён (см. п.6) и повторялись по разным кандидатам/запускам; `budget` (3) — отложение при local_wait_limit/429/global budget guard (см. п.5).

### 3/4) Почему TOTW collect не загрузил статистику / блокировка
- `runBonusQueue` выполнял `runFinishedCardBonuses()` (внутри link recovery + accrual) ДО `collectMissingTeamOfWeekSnapshots()`. Link recovery мог съедать до 30 запросов за запуск; при дефекте сопоставления он тратил бюджет и не создавал связей.
- Дополнительно: для уже связанных матчей TOTW почти насыщен (`active_links=173`, `matches_with_snapshots=171`, missing snapshot только ~2). Поэтому «нет новых снимков» в основном = «нет новых связей». TOTW backoff пуст (0), т.к. нечего было backoff-ить по уже связанным.
- Исправление порядка (B22.1): `collectMissingTeamOfWeekSnapshots()` выполняется ПЕРВЫМ (после daily), затем `runFinishedCardBonuses()` (link recovery/accrual), затем refresh публикаций. Так загрузка статистики по уже связанным матчам не блокируется восстановлением связей.

### 5) Причины `budget` при доступной суточной квоте
- Суточная квота доступна (1009+408+0 < 10000). `deferred/budget` ставится при исключении с признаком `429|local_quota|local_wait_limit|global_budget_exhausted` (RPM/ожидание/429 провайдера/глобальный guard). Это не означает «дневной лимит исчерпан»; это backoff по rate/guard. Фактических per-endpoint ответов в DB нет (не логируются). Поведение безопасное (backoff 10 мин).

### 6) `no_unambiguous_candidate` / `team_mismatch` — первопричина
- **Первопричина:** `normTeamStrict`/`sameTeamStrict` в link recovery не транслитерировали кириллицу и сравнивали русские локальные имена с английскими именами SStats (`Наполи` vs `Napoli` и т.д.) => всегда false. 
- Проявление A (`team_mismatch`, 6): local path находил правильный локальный SStats row (русские имена совпадали), но post-check сравнивал `game.homeTeam.name` (англ.) с локальным русским именем => mismatch.
- Проявление B (`no_unambiguous_candidate`, 15): local row имел неполный raw (нет flashId/status) или API path находил матч по score/time/league, но отбрасывал по English-vs-Russian имени => no_unambiguous_candidate.
- Контрольная проверка на реальных prod данных (read-only, 65 problem rows): 18 случаев подтверждённо чинились бы исправлением name-check (все `team_mismatch` + 1 `invalid_identity`, где raw полный, но old post-check=false). 43 случая имеют подтверждённую локальную идентичность (русские имена+счёт+время+лига, единственный row), но raw неполный; 4 — без локального sstats row.

### 7/8) Исправление (без ослабления подтверждения)
- `lib/bonus2/apply/automation.ts`: нормализация имён в recovery приведена к той же схеме (NFD+lower+ё->е+допустимые символы) + добавлен безопасный mapping только по уже подтверждённым связям (`bonus2_match_links` + matches) для пары `league_code + local_name -> sstats team id` / обратный. Fuzzy/guessing нет.
- Local path: подтверждение идентичности по локальному row (русские имена/счёт/время/лига). Если raw полный — link сразу (без ложного English-vs-Russian post-check). Если raw неполный, но identity однозначна и есть external_id — запрос `/Games/{id}` для канонического payload (1 запрос, только после однозначной локальной идентичности).
- Post-check для API/local-id пути использует `sameTeamSafe` (strict equal ИЛИ подтверждённый team-id mapping в той же лиге). Критерии score/kickoff/league/Finished/ids остаются обязательными.
- `lib/bonus2/apply/runner.ts`: TOTW snapshot collect перенесён перед `runFinishedCardBonuses()` (приоритет уже связанных матчей над восстановлением новых связей).

### 9) Фактический результат подтверждения
- `npx tsc --noEmit -p tsconfig.json` — PASS.
- `npm run build` — PASS.
- Read-only контрольная проверка на prod problem set (65): **18/65 будут перелинкованы** исправлением немедленно (подтверждённая локальная identity + полный raw; старая проверка давала ложный mismatch). **43/65** имеют однозначную локальную identity, но неполный raw — исправленный код пойдёт по пути local-id + `/Games/{id}` (потребует 1 API запрос на матч после деплоя, без ослабления подтверждения). **4/65** не имеют локального sstats row (нужен API search; зависит от наличия team-id mapping/однозначного кандидата).
- Реальные новые снимки/рост покрытия в prod не выполнены в этой среде (код не задеплоен на Render, push не выполнялся; запуск против prod DB/квоты не делался). Эффект появится после деплоя фикс-кода на Render и следующего cron/ручного запуска.
