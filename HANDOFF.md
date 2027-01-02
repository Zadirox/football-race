## Хотфикс синхронизации матчей

[Текущая работа и проверки](docs/WORKING_STATE.md#хотфикс-синхронизации-матчей).

## QUICK PICK 0.3.1

[Текущая итерация](docs/WORKING_STATE.md#текущая-итерация--quick-pick-031).

## Поле и автоподбор 5+2

[Текущая работа и проверки](docs/WORKING_STATE.md#текущая-итерация--поле-и-автоподбор-52). ТЗ и выбор автоподбора в чате.

## Составы 5+2

[Текущая итерация](docs/WORKING_STATE.md#текущая-итерация--squad-expansion-52). Материалы и ТЗ указаны там.

## Dream Transfers 2027 RC2

[Состояние и чек-лист](docs/WORKING_STATE.md#текущая-итерация--dream-transfers-2027-rc2). ТЗ в чате.

ART-11.1 • Готово локально. Пакет 82 файла, миграции 60/60. Нативный Chrome+Next+PostgreSQL 3→2→1→0→3, F5 и восстановление без F5 PASS. Победы на каждой попытке и награды 8/8 PASS. Два дополнительных исходных сбоя воспроизведены на f238581, четыре известных подтверждены. TS/build PASS. Релиз и откат docs/art-11.1/RELEASE.md, production ожидает GO.
ART-11.1 • Пакет установлен на f238581. 282 хеша архива, 82 файла (48 побайтно, 34 с CRLF Windows). 60 миграций изолированно. Тест отката повторён с восстановленным SQL из пакета. TS/build PASS. 73/75, 2 исходных интеграционных сбоя воспроизведены на отдельной чистой базе. 17/21 в группе четырёх известных проверок. В работе нативный сценарий в чистой отдельной БД и план релиза.
ART-11.1 • integration/bonus-2.0-b9, база f238581. Архив E:/topprojects/FOOTBALLRACE_ART11_1_TRIPLE_CHANCE.zip, ТЗ владельца в чате. 1 SHA ZIP совпал. 2 контракты изучены. 3 в работе проверка манифеста и интеграция. 4 локальная схема и тесты. 5 классификация исходных FAIL, TS/build. 6 порядок релиза и отката. Production исключён.
B23.2 • Production Live f23858131575b8db4391c6b33ad274907801e103, штатный запуск 52002117070 26.12 20:10:59 UTC. Ответ Render записал 2 обновления из 2 запросов, ошибок 0. Начисления и схема БД без изменений.
B23.2 • Готово локально. Статус невыхода отделён от недоступности, предварительный бонус по исходному снимку, подтверждённые выплаты и 0 без прочерков. 5 тестов, TS/build, Chromium 1360/390, read-only проверка Mbaye и Onana. Скриншоты b232-*.png в артефактах. Production не изменён.
B23.2 • ТЗ владельца в чате. integration/bonus-2.0-b9, fbc587b. 1 изучено: прочерки — множитель и итоговая выплата. 2 в работе: признаки участия и пояснения, чтение оригинального enabled-снимка и предварительный расчёт. 3 ART-9, стабильная высота. 4 целевые тесты, TS/build, скриншоты, SHA. Без production-изменений.
B23 • Личный вклад проверен 26.12 19:49 UTC. Render Live fbc587b62ff0e89adfa9b09b8d5ed01eef9113bf, запуск 51999526648, 1 HTTP, 30 выступлений в FT. Маршрут и SSR реальных составов: Mbaye 24 мин / 7,0 / предварительный ×1, Onana «Привязка футболиста не подтверждена». Начислений 0, правила 6/24 не изменены. TS и build прошли.
B23 • Проверка личного вклада Aston Villa — Leeds. 1 причины установлены: окно 5 ч исключило FT до выпуска, Mbaye LS и данные подтверждены, Onana без выхода и пары SA/LS. 2 в работе ограниченная догрузка FT и корректная подпись статуса. 3 целевой PostgreSQL/UI и проверка Render.
B23 • Production 26.12.2026 19:35 UTC. Render Live fa1f89816040e872cc0d455a999cc02892bbbcc2, штатный запуск 51997990642 завершил B23 успешно. Миграция и RLS подтверждены. Суточная блокировка снята, в БД 10015 за 24 ч при 150/мин. 2 FT, 63 выступления, 0 проводок. LIVE→FT пройден изолированно. В окне выпуска 0 LIVE в игровом охвате, следующий старт в 20:00 UTC. Режим начислений B13 не менялся.
B23 • Готово локально. TS, build, PostgreSQL, 10001-я резервация, минутная защита, браузерный polling и скриншоты прошли. 3 реальных запроса зафиксированы, 42P10 исправлен. Целевой GitHub cron 5 мин. Production-миграция, push и deploy ожидают разрешения. Отчёт B23_LIVE_IMPACT.md.
B23 • Реальные 3 HTTP: LIVE без индивидуальных данных, FT Астон Вилла — Лидс 30/28 рейтингов. Причины 42P10 B22 и потеря Flashscore ID при Live Sync исправлены. Владелец отменил лимит 10000/сутки, учёт и 150/мин сохранены. B23_LIVE_IMPACT.md содержит внедрение. Матрица: данные и код проверяются, публикация ожидает разрешения.
B23 • ТЗ во вложении d971a0ca-59e2-45db-9517-6533b5d04b9c. integration/bonus-2.0-b9, 7b679b0. 1 аудит и реальный ответ в работе. 2 отдельный LIVE/FT сбор. 3 polling 20 с согласован. 4 приёмка и скриншоты. 5 локальный SHA и внедрение. Production, push и deploy запрещены.
B18 • Production 85b9979b51701c72f82355781ec4c5ce9fe120d6, защищённый observe 51643682111 success 24.12.2026 18:27 UTC. FIC +31. 171/173, 5337 снимков, 358/519, осталось 161. Shadow. Legacy 211/3830, дублей 0. 0 стабильных, 176 ждут вторую проверку 25.12 с 06:09 UTC, 89 без достаточных данных. 186 без исходного enabled-снимка. NO-GO. Далее сверить плановые подтверждения, 2 TRC и подлинные исходные снимки. Порядок B18 в docs/bonus-2.0/B13_RELEASE.md.
B18 • ТЗ C:/Users/shahm/.codex/attachments/c3b9c653-d1be-44f0-b70f-3ebe1297414d/Вставленный текст.txt. audit_bonus_2_0_b9 integration/bonus-2.0-b9 77ac284. 1 данные 355/519, 170/173, 176 ждут 25.12 с 06:09 UTC. 2 форма, история, отчёты и скаутинг в работе. 3 Команда недели. 4 архив, рейтинги, защиты наград. 5 TS, build и реальный сценарий. 6 выпуск shadow и откат. Начисления запрещены.
B17 • Исправлено без деплоя. GitHub BONUS2_RENDER_ORIGIN → https://football-race-k11z.onrender.com (srv-dcmiijeq1p3s73ddu5tg). Единственный контроль 51618741187 success, 15:52 UTC. Shadow 236/519, 166/173, 4906 снимков (+157), paid=0. Observe true, cron выплат false, очередь сохранена. Дальше штатное расписание.
B16 • 24.12.2026 12:55 UTC. БЛОКЕР Render Free Monthly Quota Exceeded, HTTP 503. Версия d578dfb опубликована. 161/173, 4749 снимков, 176 первых наблюдений, 0 выплат. Резерв 231/519 использован. GitHub observe активен, автоматические выплаты выключены, Legacy сохранён. После восстановления проверить 11 новых, 1 TRC, 96 parser_refresh, реальные вторые наблюдения. См. docs/bonus-2.0/B16_FINAL_PRODUCTION_REPORT.md.
## Текущая итерация B16 • audit_bonus_2_0_b9 • integration/bonus-2.0-b9 • ed8b2df
ТЗ docs/bonus-2.0/B16_SPEC.md. 1–4 проверено локально, 5–9 реализовано частично, 10 доступность медиа, 11 разрешено до 519, 12 сборка и целевые проверки прошли, 13 опубликован shadow, 14–16 ограничения и результаты в отчёте.
## B14 • NO-GO. См. docs/bonus-2.0/B14_RELEASE.md. Проба запущена, не повторять. До любых вызовов сверить журнал и процесс.

## B13 • [Порядок выпуска](docs/bonus-2.0/B13_RELEASE.md) • GitHub Actions → Render → Supabase. B12 Vercel отменён. Без разрешения не запускать внешний API, публикацию или запись в production.

## B13 • ТЗ чата и прогресс в docs/WORKING_STATE.md. Render, Supabase, GitHub. B12-инструкция Vercel отменена.

## B12 • ТЗ и прогресс в docs/WORKING_STATE.md, выпуск в docs/bonus-2.0/B12_RELEASE.md

## B11 • [ТЗ и состояние](docs/bonus-2.0/WORKING_STATE_BONUS_2_0.md) • [Итог B11](docs/bonus-2.0/B11_RELEASE.md). Исчерпано 24/24 запросов, новых не делать. Импорт 66 выполнен локально. Production запрещён.

## B10 • [ТЗ и состояние](docs/bonus-2.0/WORKING_STATE_BONUS_2_0.md) · [Передача](docs/bonus-2.0/HANDOFF_BONUS_2_0.md) [Приёмка B10 и ограничения выпуска](docs/bonus-2.0/B10_RELEASE.md).

## B9 — [ТЗ и текущее состояние](/docs/bonus-2.0/WORKING_STATE_BONUS_2_0.md) • [журнал](/docs/bonus-2.0/B9_ITERATION_JOURNAL.md)
﻿## HOTFIX 047.8 — Winter 8/8 reward recovery (2026-12-23)

- База: `origin/frontend-finish` @ `f5d96b2` (prod HEAD). Ветка: `hotfix/0478-winter-reward-recovery`. Worktree: `E:\topprojects\football\tmp\worktrees\hotfix-0478-winter-reward-recovery`.
- Симптом: игрок Захар прошёл 8/8 зимних испытаний, получил достижение/финальную сцену/новогоднюю ауру, но не получил сундук Санты (и соответственно не мог получить бонус персонализации первого подарка Санты, который выдаётся при открытии этого сундука).
- Первопричина (код, подтверждено): HOTFIX 047.6. `finalizeWonAttemptAtomically()` вставляет `winter_trial_wins` в CTE и затем вызывает `creditVerifiedTrialWin()`. `creditVerifiedTrialWin()` выдавал Santa foundation только когда сам вставил win row (`isNewWinTransition`). На атомарном пути win row уже вставлен CTE => аура/прогресс записаны, Santa foundation/chest пропущены. `reconcileWinterTrialProgress()` сундук Санты не восстанавливал.
- Фикс (системный, идемпотентный): `creditVerifiedTrialWin()` выдаёт/доделывает Santa foundation при любой подтверждённой выигранной попытке и `progress>=8`. Добавлен `ensureSecretHunterSantaReward()`; `reconcileWinterTrialProgress()` тоже доделывает Santa для 8/8. `getMyWinterTrialProgressAction()` делает self-heal при 8/8 + pending/missing Santa.
- Затронутые: все игроки с 8/8, у которых win был зафиксирован атомарным путём 047.6 и foundation/chest не созданы (а также случаи с foundation без chest_id). Фактический prod-аудит не выполнен (нет доступа к production DB).
- Recovery (подготовлено, НЕ запускалось): после деплоя self-heal сработает при открытии прогресса/заходе в испытание. Для массового восстановления: `scripts/recover-winter-8of8-rewards.ts --dry-run` затем `--apply` (только с разрешения владельца, idempotent, без дублей).
- Read-only SQL для владельца (prod DB):
  ```sql
  with win_counts as (
    select profile_id, count(distinct trial_id)::int as wins
    from public.winter_trial_wins group by profile_id having count(distinct trial_id) >= 8
  ), santa as (
    select f.profile_id, f.chest_id, c.status as chest_status
    from public.new_year_campaign_foundations f
    left join public.triumph_chests c on c.id=f.chest_id
    where f.campaign_id='ny2027' and f.foundation_key='secret_hunter'
  )
  select w.profile_id, p.nickname, w.wins, s.chest_id, s.chest_status
  from win_counts w
  left join public.profiles p on p.id=w.profile_id
  left join santa s on s.profile_id=w.profile_id
  where s.chest_id is null
  order by w.wins desc, p.nickname;
  ```
- Проверки: vitest target PASS (3 passed, 2 skipped integration-no-PG); `tsc --noEmit` PASS; `npm run build` PASS. Полная регрессия не запускалась.
- Ограничение: production БД не изменялась, push/deploy не выполнялись.
- Перенос в B12: обязательно перенести этот hotfix в Competitive Balance 2.0 checkpoint B12 до выпуска B12.

## HOTFIX 047.7 — Lineup eligibility for domestic cup club matches (2026-12-23)

- База: origin/frontend-finish @ 6e0cff62 (release 047.6). Ветка: hotfix/0477-lineup-eligibility. Worktree: E:\topprojects\football\tmp\worktrees\hotfix-0477-lineup-eligibility.
- Баг: матч Кубка Турции «Галатасарай — Muş Sport Klübü» (23.12, 20:30 МСК) виден в прогнозах, но отсутствует в составах у владельца клубной карточки Галатасарая.
- Первопричина: на production HEAD внутренние кубки (включая TRC) не входят в известные клубные соревнования для допуска составов; canLineupCardPlayMatch отвергает клубную карточку, а pp/(game)/lineups/page.tsx скрывает матч при отсутствии допустимых карточек. Дополнительно закрыт риск для матчей с неизвестным не-национальным кодом (ручная привязка/нестандартный код): клубная карточка допускается только при реальном совпадении клуба.
- Фикс (компактный, системный): добавлены domestic cups в lib/data/club-phase.ts (FAC/EFL/CDR/CI/DFB/CDF/TRC); защитный club-name fallback для ненародных матчей в lib/game/lineup-eligibility.ts; безопасный допуск unknown opponent для tracked-club match в lib/repo/sync.ts; целевой тест 	ests/unit/lineup-eligibility.test.ts.
- Проверки: vitest target 8/8 PASS; targeted regression 3 files/12 tests PASS; 	sc --noEmit PASS; 
pm run build PASS. Prod SQL не проверялся (нет доступа). Push/deploy НЕ выполнялись.
- Перенос в B12: обязательно cherry-pick/перенести этот hotfix в Competitive Balance 2.0 checkpoint B12 до релиза B12, иначе регресс вернётся.
- Следующий шаг (после разрешения владельца): push ветки в GitHub, ручной deploy Render, smoke на матче Кубка Турции + проверка что прогнозы/начисления не изменились.

## HOTFIX 047.3 (FINAL RELEASE GO)

- База: `origin/frontend-finish` @ `2959e5d`. Ветка: `hotfix/047.3-match-prediction-sync`.
- Финальные коммиты hotfix: `e0efe3c`, `95f0f93` + финальный commit публикации (см. git log).
- Первопричина: fuzzy dedup sync ошибочно склеивал матчи по общему токену/substring; fixtures/live имели разные advisory-lock ключи.
- Фикс: only both-sides exact/substring, squad-marker guard (B/II/U21/Castilla/Jong/2/резерв/дубль), общий advisory lock на одной зарезервированной DB-сессии (`pg_try_advisory_lock`/unlock+release в finally), безопасный refresh/generate вопросов, tie-breaker `kickoff_utc,id`.
- Prod read-only аудит (без записи): 3 подтверждённых повреждённых вопроса / 2 закрытых матчдэя / 19 ответов / 9 `prediction_hit` (90 очков) / 26 dice записей матчдэев. ID в `docs/BUG_REGISTER.md` и `docs/EVIDENCE_INDEX.md`.
- Решение владельца: исторические награды сохранить; SQL-ремедиацию НЕ выполнять; пересчёт/списание/отзыв/смена позиций запрещены.
- Проверки: tsc PASS; vitest match-identity 17/17 PASS; vitest unit 841 PASS / 2 FAIL pre-existing (`triumph-cinema-static-assets` hash); `npm run build` PASS.
- Публикация: разрешён fast-forward push в `frontend-finish` (force push запрещён). Auto-Deploy Render OFF, ручной deploy владельцем.
- **ВАЖНО:** e843362 задеплоен владельцем, но содержит P0 (`sql.begin is not a function` на postgres.js 3.4.9 reserved connection) => sync на Render может падать. Нужен срочный фикс-коммит + redeploy.
- После deploy фикса: проверить live SHA, GitHub Actions URL нового Render, отсутствие второго cron-контура. Первый smoke — контролируемый sync fixtures/live БЕЗ auto-close matchdays. Проверить заголовки/вопросы/варианты/порядок/live-статистику/сохранность ответов/отсутствие cross-match повреждений. Затем восстановить штатный Sync cron (включая close-matchday).

# HANDOFF

## HOTFIX 047.3 — P0 Match & Prediction Synchronization (2026-12-20)

- Ветка/копия: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\hotfix_047_3` (`hotfix/047.3-match-prediction-sync`, base `2959e5d` origin/frontend-finish).
- Первопричина: `lib/repo/sync.ts` fuzzy-dedup допускал одно-стороннее совпадение имени (shared token типа `madrid`) и мог привязать входящий матч к чужому canonical матчу; далее перезаписывал canonical match row и/или обновлял question prompt/options именами входящего матча. Это даёт рассинхрон header/options vs prompt.
- Исправление (минимальное): fuzzy требует совпадения обеих сторон + score>=22; refresh/generate вопросов использует имена фактической целевой строки (не перезаписывает protected canonical чужими именами); добавлен стабильный tie-breaker `ORDER BY kickoff_utc, id`.
- Проверки: `tsc --noEmit` PASS; `vitest unit` 841 PASS / 2 FAIL pre-existing (`triumph-cinema-static-assets` hash); `next build` PASS. Локальное воспроизведение root cause: old fuzzy match=true (0+1, total=12), new blocked.
- Не сделано (ограничения): push/deploy; изменения prod DB; read-only prod SQL аудит (нет доступа). Нужен owner decision на SQL-аудит/ремедиацию повреждённых данных и проверку дублей cron после переноса Render.
- Риск начислений: при повреждённой связке вопрос может отображаться под чужим матчем, но ответы хранятся по `question_id` (не по match header). До ремедиации данных возможна путаница пользователя; автоначисление/закрытие не менялось этим hotfix.




## 04.6.1-03 server v2 — прогресс (2026-12-18)

- Активные ТЗ: `docs/winter-capital/FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md` + `docs/winter-capital/FOOTBALLRACE_0461_03_OPENCODE_REWARD_DETAILS.md`.
- База/ветка: `codex/winter-final`, HEAD на старте 03 = `6a4b415d1fba71cd8ad4337ca0b2ea89370db11f` (tree `f6a523e7`). 04.6.1-01 base = `31f1a4f`.
- PG 55459 восстановлен user-authorized (`pg_ctl start`, cluster `E:\topprojects\FootballRace-Handoff\final-review\pg`, PG 18.6). 5432/owner stand 32396 не трогались.

### Сделано (код)
- P1: discovery возвращает non-spoiler условие доступа (без утечки правил/ID). 4 UI-обработчика пасхалок показывают server error.message (только error-wiring, без художественных изменений; diff +9/-7).
- K1 scout draft: pending санитизируется (optionKey only), confirm принимает `pickOptionKeys` + legacy `pickCardIds`, server-side валидация по offer, `receipt.details.pickedCards/collection`; open/getResult возвращают pending для pending_choice (F5 resume read-only); open возвращает `santaBonus` additive.
- Reward details (дополнение ТЗ): `lib/game/triumph-chest-details.ts` + `options[].publicContents/publicDetails` (version `triumph-reward-details-v1`, 6x4). Таблица: `docs/winter-capital/REWARD_DETAILS_6x4_TABLE.md`.
- CONTRACT_DELTA: `docs/winter-capital/CONTRACT_DELTA_STAGE_04_6_1_03.md` (разделы 1-6).
- Export-copy адаптер (FootballRace_Visual_Workspace, без визуальных компонентов): `snapshot.ts` (wood/routeVersion/winterBoard 81..160/equipment revision shape), `triumph-mock.ts` (pending sanitize/contentResults/real-shaped individuality id/optionKey).

### Проверки (факт)
- `npx tsc --noEmit -p tsconfig.json` — PASS.
- `npx vitest run tests/unit/triumph-reward-details.test.ts --reporter=verbose` — PASS (28/28).
- `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_s0432_fix1 npx vitest run tests/integration/triumph-chests.postgres.test.ts --reporter=verbose` — PASS (1/1).
- SQL evidence (acceptance DB 55459): active season large-season-v1; eligible pos=83 player => eligible=true, dry-run insert+rollback PASS; chapter1 pos=10 => position restriction (ожидаемо).

### Патч для Шмакадека
- `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_04_6_1_03_server_patch_cumulative.zip`
- SHA256: `bdcd8c83c4f2837e4164f69d52dd128b146141e9a4d60f6451bacd1b4d1576d7` (53158 B).

### Не подтверждено / осталось (до полного закрытия 03 v2)
- P0: изолированный Next build/stand на свободном порту + браузерные smoke 200/CSS/JS не поднимались в этой итерации.
- P1: browser-доказательство на изолированном стенде по обычному маршруту не выполнено (есть DB/код доказательство).
- A0/A1/C1/B2: реальные PG+browser сценарии (I->IV, santa A/B, 23/24->24/24, mystery pending embedded pack, draft IV 5/2, F5/reload, две вкладки, synthetic profiles) не закрыты.
- K3: cumulative ZIP передан; отдельный main-repo-only patch-list по формату K3 можно дополнить при коммите.
- И1/визуальная интеграция/художественная приёмка — не выполнялись.

## Актуальный этап

- **04.6.1-03 (серверная часть, v2) — В РАБОТЕ:** `docs/winter-capital/FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md` (источник: `E:\topprojects\FootballRace-Handoff\final-review\FOOTBALLRACE_04_6_1_03_OPENCODE_SERVER_v2.md`). Исторический Stage 03 не возобновлять. Граница: К0–К3, П0–П1, A0–A1, С1, Б2; И1 не начинать.
- **04.6.1-01 (подготовка изолированной среды для визуального разработчика) — промежуточно принято:** `docs/winter-capital/FOOTBALLRACE_04_6_1_01_OPENCODE_WORKSPACE.md`. Audit-fix патч передан Шмакадеку.
- Визуальные правки по предыдущему ТЗ приостановлены; прогресс Stage 04.6 сохранён.
- База (зафиксирована для задания 03): `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tree `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`, tag `stage04.6.1-01-base`). Фактический HEAD на старте 04.6.1-03: `6a4b415d1fba71cd8ad4337ca0b2ea89370db11f`.
- Передача (ZIP, пересобран): `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace.zip` (660680357 B, SHA256 `fec41dbed1cafe4e6e55848f075f07cbadd162212b6b343e93d733f05a2d0b50`).
- Части (<=300 МБ, восстановление без потери качества): part001 304087040 `d983813f941b22fcaabc3fc71d54162c1c8307ea3578b0ef5335b393fe8a9602`, part002 304087040 `9349ce9de74d16ba744153a7b57ad670728ffbab0f0e2adbd4c2127568d46fc1`, part003 52506277 `e1a2c4651cee1985acf715f12a4f4db6a24cca75f6632be46f392dd08b5f24b6`. Хеши: `SHA256SUMS.txt`. Команды восстановления Linux/Windows: `README_RU.md` (рядом с архивом).
- Рядом с архивом для аудита координатором: `README_RU.md`, `SCENARIOS.md`, `ASSET_INDEX.md`, `MISSING_MATERIALS.md`, `OWNERSHIP.md`, `CONTRACTS.md`.
- Запуск восстановленной копии (после `npm ci`): `npm run visual:start -- --scenario <name> --port 32397` (loopback). Сценарии S4 покрыты (4 уровня, 6 превращений, 6 наград, 80→81/отложенное открытие, Санта A/B+бонус+8/8, 8 пасхалок, задержка/ошибка ответа, history/pending-draft) — см. `SCENARIOS.md`.
- Проверки: `npm ci` PASS на восстановленной копии (Windows). Smoke из восстановленного архива: `node visual-workspace/start.mjs --scenario chest-iv-upgrade --port 32399` -> HTTP 200 `/` (198255 bytes), маркер Visual Workspace присутствует. Статическая Linux-совместимость (импорты/пути/регистр) проверена; фактический Linux-run НЕ выполнялся (ограничение зафиксировано).
- Предыдущий этап (контекст): Stage 04.6 C2 integration — `docs/winter-capital/FOOTBALLRACE_STAGE_04_6_OPENCODE.md` (база `930472b`).

## Что сделано

- Пакет C2 из `FOOTBALLRACE_STAGE04_TRIUMPH_CHESTS_PHASE_C2.zip` (SHA-256 `8362022b...34f5`) интегрирован в `public/triumph-cinema/` (runtime-ресурсы + лицензия Three.js; удалены docs/QA/demo/tests/служебные; оригинальный архив не менялся).
- Добавлен `public/triumph-cinema/cinema/index.app.js` (браузерный вход; оригинал `index.js` сохранён). В public-копии исправлены bare-импорты three у 3 vendor-файлов (GLTFLoader/BufferGeometryUtils/SkeletonUtils) и восстановлен `three.core.js` (требуемая пара с three.module.js). В public нет дублирующей второй копии Three.
- `components/winter-chests/TriumphChestCinema.tsx` — C2 обёртка (динамический импорт public-модуля, open/skip/close/replay/mute/volume, fallback/continue).
- `components/winter-chests/TriumphChestChoicePanel.tsx` — UI выбора 1 из 6 наград (описания, доступность/причина, выбор коллекции, подтверждение, драфт/кейс).
- `components/new-year/SantaGiftCollection.tsx` — реальный поток в коллекции: открытие/возобновление/история/повтор сцены (replay) + выбор награды/квитанция; награда только через server actions.
- `components/map/PromotionReward.tsx` — повышение на карте переведено на triumph-chest flow при `WINTER_TRIUMPH_CHESTS_ENABLED=true` (ensure+open -> C2 -> выбор 6 наград), fallback на старый racer_pack при выключенном флаге.
- `lib/actions/triumph-chests.ts` — добавлен `ensureAndOpenPromotionTriumphChestAction`.
- `lib/game/triumph-chests.ts` — `TriumphChestPublicView` расширен `levelEarned/levelFinal/upgraded` (server state).
- `app/(game)/layout.tsx` + `components/map/GameHud.tsx` — проброс `triumphChestsEnabled`.

## Рабочий изолированный игровой стенд (локально)

- App: http://127.0.0.1:32396 (Next dev, acceptance DB + local auth contour).
- Auth contour (stage03): GoTrue 127.0.0.1:32391, gateway http://127.0.0.1:32390, vars `E:\topprojects\FootballRace-Handoff\final-review\stage03-auth-vars.json`.
- Acceptance DB: `postgresql://postgres@127.0.0.1:55459/footballrace_stage046_acceptance` (41 миграция). Не regression DB.
- C2 demo (пакет): http://127.0.0.1:8764/demo/.

## Синтетические аккаунты (пароль у всех одинаковый)

Пароль: `Stage046!LocalTest#2026`

| Аккаунт | Назначение |
|---|---|
| promo-map@example.test | Повышение на карте (chapter 2, promotion-offer), сундук через карту |
| chest-lvl1@example.test | Доступный сундук I (promotion) |
| chest-lvl2@example.test | Доступный сундук II (promotion) |
| chest-lvl3@example.test | Доступный сундук III (promotion) |
| chest-lvl4@example.test | Доступный сундук IV (promotion) |
| upgrade-1-4@example.test | Неожиданное повышение I -> IV (achievement_threshold, доступен) |
| santa-gift@example.test | Подарок Деда Мороза (santa_gift, II, доступен) |
| history-replay@example.test | Завершённый сундук (racer_pack) — история/повтор сцены без повторной выдачи |
| draft4@example.test | Сундук IV в pending_choice/scout_draft — возобновление незавершённого драфта |
| cosmetics@example.test | Косметика разных редкостей (real winter cosmetic grants) |
| stage046-admin@example.test | Админ (служебный) |

## Проверки (факт)

- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- Unit: `vitest` triumph-chests config/random/queue — PASS (3 files, 14 tests).
- PG (WINTER_CAPITAL_TEST_DB=regression 55459): `triumph-chests.postgres`, `triumph-chest-queue.postgres`, `triumph-achievements.postgres`, `triumph-chests-issuance.postgres`, `triumph-full-team.postgres` — PASS (5 files, 8 tests).
- Playwright (msedge headless, реальный UI): login `chest-lvl1@example.test` -> `/collection` -> «Открыть сундук» -> C2-диалог -> «Открыть сундук» в сцене -> «Пропустить» -> панель выбора «1 из 6» + «Подтвердить выбор» + 6 кнопок выбора видны. Скриншоты `%TEMP%\s046_*.png`.

## Ограничения / не подтверждено ручной приёмкой

- Ручной проход владельцем не выполнен. Авто-smoke подтвердил базовый путь (login->collection->open->cinema->skip->choice).
- Не подтверждено вручную end-to-end: все 4 уровня отдельно, все 6 прямых повышений, Santa через коллекцию, X (закрыть с сохранением права) vs skip, F5/reopen/pending, выбор каждого из 6 семейств до финальной выдачи, экипировка косметики в гардеробе после получения.
- Promotion map-flow переведён на triumph chest кодом, но ручная browser-приёмка promo-map аккаунта не выполнялась.
- C2 import fix выполнен в public-копии (архив не менялся).
- Production/5432/реальные данные/`.env`/секреты не трогались. Push/deploy не выполнялись.

## 04.6.1-01 audit-fix (2026-12-17)

- По ревизии Шмакадека (`FOOTBALLRACE_04_6_1_INITIAL_VISUAL_AUDIT/OPENCODE_REQUESTS.md`) подготовлен **маленький ZIP-патч** поверх уже переданной export-копии (полный 630MB архив не пересобирался).
- Патч: `E:	opprojects\FootballRace-Handoff
inal-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace_patch_04_6_1_01_auditfix.zip` (166703 B, SHA256 `1c2dd21f7bec8b1445dca32c31f40e20b1c4f5f7d43ac92bd40e5bbe59e9d278`).
- В патче: фикс mock контрактов (open/select/confirm/result/pending/options/receipt), `pending.options[].playerName/cardId`, детерминированные receipts 6 наград, `winterBoard` chapter 2 + 8 events + `isPlayer`, чистая кодировка сценариев/доков, корректный `SHA256SUMS.txt` без self. Визуальные компоненты (GameHud и др.) не включены.
- Причина 9 SHA-256 расхождений: manifest включал сам себя и не был пересчитан после 8 правок export-copy.
- Проверка: tsc после применения патча (без новых ошибок в зоне патча) + smoke `upgrade-1-4` HTTP 200.
- Задание 03 (серверная часть) не начато; интеграцию И1 не начинать.

## 04.6.1-05 · текущая контрольная точка

- 05.0: проверены архив задания, три части и 3151 файл. Источник ef306e3 / 89159b6 (BASE.json); локальный снимок экспортных байтов 7d7710f / 0746ec47. Чистый эталон оставлен отдельно.
- Linux: Node 24.24.0, npm 11.21.3, Next.js 15.5.29. Исходные typecheck, build и 691 тест / 24 пропуска прошли. Сборку с .next в отдельном временном каталоге запускать с NODE_PATH до исходных зависимостей.
- 05.0/A: PostgreSQL 17.12 и GoTrue 2.200.0 подняты на loopback, 41 миграция применена, синтетический seed прошёл; password grant HTTP 200. Не Windows и не 5432.
- Перенос: WINTER_LEAGUE проверен и наложен один раз с учётом CRLF; legacy mock и обычный opener не переносились.
- A04/A05: подтверждённая проекция первого подарка и полного драфта, 24 канонических названия, тест PG драфта и Санты 4/4 на отдельной БД. Браузерную выдачу перепроверить отдельно.
- B08: невалидный кэш статистики уступает чтению БД; NaN/Infinity и число верных выше общего не выводятся, 0% сохраняется при наличии ответов.
- Следом: сборка кандидата, авторизованный браузер, A08 и визуальная регрессия. И1, 04.7 и production не начинались.

### Контрольная точка после Linux QA

- В изолированной связке PG 17.12 / GoTrue 2.200.0 / PostgREST 16.8: штатная форма входа; I→IV с постером, 6 эмблем → Подробнее → конкретный предмет → экипировка → история после F5. Квитанция и активный слот token-03, revision 2.
- Найдена причина 404 в исходном FullDev: два runtime-файла внутри vendor/three/build не вошли в экспорт. Восстановлены точные байты C.2, оба HTTP 200 и сверены SHA-256. Модели и PackOpenReveal не изменены.
- A06: сервер возвращает текущие доступные коллекции вложенного пака, включая восстановление pending. А07: discovery проверяет активного участника. PG проверяет 8 idempotent discoveries отдельно от браузера.
- 711 тестов без БД, 24 пропущено; дополнительно 8 PG в пяти целевых файлах. Отклонения от старых PG-прогонов объяснены: ошибочное ожидание FORBIDDEN до зимней главы и глобально включённая механика Второго шанса в тесте обычного броска.
- B: 8 экранов на 1895×941 и 390×844, «Составы»/«Участники» также 1920×1080 и 1366×768; штатное сохранение трёх слотов на синтетическом матче.
- A08 OPEN: 6 исследовательских SwiftShader замеров I→IV показали 3.42–6.15 с длиннейшего разрыва. Испытана и отброшена неподтверждённая оптимизация разделением кадров; задержку не считаем исправленной. Физический GPU, звук и длительная сессия требуют отдельной проверки.
- Ближайшие незакрытые: непрерывная без постера игровая запись I→IV, оба маршрута, все варианты превращений на полном стенде, бонусные границы Санты и все восемь браузерных испытаний.

## 04.6.1 F4.2
Для настольной приёмки используй OPENCODE_HANDOFF.md из поставки. Основа исключительно замороженная **F4.1 RC**, а не промежуточный F4.1. Облачные тесты не заменяют измерения на GTX 1050 Ti. Неподтверждённый код ошибки броска владельца нельзя определять по общему UI-сообщению; приложи серверный код и контрольные значения по обезличенному профилю.
Локальный проверенный build gm_SyEhvxJHUCCD701pRE; автоматическая регрессия 879/879, typecheck и production build PASS. Новых миграций нет.
Браузерный повтор броска на точном билде подтверждён: первое действие нативное, повтор после F5 через штатный DOM-обработчик, один коммит. Не смешивать с отдельным фактическим 80→81 в PostgreSQL или с неизвестным кодом отказа на машине владельца.

## 04.6.1 F4.3
Работы только в отдельной копии на базе финальной F4.2. Входные хеши, чек-лист, индекс доказательств и журнал в docs/f43; точные флаги, миграции и границы приёмки будут в итоговой поставке.
- Для проверок достижений использовать одноразового участника с серверным грантом и две вкладки; само уведомление не выдаёт награды. Правый док по умолчанию закрыт; «Снаряжение» разворачивает прежние действия.
- Новая миграция 0044, флаги WINTER_PASS_ENABLED и WINTER_PASS_START_DATE; не активировать в production. Настольный порядок проверки и ограничения в OPENCODE_HANDOFF и BACKLOG поставки.
- Контрольный build HXtQzi6y1fNoU1pvyyBAw, 888/888. Пакет от точной F4.2. Старые GLB и обычный opener неизменны; включать зимний пропуск только в своём тестовом контуре.

## F4.3.1
Точка применения — точная F4.3, SHA-256 исходного ZIP указан в [журнале](docs/f431/ITERATION_LOG.md). Работать только на изолированной копии с синтетическими аккаунтами. Не разворачивать на production.
Для OpenCode в архиве: единый патч с двусторонней сверкой SHA-256, инструкция Windows-приёмки, SQL-диагностика видимости журнала и доказательства. Сохранены неизменные SQL-правила выдачи, календарь и одобренное управление Склада.


