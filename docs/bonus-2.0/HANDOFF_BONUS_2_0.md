## B9.3 • вариант C реализован
[Статус](WORKING_STATE_BONUS_2_0.md) · [Ограничения SStats](B7_1_SSTATS_O_B2_004_QUESTIONS.md). Критерии утверждены, публикация недели и включение API не разрешены. Автоматического выпуска нет. Полное покрытие пока моделируется лишь в демонстрации.

## B9.2 • ручная сверка
[Автономный HTML](bonus2_manual_review_b8.html) · [146 предложений CSV](B9_2_BATCH_PROPOSALS.csv) · [Методика и проверки](EVIDENCE_INDEX_BONUS_2_0.md).

Открыть HTML локально, выбрать «Следующий шаг». 146 предложений, 83 на ручную сверку, 26 требуют дополнительных данных. Статусы candidate/unmatched остались исходными. В CSV поле решения пустое. Решения в браузере отделены от старых записей без ID. Экспортировать после проверки. Импорта в приложение нет.
Обновление из корня B9 — позвать Python с scripts/bonus2/refresh_identity_review.py. По умолчанию реестры берутся из ../audit_bonus_2_0/data/bonus2/out, путь можно передать первым аргументом. Кэш и HTML-шаблон берутся из рабочей копии B9. Старый пакет B7.1 используется для состава очереди, не как источник идентификаторов.

## B9.1 • техническая проверка
[Состояние](WORKING_STATE_BONUS_2_0.md) · [Проверки](EVIDENCE_INDEX_BONUS_2_0.md) · [Зимний выпуск](BUG_REGISTER_BONUS_2_0.md) · [Ручная проверка 255](bonus2_manual_review_b8.html) · [Критерии недели A–D](B8_TOW_CRITERIA_OPTIONS_REPORT.md) · [Действия по SSTATS](B7_1_SSTATS_O_B2_004_QUESTIONS.md)

Автоматический запуск пока невозможен. evaluateSlot формирует пакет из сопоставленных данных, applyBonus2Package требует изолированную локальную БД с маркером. В рабочем процессе вызовов нет. applyAccrualIntent даже в разрешающем режиме возвращает integration_not_wired_in_b3_1. До выпуска нужны подтверждённые сопоставления и финальность, контроль поздних исправлений, передача исходного снимка и проверенной активности, полная история подтверждённых слотов с границей активации и учётом незавершённых матчей для серий. Переключение флага само по себе не запускает начисления. Защиты не снимать.

B75 при запуске PostgreSQL сообщил об отсутствии pg_notify. Старый кластер не восстанавливали. Для повторного запуска стенда после восстановления нужна сборка с конфигурацией B75, текущая проверочная сборка выполнена без его параметров.

## B9 • локальный просмотр, релиз заблокирован
[Состояние и ТЗ](WORKING_STATE_BONUS_2_0.md) · [Журнал](B9_ITERATION_JOURNAL.md) · [Проверки и снимки](EVIDENCE_INDEX_BONUS_2_0.md) · [Дефекты](BUG_REGISTER_BONUS_2_0.md)

Ветка integration/bonus-2.0-b9, резерв OpenCode d61221a. Вход http://127.0.0.1:32518/login, реквизиты в ../../B75_STAND/README_B75_STAND.md относительно корня рабочей копии. Для перезапуска приложения при работающих сервисах — scripts/bonus2/b9-stand.ps1. Используется локальная ссылка node_modules на зависимости соседней audit_bonus_2_0. Для проверки протокола открыть /matches?tab=overview&match=b8310000-0000-4000-8000-000000000401 и выбрать игрока.

Дальше подтвердить права и контракт SSTATS, источник сопоставленных статистик и критерии недели. Вызов evaluateSlot + applyBonus2Package проверен из локального сценария. Автоматический источник отсутствует. Старым тестовым пакетам с произвольным ключом компенсации потребуется привязка card_bonus:<UUID слота> и исходный день. Не запускать старые сценарии как рабочую выдачу. Проверить доставку новых событий, включение всех пяти серий и компенсацию дистанции на актуальном снимке до допуска. Проверить конфликт иллюстрации с Шмакадеком.

План выпуска после разрешения — сверить актуальную боевую ветку и схему, резерв БД и флагов, прогон на изолированной копии, приёмка владельца, отдельное разрешение на выпуск и контроль балансов. Откат — остановить новые начисления, вернуть зафиксированную до выпуска сборку и настройки, сверить события по слотам и снимкам до возобновления. Сохранить журнал операций, не списывать очки автоматически и не включать старый путь для обработанных слотов.

## B9 — [ТЗ и текущее состояние](/docs/bonus-2.0/WORKING_STATE_BONUS_2_0.md) • [журнал](/docs/bonus-2.0/B9_ITERATION_JOURNAL.md)

# HANDOFF_BONUS_2_0 — B8.3.1

## Текущее состояние
- Итерация: B8.3.1 CONTINUE (не принята, продолжается).
- Worktree: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\audit_bonus_2_0` (ветка `audit/bonus-2.0`).
- Последний кодовый checkpoint: `e2195ae`.
- Стенд: `http://127.0.0.1:32518` (prod, перезапущен), логин `b75test@local.test` / `B75-Test-12345!`. Локальная БД: `postgresql://postgres@127.0.0.1:55464/b7_5_stand`. GoTrue/PostgREST/gateway на 32591/32593/32590.
- Эталон ART-7.5: `C:\Users\shahm\AppData\Local\Temp\opencode\ART8_EXTRACTED\04_ANALYTICS_AND_MATCH_CENTER\FOOTBALLRACE_ART-7.5_ФИНАЛ.html`.

## Что сделано
- Экран 8 (Команда недели) перенесён на ART-7.5 React-разметку (`fr-team/t-*`) с реальными данными.
- Подключены `art75-leaders.css` и `art75-team.css` в `app/(game)/layout.tsx`.
- Build/typecheck PASS. Smoke: ToW DOM содержит `.fr-team`.

## Что осталось (обязательно)
1. Исправить CSS-пайплайн для form/match: parse5/cheerio + PostCSS, без ручной резки; использовать `Исходники/compact` и исходники ART-8.
2. Перенести экраны 1–7 (React-разметка ART-7.5, реальные данные, без поломки контрактов/оболочки).
3. Подготовить идемпотентный seed-скрипт для изолированной `b7_5_stand` (активный участник, футболисты, коллекция, матчи, статистика, начисления, рейтинги, демо ToW). Строгая проверка контура перед записью. Без production/SSTATS.
4. HTML-отчёт сравнения «эталон/факт» для 8 экранов на 1920/1366/1280/390/320.
5. Typecheck PASS, build PASS, целевой browser smoke PASS (overflow/scroll/console/hydration).
6. Обновить рабочие документы после каждого экрана/исправления/проверки + промежуточные git checkpoints.

## Важные ограничения
- Не менять игровой баланс/формулы/production/SSTATS/утверждённые художественные решения.
- Обычная `/collection` остаётся самостоятельным разделом; коллекционер — внутри рейтингов.
- Не push/merge/deploy. Не глобальный QA-аудит.

## P0 HOTFIX 2026-12-22 — аналитика не отображалась (только карта)

- Статус: P0 по аналитике исправлен локально, подтверждён браузером на стенде.
- Коммиты: `f005f94` (cinematic/tabs), `f29fe8e` (analytics over map).
- Причина: контент аналитики был static под `.map-stage` (fixed z-index:0). После `f005f94` скрылись даже табы.
- Фикс: `app/(game)/analytics/page.tsx` — positioned scroll container (z-index 46).
- Проверки: tsc PASS, build PASS, браузерный сценарий PASS (клик по шапке, прямой /analytics, cinematic skip/escape, 5 вкладок, закрыть/открыть, F5, трейлер ART-7.7 через Что нового→Линия поля). Скриншоты `B75_STAND/screenshots_b831/p0fix-01..15*.png`.
- Остатки: `/matches` тот же stacking-класс (наблюдение, не фиксилось); визуальная 1:1 полировка B8.3.1 не завершена.

## P0 HOTFIX 2026-12-22 — matches stacking + единый контракт
- `/matches` P0 (map over content) исправлен. Единый контракт: `.game-page-overlay` (globals.css) на wrappers analytics/matches. Коммит `ce09d84`.
- 8 экранов подтверждены 1920 (скриншоты `B75_STAND/screenshots_b831/final-01..08-*-1920.png`, `final-personal-reports-1920.png`).
- Auth contour seed воспроизводим (grants/role), seed PASS.
- Причина «Не все клетки загрузились»: 0 строк в `cells` (legacy-v1 stand data), не регрессия B8.3.1.
- Стенд работает: http://127.0.0.1:32518.

## B8.4 recovery pass (2026-12-22)
- Выполнен технический аудит интеграции ART-7.5: root cause = отсутствовала базовая CSS (в проекте были только compact overrides) + неправильный порядок импортов + отсутствовали assets + MatchesClient рендерил stadium DOM вместо mc-*.
- Исправлено: base CSS из финального ART-7.5 + порядок base->compact (`app/(game)/layout.tsx`), assets скопированы в `public/assets/art5|art6/*`, `MatchesClient.tsx` переведён на ART-7.5 mc-* DOM с сохранением data-логики, seed патч для `matchday_matches`.
- Проверки: `tsc --noEmit` PASS, `next build` PASS. Стенд перезапущен: http://127.0.0.1:32518.
- Smoke 1920 (B75 Tester): 8 экранов + личные отчёты видимы, не под картой. Скриншоты `B75_STAND/screenshots_b831/b84-*.png`.
- Не закрыто в этом проходе: полная 1:1 DOM/визуальная доводка Ratings/Analytics до эталона на всех состояниях, строгий side-by-side отчёт 8×5, фактические 1280/390 скриншоты (Playwright browsers не установлены), повторный cinematic/trailer smoke. Статус OWNER REJECTED / RELEASE BLOCKED сохраняется до полной визуальной приёмки.


## B8.4 final pass (2026-12-22)
- Актуальный стенд: http://127.0.0.1:32518 (изоляция, B75 Tester). Билд/tsc PASS.
- Исправлено: базовая ART-7.5 CSS + порядок base->compact, assets, MatchesClient -> mc-* DOM, seed: 5 демо-матчей (маркировка демо) + связка matchday_matches + x1/x1.5/x2 оценки.
- Визуальная самоприёмка (частично закрыта артефактами): фактические 1920 скриншоты всех 8 экранов (реальные вкладки/режимы) + эталонные рендеры для 1/6/7/8. Отчёт: `docs/bonus-2.0/B8_4_VISUAL_ACCEPTANCE_REPORT.html`.
- Не закрыто: standalone-эталоны 2-5 из пакета 04 не собраны отдельно; полная 1:1 доводка 1-3/6-7 по состояниям; 1280/390; повторная проверка cinematic intro/trailer. OWNER REVIEW / RELEASE BLOCKED.

## B8.4 export for independent visual review (2026-12-22)
- Подготовлен архив для независимой визуальной экспертизы: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\B8_4_VISUAL_REVIEW.zip` (без исходников/видео/зависимостей/тяжёлых ресурсов).
- Состав: 8 эталонных скриншотов ART-7.5 (отдельные файлы), 8 актуальных React-скриншотов (1920x1080), cinematic intro + trailer first screen, `B8_4_VISUAL_ACCEPTANCE_REPORT.html`, `KNOWN_VISUAL_GAPS_RU.txt`, `GIT_CHECKPOINT.txt`.
- Примечание: эталоны 2–5 взяты из пакета 04 (не отдельные standalone-рендеры каждого экрана); эталоны 6–7 — один leader-family рендер пакета 05 (отдельные файлы). Ограничения зафиксированы в отчёте/KNOWN_VISUAL_GAPS_RU.txt.
- Стенд оставлен работающим: http://127.0.0.1:32518. Код/баланс/механики/production не менялись.


## B8.5 TECHNICAL HANDOFF (2026-04-06, OpenCode)
- Решение владельца: вариант Б. Визуальная переделка отменена для OpenCode; ART-9 PRODUCTION FRONTEND делает Шмакадек. OpenCode — только техническая/серверная часть.
- Резервная точка B8.4: локальная ветка `backup/b8.4-state-20261222`, полный SHA `60663fa2577c941d3342c2f9256c40c3fa03926e`.
- Подготовлен пакет передачи: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip`
- Состав: чистый source-snapshot (без .env/секретов/node_modules/.next), эталоны ART-7.5 (04/05/06), технические документы (контракты, маршруты, запуск, интеграция, ограничения), SHA256.
- Проверки OpenCode: `npx tsc --noEmit -p tsconfig.json` PASS; `npm run build` PASS. Секреты в пакете не включены (только `.env.example`).
- Production/реальные данные/SSTATS/cron/deploy/баланс/механики не менялись.


## B8.5 split-пакеты для передачи (2026-04-06)
- Оригинал сохранён: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip` (SHA256 `44AE67C9D52AA1C92FB6F36E0FF6E44E1CD09143C6E7923C15DA8A4B369D83B2`).
- Для загрузки использовать split-архивы из `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\B8_5_HANDOFF_SPLIT\` (7 ZIP, все <= 300 МБ) + `README_MERGE_RU.txt`.
- После объединения содержимое идентично оригиналу (проверено: 5447 файлов, diff=0). Сборка объединённого пакета проверена: typecheck PASS, build PASS.
