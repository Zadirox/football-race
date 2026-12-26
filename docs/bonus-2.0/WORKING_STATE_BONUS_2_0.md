B23.2 • Готово локально. Статус невыхода отделён от недоступности, предварительный бонус по исходному снимку, подтверждённые выплаты и 0 без прочерков. 5 тестов, TS/build, Chromium 1360/390, read-only проверка Mbaye и Onana. Скриншоты b232-*.png в артефактах. Production не изменён.
B23.2 • ТЗ владельца в чате. integration/bonus-2.0-b9, fbc587b. 1 изучено: прочерки — множитель и итоговая выплата. 2 в работе: признаки участия и пояснения, чтение оригинального enabled-снимка и предварительный расчёт. 3 ART-9, стабильная высота. 4 целевые тесты, TS/build, скриншоты, SHA. Без production-изменений.
B23 • Личный вклад проверен 26.12 19:49 UTC. Render Live fbc587b62ff0e89adfa9b09b8d5ed01eef9113bf, запуск 51999526648, 1 HTTP, 30 выступлений в FT. Маршрут и SSR реальных составов: Mbaye 24 мин / 7,0 / предварительный ×1, Onana «Привязка футболиста не подтверждена». Начислений 0, правила 6/24 не изменены. TS и build прошли.
B23 • Проверка личного вклада Aston Villa — Leeds. 1 причины установлены: окно 5 ч исключило FT до выпуска, Mbaye LS и данные подтверждены, Onana без выхода и пары SA/LS. 2 в работе ограниченная догрузка FT и корректная подпись статуса. 3 целевой PostgreSQL/UI и проверка Render.
B23 • Production 26.12.2026 19:35 UTC. Render Live fa1f89816040e872cc0d455a999cc02892bbbcc2, штатный запуск 51997990642 завершил B23 успешно. Миграция и RLS подтверждены. Суточная блокировка снята, в БД 10015 за 24 ч при 150/мин. 2 FT, 63 выступления, 0 проводок. LIVE→FT пройден изолированно. В окне выпуска 0 LIVE в игровом охвате, следующий старт в 20:00 UTC. Режим начислений B13 не менялся.
B23 • Готово локально. TS, build, PostgreSQL, 10001-я резервация, минутная защита, браузерный polling и скриншоты прошли. 3 реальных запроса зафиксированы, 42P10 исправлен. Целевой GitHub cron 5 мин. Production-миграция, push и deploy ожидают разрешения. Отчёт B23_LIVE_IMPACT.md.
B23 • Реальные 3 HTTP: LIVE без индивидуальных данных, FT Астон Вилла — Лидс 30/28 рейтингов. Причины 42P10 B22 и потеря Flashscore ID при Live Sync исправлены. Владелец отменил лимит 10000/сутки, учёт и 150/мин сохранены. B23_LIVE_IMPACT.md содержит внедрение. Матрица: данные и код проверяются, публикация ожидает разрешения.
B23 • ТЗ во вложении d971a0ca-59e2-45db-9517-6533b5d04b9c. integration/bonus-2.0-b9, 7b679b0. 1 аудит и реальный ответ в работе. 2 отдельный LIVE/FT сбор. 3 polling 20 с согласован. 4 приёмка и скриншоты. 5 локальный SHA и внедрение. Production, push и deploy запрещены.
## Текущая итерация — B22 FULL DATA RECOVERY (2026-12-25)

- ТЗ: сообщение владельца «FOOTBALLRACE — B22 FULL DATA RECOVERY» (этот чат) + `AGENTS.md`.
- Рабочая копия: `audit_bonus_2_0_b9`, ветка `integration/bonus-2.0-b9`, базовый коммит перед B22: `1b39fbc`.
- Ограничения: без сброса БД/истории, без массового пересчёта, без тестовых начислений реальным пользователям, без ослабления RLS/защит, без публикации секретов; не менять начисленные очки/баланс/награды/ручные решения; не пересчитывать уже оплаченные выступления; не выдавать повторные очки/ретро-достижения; не подключать платные услуги; сохранить HOTFIX 047.9 и все предыдущие исправления; не менять архитектуру/работающие механики/баланс/ART-7.5/ART-9; production-деплой/SQL не применять из агента.
- Согласование владельца (B22): **1B, 2A, 3A**. 1B — локальное восстановление связей + активный поиск недостающих связей через SStats только при однозначном совпадении (без ошибочных сопоставлений/бесконечных запросов). 2A — текущий cron каждые 5 минут, увеличить безопасные пачки, прогресс в БД, автопродолжение после перезапуска. 3A — не обнулять фактические счётчики расхода; поднять daily_limit=10000 и RPM=150; убрать отдельный лимит TOTW 600 и блокировки устаревших резервов завершённых кампаний в коде/конфиге. Первая пакетная обработка — сразу после безопасного внедрения (владелец/деплой). Дальнейшие технические решения — в рамках утверждённых требований без мелких согласований.

### Чек-лист B22 (FINAL COMPLETION)
1. [done/code+SQL prepared] Лимиты/блокировки: RPM cap 150 из DB (<=150); `totw_limit<=0` = без отдельного TOTW cap; b16 reserve не блокирует; фактические счётчики не сбрасываются. SQL `supabase/migrations/20261230_b22_full_data_recovery_budget.sql` (идемпотентный) подготовлен, в prod не применялся.
2. [done/code] Полное восстановление: `linkDirect` покрывает FT in-scope active-season матчи (SStats + Football-Data/другие) при однозначном подтверждении; `recoverMissingSstatsLinks` делает локальный unambiguous match + активный SStats API поиск (`/games/list` + `/Games/{id}`) по турниру/сезону/обеим командам/времени начала/счёту. Только однозначно, без fuzzy. Bounded batch + DB backoff attempts.
3. [done/code] Текущие недели не голодают: `collectMissingTeamOfWeekSnapshots` сначала regular (последние 21 дня, новые→старые, lane sync), затем restore (исторический backlog, старые→новые, lane totw) при `BONUS2_TOTW_RESTORE_CAMPAIGN=true`. Обычная обработка матчей в runner остаётся первой.
4. [done/code] Проблемные матчи не блокируют очередь: backoff `bonus2_totw_collect_attempts` / `bonus2_link_recovery_attempts` (таблицы в миграции); при отсутствии таблиц rollout-safe continue.
5. [done/fact+limit] SStats тариф: owner-authorized 10000/day, 150 RPM; код/DB поддерживают. Provider-side подтверждение из этой среды недоступно (нет секретов/API доступа) — зафиксировано в отчёте.
6. [done] Миграция B22 проверена на локальном PG18.6 (порт 55459) и применена в production по разрешению владельца.
   - Local PG18.6: 1-е применение PASS, 2-е PASS (идемпотентно), счётчики/ограничения/backoff-таблицы подтверждены; тестовая БД удалена.
   - Production precheck (2026-12-25): runner свободен (`owner=null`, `lease_active=false`, `last_status=pending`), advisory locks 0, активных конфликтующих операций нет. `b13_release` enabled (не менялся). Факт: GH Actions cron не отключался агентом.
   - Backup на диске E: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\backups\prod_pre_b22_20261225_144720.dump` (4,326,340 bytes), `pg_restore --list` PASS (1414 lines).
   - Production apply: `20261230_b22_full_data_recovery_budget.sql` с `ON_ERROR_STOP=1` — PASS, COMMIT.
   - Production postcheck: `rpm=150,daily_limit=10000,totw_limit=0,observe_reserved=0,b16_reserved=408,totw_reserved=0,cooldown=0,daily_starts_len=729,starts_len=17`. Обе backoff-таблицы есть. Сохранность: `valid_latest_snapshots=5337,matches_with_snapshots=171,active_links=173,published_weeks=0,score_events_sum=41490,score_events_count=3302,triumph_chests=8` (без изменений).
   - Сбор статистики не запускался. Git push / Render env не менялись.
7. [done] Проверки: `npx tsc --noEmit -p tsconfig.json` PASS; `npm run build` PASS; `npx vitest run tests/unit/bonus2-team-of-week.test.ts tests/unit/bonus2-team-of-week-snapshot.test.ts tests/unit/sstats.test.ts` PASS (3 files, 14 tests). Глобальный регресс не запускался.
8. [done/docs] Отчёт: `docs/bonus-2.0/B22_FULL_DATA_RECOVERY_REPORT.md`. HOTFIX 047.9 сохранён. NY2027 readiness не затронута.

### Финальный статус B22
- Код и миграция готовы к публикации. Production apply/deploy/первый cron — действия владельца (секреты/доступ вне агента).
- Первый запуск: после SQL+env+deploy выполнить `Sync cron` (mode=all) или POST `/api/cron/bonus2` с `Authorization: Bearer $CRON_SECRET`.
- Post-run "после" метрики снять SQL из `B22_FULL_DATA_RECOVERY_REPORT.md`.

### Текущий факт (до изменений кода B22)
- Production snapshot (последний smoke): daily_limit=729, observe_reserved=0, b16_reserved=408, totw_reserved=0, totw_limit=600, starts_24h=729, cooldown=0.
- Код: coordinator блокирует observe при b16_reserved>=519 и totw при totw_reserved>=totw_limit/lim==0; automation observe hard-stop на b16_reserved>=519; TOTW collect gated env+малые пачки (5 матчей/10 запросов).
- Первый безопасный запуск после внедрения: требует deploy+env/DB config+вызов cron (см. отчёт); агент не триггерит production без секретов.

B21 (2026-12-25): ToW root cause fixed locally (d683af9+b21 commit), preview from real snapshots, auto-publish gated+idempotent, migration 20261229 prepared, TOTW campaign counter separate (totw_reserved/totw_limit). No SStats calls, no deploy, no DB apply. Budget confirm needed for 143 missing FT matches (est 286-429 req; remaining 111). See B21_TOTW_RESTORATION_REPORT.md.
B18 • Production 85b9979b51701c72f82355781ec4c5ce9fe120d6, защищённый observe 51643682111 success 24.12.2026 18:27 UTC. FIC +31. 171/173, 5337 снимков, 358/519, осталось 161. Shadow. Legacy 211/3830, дублей 0. 0 стабильных, 176 ждут вторую проверку 25.12 с 06:09 UTC, 89 без достаточных данных. 186 без исходного enabled-снимка. NO-GO. Далее сверить плановые подтверждения, 2 TRC и подлинные исходные снимки. Порядок B18 в docs/bonus-2.0/B13_RELEASE.md.
B18 • 24.12.2026. SSR PostgreSQL read-only на реальном профиле: 71 форма, средние верны, архив 247, 77 уникальных решений, 41 выплата на 780 совпадает с событиями и позициями, 8 матчей и 11 кандидатов. Typecheck и build прошли. B18_PENDING.sql и B13_RELEASE.md содержат порядок запуска. 186 без исходного enabled-снимка. Выпуск только shadow.
B17 • Исправлено без деплоя. GitHub BONUS2_RENDER_ORIGIN → https://football-race-k11z.onrender.com (srv-dcmiijeq1p3s73ddu5tg). Единственный контроль 51618741187 success, 15:52 UTC. Shadow 236/519, 166/173, 4906 снимков (+157), paid=0. Observe true, cron выплат false, очередь сохранена. Дальше штатное расписание.
B16 • 24.12.2026 12:55 UTC. БЛОКЕР Render Free Monthly Quota Exceeded, HTTP 503. Версия d578dfb опубликована. 161/173, 4749 снимков, 176 первых наблюдений, 0 выплат. Резерв 231/519 использован. GitHub observe активен, автоматические выплаты выключены, Legacy сохранён. После восстановления проверить 11 новых, 1 TRC, 96 parser_refresh, реальные вторые наблюдения. См. docs/bonus-2.0/B16_FINAL_PRODUCTION_REPORT.md.
## Текущая итерация B16 • audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • ed8b2df
ТЗ docs/bonus-2.0/B16_SPEC.md. 1–4 проверено локально, 5–9 реализовано частично, 10 доступность медиа, 11 разрешено до 519, 12 сборка и целевые проверки прошли, 13 опубликован shadow, 14–16 ограничения и результаты в отчёте.
## Текущая итерация B15 • ТЗ чата FINAL RELEASE WITHOUT LOCAL WAITING
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • база 52819dc175f2def7ffe5069d939ff27e0ba54285 (без push/deploy).
Утверждено владельцем: 1) национальные карточки вариант B (явная таблица соответствий, только утверждённый реестр; без изменения карточек/владельцев/позиций) 2) привязки матчей только по проверенным ID, неподтверждённые изолировать 3) наблюдение вариант A (отдельный защищённый контур без начислений) 4) общий механизм для всех подходящих матчей. Локальное ожидание SStats 6/24 отменено.
Сделано (код/доки, локально): миграция `20261226_b15_card_key_map.sql` (bonus2_card_player_keys, 168 подтверждённых национальных + клубные по manifest); `automation.ts` использует карту ключей; preflight b12/b13 обновлены; новый `POST /api/cron/bonus2-observe` (shadow-only, без начислений) + runner `runBonusObservationQueue`; workflow job `bonus2-observe` (BONUS2_OBSERVE_ENABLED) в sync-cron.yml; B15_RELEASE.md.
Проверки: `npm run typecheck` PASS; `npm run test:run -- tests/unit/bonus2-sstats-coordinator.postgres.test.ts` не запускался (не требовался/нет окружения) — существующие тесты не менялись. Build не запускался.
Ограничения: без API-запросов, без production/push/deploy/миграций на prod, без изменения баланса. Legacy сохраняется до безопасной активации. Следующий шаг по GO владельца: резерв+миграция на изолированной копии, затем deploy и включение shadow-наблюдения.

## Текущая итерация B14 • ТЗ чата FINAL PRODUCTION RELEASE
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • база 52819dc175f2def7ffe5069d939ff27e0ba54285
1,3 аудит READ ONLY — блокеры каталога и привязок. 2 в работе • SStats 1/3, FT 1654402. PID 28616 и PG 55491 не останавливать. 24.12 04:26 и 22:26 МСК. 4 подготовлены отключённые ENV, два секрета владельцу. См. docs/bonus-2.0/B14_RELEASE.md.
5–10 NO-GO, не выполнены • проверенный резерв, миграции, push и deploy с отключёнными флагами, smoke, активация, сохранность и отсутствие дублей. До GO legacy сохраняется.
Бюджет 0, без ретроактивных операций, без урезанного выпуска. Журнал B9_ITERATION_JOURNAL.md.

## Текущая итерация B13 • ТЗ чата COMPETITIVE BALANCE 2.0 FINAL RELEASE
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • база c17d59ed760d74b488f324d8368b70627c7f2771 • релиз docs/bonus-2.0/B13_RELEASE.md
1–2 PASS merge 7173950, 047.5–8, 10 тестов. До push повторно сверить origin.
3 PASS локально 646/44, допуск по 6/24, архив матча и поздние изменения. O-B2-004 открыт, 0 новых вызовов. Реальные связи и два независимых ответа не проверены.
4–5 PASS локально • обе компенсации, снимки, пять серий, отчёты, рейтинги, неделя, ручная передача и legacy. Утверждены отдельная задача Actions и POST Render. Настройка реальных сред не выполнялась.
6–8 PASS • PostgreSQL, 26 Vitest, b96_local и --zero, b11_replay, b13_daily, 5 сценариев shell, TS/build, локальный POST 401/204, восстановление из резерва. Итоги и откат в B13_RELEASE.md. Запись Git checkpoint.
Полный релиз и живая автоматизация NO-GO до проверки среды. Компенсации GO на клоне, рабочее включение только в общем выпуске. Ключ B11 отключён, удаление локальной копии ожидает согласования. Реализация удаления не разрешена.
Без разрешения не выполнять production, внешние API, push и deploy. Следующий шаг — сверить условия допуска в runbook.

## Текущая итерация B12 • ТЗ чата FINAL RELEASE
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • 2d51f9c9a8c4010ce4654c418734ae0d1bea4f20
Без API, production, push, deploy, смены правил и дизайна.
1–2 проверено • 150/мин и 10000/24ч, 7 попыток, без финальности ручная сверка. B96/B11 PASS.
3–5 проверено локально • 212 пар, 646 допусков, 44 исключены. Резерв восстановлен, миграция и legacy PASS. Целевые привязки не проверялись. Автоматизация NO-GO.
6–7 проверено • TypeScript и build PASS, B75 HTTP 200. Инструкция docs/bonus-2.0/B12_RELEASE.md. Далее локальный checkpoint и ожидание разрешения на выпуск.

## Текущая итерация B11 • ТЗ чата FINAL PRODUCTION READINESS + OWNER ACCEPTANCE ADDENDUM
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • ee9aea59e228c8a5db9dcc8d8b12e27800ca5277
1 завершено 24/24 HTTP 200, бюджет запросов исчерпан. 2 FAQ и Account/Info изучены, условия приняты владельцем, O-B2-004 открыт по квоте и финальности. 3 импортированы локально 66, 646 допущенных карточек, 561 личность. 4 реальный протокол и ручной расчёт совпали для GK/DEF/MID/FWD, пропуск и неверный тип заблокированы. 5 [Пакет, ограничения и выпуск](B11_RELEASE.md), production NO-GO. 6 Chrome desktop/mobile прошли, устройство с системной громкостью смоделировано. B75 работает, 55491 остановлен. Не выполнять новых обращений к SStats. Без production, push, deploy.

## Текущая итерация B10 • ТЗ чата FINAL RELEASE CANDIDATE
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • c771e76f91207d7e0b252b972928e171ace48478
1 частично. Официальные страницы и 20 архивных матчей проверены, O-B2-004 открыт. 2–3 проверены 690 карточек и 580 допусков, 66 не импортированы, 3 hold. Автоматический цикл и переход на legacy пройдены локально. 4 B75 восстановлен на копии. 5 HOTFIX, ART-9 и исправленный тест тизера прошли. 6 резерв восстановлен в отдельной БД, все исходные строки 8 таблиц совпали после исправления ретроактивной выдачи. 7 typecheck, build, 42 теста и 16 браузерных переходов прошли. [Приёмка, ограничения, следующие шаги](B10_RELEASE.md). Без внешних API, импорта 66, production, push, deploy, установок и расходов.

## Текущая итерация B9.6 • ТЗ чата AUTOMATION READY
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • e25fb3eff34d8d7df6a1d1df7a2a05380c852352
1–6 реализованы локально, advanceMatchdays → B9.5 → evaluateSlot → Unified → история, Match Center, B6 и данные Elite Energy. 7 подготовлены 66 без импорта, три hold. 8 проверено на копии B91 + mock HTTP, повтор, пропуски, неверная команда, коррекции, ручная блокировка. 9 B9_6_AUTOMATION.md. Кластер остановлен. Далее допуск владельца и подтверждение контракта. O-B2-004 открыт, флаги выключены, без внешних API, production, push, deploy, изменений правил/позиций/дизайна.

## Текущая итерация B9.4.1 • ТЗ чата IDENTITY FINALIZATION
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • e8dec0c2c947c3a7be7a8e8c0f51732b89895bc3
1–2 проверено. Локальная footballrace_identity_b941 сохранена, 146 импортированы с аудитом. 3–5 проверено. Ещё 66 подтверждены только в реестре, позиции сохранены. 6–8 проверено. 690 карточек, 646 подтверждений, 43 внешних и отдельный контроль трёх (двое входят в 43). Кластер остановлен. Далее сведения из B9_4_1_MISSING.csv и B9_4_1_HOLD.csv. Только локальные целевые проверки без API и production.

## Текущая итерация B9.5 • ТЗ в чате SSTATS RELIABILITY
audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • 23072ef3c4767703cc773917edb052f67bc2c0c4
1–3 реализовано и проверено локально. Общая квота, аренда и 429 в lib/bonus2/sstatsCoordinator.ts, клиент, синхронизация и четыре скрипта. 4 PostgreSQL 18 + HTTP 12/12, unit 8/8, целевой tsc. 5 БД остановлена, см. HANDOFF_BONUS_2_0.md. Только локально, 0 ₽, без Redis, внешних API, игровых изменений, production, push, deploy и общей регрессии. O-B2-004 открыт.

## B9.4 • ТЗ в чате IDENTITY RESOLUTION
audit_bonus_2_0_b9, integration/bonus-2.0-b9, база ee9c69c. 1–4 аудит 690 завершён, 5 проба 146 и откат проверены, 6–9 остаток 66 локально и 43 внешних. Без API и production. Далее рассмотрение владельцем по HANDOFF_BONUS_2_0.md.

## B9.3 • ТЗ в чате TOW & FREE API PREPARATION
audit_bonus_2_0_b9, integration/bonus-2.0-b9, база 2dc297b. 1 формула C реализована, 2 целевой тест прошёл, 3 ключ подготовлен без активации, 4 документация обновлена. Следующий шаг — подтверждение прав и контракта O-B2-004. Без запросов к API, production и публикации.

## B9.2 • ТЗ в чате FOOTBALLRACE — B9.2 IDENTITY DATA FIX
audit_bonus_2_0_b9, integration/bonus-2.0-b9, база b7e3ea9. 1–10 проверено локально. [Передача](HANDOFF_BONUS_2_0.md) · [Доказательства](EVIDENCE_INDEX_BONUS_2_0.md). Следующий шаг — ручное решение владельца. Никакие соответствия не подтверждены.

## B9.1 • ТЗ владельца в чате FOOTBALLRACE — B9.1 TECHNICAL CLOSURE, база cd774a5, контур B9 ниже
1–2 проверено и исправлено в изолированном PostgreSQL. 3 разобрано, конфликт зимних иллюстраций открыт. 4 проверено, автоматический путь не подключён. 5–6 материалы переданы. 7 список действий обновлён, O-B2-004 открыт. Сборка и типы прошли. Далее решения владельца по [передаче](HANDOFF_BONUS_2_0.md).

## Текущая итерация B9
ТЗ C:\Users\shahm\.codex\attachments\0423f5ab-26b4-47f1-ba6f-78b927b184f7\Вставленный текст.txt
_work_f431/audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • база 60663fa • резерв d61221a
Только локально. Без изменения визуала, баланса, production, внешних запросов SSTATS, публикации и выбора формулы.
1 проверено — ART-9 и 047.6, 047.5 уже в базе. 2 проверена загрузка 8 экранов, частично действия. 3 локальная транзакция проверена, боевой источник заблокирован. 4 баланс сохранён, полный прогон не проводился. 5 проверено по стенду и материалам ART-9, живой поток не подключён. 6 сверено 255, O-B2-004 открыт. 7 публикация заблокирована. 8 открыто расхождение тизера. 9 стенд запущен. 10 проверки и ограничения в EVIDENCE_INDEX_BONUS_2_0.md. 11 локальная передача. Дальше — решение владельца об источнике и критериях, см. HANDOFF_BONUS_2_0.md.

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
- Архив handoff: `E:	opprojects\FootballRace-Handoff
inal-review\_transfer_04_6_1_06\B75_STAND\FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip`.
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

B21 PROD ROLLOUT (2026-12-25): backup prod on E OK (pg_restore --list). Migration 20261229 applied to prod OK. totw_limit=600 set; b16_reserved/observe_reserved/daily_limit/counters unchanged. Accrual/publication metrics unchanged. No historical load, no achievements, no deploy.

B21 FINAL SMOKE (2026-12-25): GH run 51694419403 (SHA 75ff836) bonus2 job success; runner ok 00:31:23Z idle. Metrics unchanged (8045/328 lineup_bonus, 122/4215 enabled, no dupes). totw_reserved=0 totw_limit=600 starts_24h=729. Pubs 0, coverage unchanged. GO technical: achievements (owner flag, boundary 2026-12-26T06:00:00Z) and TOTW restore (owner envs) — no SStats calls made.


## B22 follow-up: аудит/исправление портретов Команды недели (2026-12-25)

- Причина: в «Команде недели» пропадали портреты у игроков с диакритикой (Højlund/ø, Groß/ß, Kadıoğlu/ı/ğ) и при несовпадении клуба; выбор портрета зависел от названия команды.
- Исправление (единый механизм):
  - `lib/bonus2/player-portrait.ts`: единый резолвер портрета. Приоритет — подтверждённая каноническая идентичность игрока (`canonicalPlayerId`) + точное совпадение нормализованного имени с существующим ассетом игрового каталога. Нормализация диакритики/транслита общая с `lib/bonus2/name-match.ts` (ø/ß/ğ/ı/ć/š/ł/İ и др.). Портрет независим от клуба/сборной, за которую игрок выступал в матче. Возвращается только существующий путь из каталога (без fuzzy и без подстановки чужого игрока).
  - `app/(game)/analytics/art9-team-portraits.json`: каталог расширен до полного игрового каталога карточек (`public/cards/clubs` + `public/cards/national`), 575 игроков / 677 путей, все пути существуют на диске. Детерминированный выбор при нескольких ассетах одного игрока (клубовой/национальный) — без зависимости от команды матча.
  - `app/(game)/analytics/Art9TeamOfWeek.tsx`: `Portrait` (поле и правая панель) использует единый резолвер; для 12 утверждённых ART-9 портретов сохранены курированные ассеты `/assets/art6/team-of-week/...` (дизайн не менялся). Убрана зависимость от клуба.
- Проверено (факт): `Rasmus Højlund/Hojlund -> rasmus-hojlund -> /cards/clubs/napoli/rasmus-hojlund.webp` (есть club+national), `Pascal Groß/Gross -> pascal-gross -> /cards/clubs/brighton/pascal-gross.webp`, `Ferdi Kadıoğlu/Kadioglu -> ferdi-kadioglu -> /cards/clubs/brighton/ferdi-kadioglu.webp`; файлы существуют. Каталог: missing=0. `npx tsc --noEmit -p tsconfig.json` PASS. `npm run build` PASS.
- Коммит/релиз: `bd12d429e6ff33df6f80d356c794cdce470bdbd0` (`HOTFIX 048.1`, ветка `integration/bonus-2.0-b9`) — итоговый SHA для публикации в `frontend-finish`. Push/deploy не выполнялся.
- Ограничения соблюдены: дизайн/позиции/статистика/начисления/критерии отбора не менялись; новые изображения не генерировались; B22 recovery/cron/env/БД/баланс не трогались.

## B22 read-only статус восстановления (2026-12-25, после B22 migration apply)

- Источник: read-only SELECT production DB (без изменений). Cron не останавливался.
- Runner: свободен (`owner=null`, `lease_active=false`, `last_status=pending`, `last_finished=2026-12-25T15:26:57.088Z`).
- SStats budget/API: `rpm=150, daily_limit=10000, totw_limit=0, observe_reserved=0, b16_reserved=408, totw_reserved=0, cooldown=0, starts_24h=1009, daily_starts_len=1009, starts_len=45`. Относительно pre-B22 smoke (starts_24h=729, daily_limit=729, totw_limit=600) лимиты подняты миграцией; расход в 24ч окне = 1009 (факт счётчика, без сброса).
- Связи/снимки: `active_links=173` (как до apply), `cross_provider_links=0`, `valid_latest_snapshots=5337`, `matches_with_snapshots=171`, `total_snapshot_rows=5337` (без изменений). `finished_in_scope_without_link=143`. Новых связей/снимков после apply на момент среза не появилось.
- Команды недели: `published_weeks=0`.
- Начисления/дубли: `catchup_points_awards card_bonus enabled/awarded n=117 points_sum=4215` (без изменений), `score_events_sum=41490 count=3302` (без изменений), дублей award-групп = 0.
- Покрытие недель (in_scope / covered / missing): 2026-11-09 34/32/2; 2026-11-16 28/17/11; 2026-11-23 51/10/41; 2026-11-30 39/11/28; 2026-12-07 50/3/47; 2026-12-14 41/27/14; 2026-12-21 12/2/10; 2026-12-28 2/0/2.
- Проблемные матчи (backoff): link attempts — `no_unambiguous_candidate` 15, `team_mismatch` 6, `budget` 3 (всего 24). TOTW attempts — 0. Примеры причин: нет однозначного кандидата SStats (напр. Rennes-Monaco, Fenerbahce-Trabzonspor, Napoli-Milan, Real Madrid-Osasuna и др.), несовпадение команд (`team_mismatch`, напр. Juventus-Monza, Espanyol-Celta, Hull-Tottenham, Lecce-Inter), отложено по бюджету (`budget`, 3 матча). Публикаций нет.


## B22.1 — root cause / fix (2026-12-25)

- Статус: код исправлен локально, typecheck/build PASS, commit подготовлен; push/deploy/cron-stop/DB/env не выполнялись.
- Деплой/выполнение: `origin/frontend-finish=3884d1d` (B22+HOTFIX 048.1 уже там). Render deploy SHA из среды не виден; но B22-код на Render выполнялся (факт: `bonus2_link_recovery_attempts` содержит 24 записи от 2026-12-25).
- Первопричина отсутствия результата: link recovery сравнивал русские имена матчей с английскими именами SStats без транслитерации (`sameTeamStrict`/`normTeamStrict`) => ложные `team_mismatch` (6) и `no_unambiguous_candidate` (15). 3 `budget` = rate/wait/429 backoff (не дневной лимит).
- Расход +280 API (729->1009 за 24ч): timestamps-only в `sstats_budget.daily_starts` (per-endpoint логов нет). Пики 15:00Z=521, 22:00Z=208, 12:00Z=160; последние 30 мин на срезе 267. Соответствует повторным cron-запускам link recovery (до 30 req/run), которые тратили запросы на отвергнутые кандидаты.
- TOTW: не блокирован backoff-очередью (0), но выполнялся после `runFinishedCardBonuses()`; link recovery съедал бюджет первым. Уже связанных матчей без snapshot почти нет (173 links / 171 matches with snapshots). Реальный блокер — отсутствие новых связей из-за бага сопоставления.
- Исправление: `lib/bonus2/apply/automation.ts` — безопасная нормализация + team-id mapping только из уже подтверждённых link'ов (league+local name <-> SStats team id), local identity подтверждается по русским именам/счёту/времени/лиге; при неполном raw, но однозначной локальной identity — один запрос `/Games/{id}` по известному external_id. Post-check не ослаблен (score/kickoff/league/Finished/ids обязательны). `lib/bonus2/apply/runner.ts` — TOTW collect перенесён перед finished bonuses.
- Контрольная проверка (read-only prod problem set, 65): 18 будут перелинкованы сразу (полный raw, старый ложный mismatch); 43 имеют однозначную локальную identity и будут перелинкованы через `/Games/{id}` после деплоя; 4 без локального sstats row (нужен API search/mapping). Реальные новые snapshots/coverage в prod не получены в этой среде (код не на Render).


## HOTFIX 048.2 — глобальное качество/позиционирование портретов (2026-04-06)

- Статус: код исправлен локально, typecheck/build PASS, скриншоты до/после подготовлены; push/deploy/DB/env/cron не выполнялись.
- Первопричина ToW (пикселизация): компактные ART-9 cutout-ассеты 220x275 использовались для поля (малый источник + масштабирование). Для 5 B8.5 игроков на поле использовался только 220px art9-compact. Спотлайт уже использовал full-res.
- Первопричина карточек (смещение/уменьшение): `FutCard` выбирал режим по размеру холста (tall/square по `naturalHeight/naturalWidth < 1.2`), а не по видимому силуэту. 1024x1024-ассеты (164/677) уходили в `cover+center 12%` по всему холсту (с прозрачными полями), а tall-ассеты — в `contain+bottom`; прозрачные верхние поля (0–11.13%, median 3.32%, bottom=0% у всех 677) давали нестабильный вертикальный фокус. Ширина видимого силуэта после обрезки полей часто больше области карточки (median aspect 0.688/0.773 при wrap ~0.686), поэтому contain давал пустоту сверху.
- Единый механизм (без per-screen костылей): `lib/cards/portrait-bounds.json` (метаданные прозрачных границ для 706 путей: 677 каталог + 29 ART-9/compact) + `lib/cards/portrait-frame.ts` (`portraitImgStyle`: универсальный CSS через absolute-позиционирование по bbox — без зависимости от `object-view-box`; cover+верхний фокус для карточек/слотов, contain для спотлайта). Применён в `components/cards/FutCard.tsx` (общий компонент карточек) и `app/(game)/analytics/Art9TeamOfWeek.tsx`. CSS `components/cards/fut-card.module.css` приведён к тому же дефолту.
- `PackOpenReveal.tsx` возвращён к состоянию до HOTFIX 048.2 (анимация/открытие паков не менялись). Декоративный `fra-cutout` в AnalyticsArtViews не трогался (не карточный портрет).
- ToW: сохранён HOTFIX 048.1 canonical identity/безопасный resolver; curated ART-9 full-res ассеты используются напрямую (без 220px compact). Каталожные full-res используются для остальных, включая 5 B8.5.
- Аудит 677 путей: missing=0; 1024x1024=164, 1024x1536=513; pad_top% min/med/max=0/3.32/11.13; pad_bottom%=0 у всех; visible_h% min/med/max=88.87/96.68/100. Артефакт: `.tmp/portrait-audit.json`.
- Скриншоты: `.tmp/portrait-compare-desktop.png`, `.tmp/portrait-compare-mobile.png` (до/после framing, desktop/mobile); `.tmp/portrait-react-desktop.png`, `.tmp/portrait-react-mobile.png` (фактический React FutCard: common/rare/epic/legend, winterTrim, кейсы Malen/Hojlund/Baris/Penders/O'Reilly/VVD/Vinicius/Rice). Auth-gated маршруты «Команда недели/Обзор и форма/Скаутинг/Коллекция» без кредов не открывались; FutCard — общий компонент этих экранов.
- Проверки: `npx tsc --noEmit -p tsconfig.json` PASS; `npm run build` PASS. Глобальный функциональный регресс не запускался.
- Ограничения соблюдены: ART-7.5/ART-9 дизайн не менялся, анимация открытия паков/музыка/эффекты/тайминги не трогались, механики/статистика/начисления/награды не менялись, B22 recovery не прерывался.


## B22.2 — FACTUAL DATA RECOVERY (2026-12-25, завершена диагностика)

- ТЗ: B22.2 (этот чат). Ограничения: не увеличивать квоту/не сбрасывать счётчики/не ослаблять достоверность; без глобального регресса; cron не останавливать; docs непрерывно.
- Отчёт: `docs/bonus-2.0/B22_2_FACTUAL_DATA_RECOVERY_REPORT.md`.
### Чек-лист
1. [done/fact] Render SHA не подтверждён API. origin/frontend-finish=d053aa9 подтверждён. B22 код выполняется на Render (attempt rows 2026-12-25). Признак: B22.1-путь `/Games/{id}` для incomplete-raw sstats rows не сработал (напр. Реал Мадрид-Осасуна b90a7d18 остался no_unambiguous_candidate) => на Render вероятно не B22.1.
2. [done] Реальные причины: 42/143 «без link» = alias-дубли уже покрытого реального матча (не реальный пробел). 101 реальный уникальный непокрытый: no_unambiguous_candidate/headers_network_error/invalid_identity (без team_mismatch/conflict). Часть — incomplete-raw sstats rows; B22.1 не подтверждён на Render.
3. [done] Блокировки устранены: 42 alias-covered помечены skipped/alias_already_covered/infinity; 101 реальный непокрытый разблокирован (next_attempt_at=now) без сброса счётчиков. Код также исключает alias-covered.
4. [done] Контрольная группа 5 матчей: Juve-Monza и ManCity-Chelsea = alias-covered, связанный матч имеет валидные snapshots (32/28). Napoli-Milan и Real-Osasuna = реальные непокрытые (incomplete raw, нужен B22.1 deploy + проход). MC-Leeds (8d9544d5) = дубль sstats row, связанный row имеет 31 snapshot.
5. [done] player_match_stat_snapshots (prod): total=5337, valid_latest=5337, matches_with_valid=171, players=2634, last_fetched=2026-12-24T18:27:08Z. 2 linked без snapshot (TRC hIQpaiOE, WjfWDgYq). Новых снимков нет.
6. [done] Канон покрытия (Пн-Вс, уникальные матчи, валидный актуальный snapshot по flashId): итого 231 уник / 95 linked / 93 covered / 138 missing / 247 сырых / 16 alias. Недельная таблица в отчёте. Отличие от B21/B22: раньше считали сырые строки без дедупа alias-дублей.
7. [done] Расход API: daily_starts_24h=1840 (рост с 1009), причины ретроспективно только косвенно (нет per-endpoint лога) — повторные link-recovery проходы + network errors + alias-дубли. Добавлена минимальная диагностика `sstatsDiag` (endpoint class/result/lane, без секретов) в результат runner.
8. [done/code+DB] Alias-covered исключены из recovery; backoff блокировки сняты. Остаточный внешний блокер: деплой Render с B22.1+/потомком.
### B22.2 FINAL PRODUCTION ACCEPTANCE (2026-12-25T19:21:12Z, read-only срез)
- 2da4b82 **не задеплоен** (push не выполнялся). На Render по-прежнему не подтверждён B22.1/B22.2.
- Prod факт: `active_links=173`, `links_24h=0`, `last_verified=2026-12-23T21:23:24Z`. `player_match_stat_snapshots`: total=5337 valid_latest=5337 matches_with_valid=171 last_fetched=2026-12-24T18:27:08Z. Публикаций 0. Дублей начислений 0. Новых links/snapshots нет.
- Budget: `daily_starts_24h=2789` (+949 с 17:14Z), `b16_reserved=408`, `cooldown=0`. Расход растёт без результата (cron работает).
- Attempts: headers_network_error=90 (max 19:21:09Z, активно), alias_already_covered=37, no_unambiguous_candidate=8, invalid_identity=3, alias_check_reverted_needs_team_identity=5 (4 ложных alias + 1 name-variant).
- Safety-аудит 42 alias: 4 ложных alias (совпали лига/счёт/время, команды разные: Malta-Moldova/Israel-Austria, Galatasaray-AV/BodoGlimt-LASK, BodoGlimt-LASK/Galatasaray-AV, Newcastle-ManUtd/AstonVilla-Everton) — возвращены в retryable. 1 name-variant (RB Leipzig-Mainz05/FSV Mainz 05) возвращён по строгому правилу. 37 безопасных подтверждено. Код исправлен: alias skip только при строгом совпадении обеих команд (lower(trim)) + league+score+kickoff.
- Недели (строго Пн-Вс МСК, канон): 231 unique / 95 linked / 93 covered valid snapshot / 138 missing snapshot (247 сырых, 16 alias). 101 = unique без link; 138 = unique missing snapshot.
- Приёмка: **НЕ достигнута** (нет фактических новых links/valid snapshots в prod; 2da4b82 не задеплоен).

### Проверки
- `npx tsc --noEmit -p tsconfig.json` PASS. `npm run build` PASS. Глобальный регресс не запускался.
- Prod DB изменения (точечные, без счётчиков): bonus2_link_recovery_attempts — 37 alias_covered/skipped/infinity, 5 reverted (4 false alias + 1 name-variant), 101 next_attempt_at=now (ранее).
