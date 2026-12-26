B18 • 24.12.2026. SSR PostgreSQL read-only на реальном профиле: 71 форма, средние верны, архив 247, 77 уникальных решений, 41 выплата на 780 совпадает с событиями и позициями, 8 матчей и 11 кандидатов. Typecheck и build прошли. B18_PENDING.sql и B13_RELEASE.md содержат порядок запуска. 186 без исходного enabled-снимка. Выпуск только shadow.
B14 • [Аудит и возобновление](B14_RELEASE.md). Выборка перед FT 1654402. 701 слот с привязкой к игровому дню, 240 кандидатов до проверки live. Ещё 4 без пары день–матч. Стадия 0 запроса HTTP 200 в локальном журнале. Окна 6/24 ещё не наступили.

B14 • Supabase PostgreSQL 17.11, transaction_read_only=on. Аудит до изменений: 9 профилей, 556 экземпляров, 715 слотов, 5814 ответов, 214 выдач достижений, 3171 событие, сумма 37075, 340 кубиков. 0 групп дублей lineup_bonus. Актуальный GitHub 47b2472.

B13 • Локальный POST на сборке Next 15.5.29 вернул 401 без токена и 204 с отключённой автоматизацией. b96_local.ts --zero и финальная проверка типов PASS. [Итог](B13_RELEASE.md).

B13 • Чистый TypeScript и Next production build PASS, /api/cron/bonus2 в сборке. Репетиция pg_dump/restore и SQL обеих проверок на локальной БД PASS. Production не проверялся.

B13 • 8 тестов рейтинга/недели и 8 флагов/авторизации PASS. Скрипт Actions с заменой curl и sleep, пять сценариев. B13 daily: истечение аренды, закрытый день и теневой режим PASS. Реальный архив 1550218 — 4 роли, 3 достижения, повтор 1292 строк, аналитика 4 кандидата, неполное покрытие не опубликовано.

B13 • b96_local.ts PASS: история 125, 1 положительная корректировка, 1 pending, 2 достижения. b13_daily.ts PASS: 20 очков, 3 кубика, 0 без ответа.

B13 • 047.7 и 047.8, 10/10 Vitest, PostgreSQL 18 с нуля (fixture + 49 SQL), 127.0.0.1:55491 fr_b13_pg. Скрипт восстановления наград не запускался.

[B12 • результаты и порядок публикации](B12_RELEASE.md) • восстановление, 646 пар, конкурентная квота, флаги, TypeScript и build PASS.

B12 • b11_replay.ts и b96_local.ts, PostgreSQL-клоны и локальный HTTP. 7 попыток, 0 выдач без финальности, 1 pending при двух снижениях, legacy 1 событие.

## B11 • [Доказательства и порядок выпуска](B11_RELEASE.md)
После сборки значение ключа отсутствует в .next/server, .next/static, docs/bonus-2.0, scripts/bonus2, lib/bonus2, components/game-updates и локальном кэше проверки. .env.local вне индекса. Сверено 646/646 активных пар с PostgreSQL. Данные архива и свежей выборки совпали по 494 связкам на 9 матчах. Резерв локального реестра создан, наличие таблиц в архиве проверено. 55491 остановлен, B75 продолжает работать.

## B11 • Проверки
Целевой tsc и сборка B75 прошли. b11_trailer.py прошёл на desktop/mobile, ограничение системной громкости смоделировано. b11_replay.ts на одноразовой копии с реальными данными четырёх позиций прошёл, 3 выдачи B6. Старый стенд не использован для расчётов. 24/24 HTTP 200. Дальше только сохранённые данные.

## B11 • [Аудит 132 вставок](B11_IMPORT.csv)
В footballrace_identity_b941 сохранены 66 одобренных пар. Откат к 1162 строкам проверен в savepoint. После COMMIT 1294, аудит совпал 132/132. У четырёх LS оценка личности из канонической карточки, происхождение в evidence.

## B11 • Квота
Account/Info 200, perMinute 300, perDay 500000. Ограничение B9.5 сохранено 150, бесплатная валидация ограничена 24 попытками в b11_calls. Ответ аккаунта сведён до числовых лимитов перед кэшем.

## B10 • Итог после исправления
Финальная пересборка и typecheck код 0. Chrome 16/16 повторно на итоговом коде, после smoke историческая pending сохранена, 16 проводок. Все пять портов доступны на loopback. В .next/static не обнаружены имена переменных SStats. .env.local исключён из Git, ключ пуст. [Инструкция](B10_RELEASE.md).

## B10 • Репетиция восстановления
pg_restore -e -1 в отдельную БД успешен. После фикса сравнение всех исходных строк profiles (4), score_events (10), lineup_card_results (4), player_performance_evaluations (4), achievement_grants (6), catchup_points_awards (1), card_instances (6), cards (6) — пропусков и изменений 0. Добавлены только 6 проводок, 3 результата, 3 оценки, 3 выдачи, 3 компенсации в этих таблицах. Повтор демо +0. Отдельно B6 10/10 и интеграция B10 с исторической pending прошли.

## B10 • Сборка и браузер
npm run typecheck и локальный production build B75 завершились кодом 0, после добавления отдельного скрипта демо его tsc также 0. Vitest 32/32 по 6 файлам (тизер, winter-magic-visibility, winter-trial-santa-8of8, ART-9 аналитика и Elite Energy, sstats). b10_smoke.py, Chrome, только loopback, 16/16 без HTTP 5xx, pageerror и горизонтального переполнения. Проверены вход, матч, пять вкладок аналитики, рейтинг и достижения. Установка приложений и изменения графики не требовались.

## B10 • Автоматизация
Проверка b10_offline.py прошла. 580 допущенных ключей, 66 отложены, 3 hold. scripts/bonus2/b96_local.ts на одноразовой копии прошёл, 7 HTTP, 125 очков по исходному снимку, переходы Unified → legacy → Unified без повторных выдач.

## B10 • PostgreSQL
Исходный кластер остановлен, копия восстановлена обычным WAL recovery на 55464 без resetwal. В b7_5_stand сохранены тестовый аккаунт и 4 оценки.

## B9.6 • итог
Точечный tsc для sync и b96_local с зависимостями прошёл. Расширенный прогон 7 локальных HTTP. Пять первых обращений охватили пропуски, чужую команду, ×1, ×2 и повтор. Два снижения дали одну pending_approval без списания, ручная выдача после Unified отклонена при обоих состояниях флага. 132 candidate не применялись. Копия удалена, кластер остановлен.

## B9.6 • scripts/bonus2/b96_local.ts
Первый прогон PostgreSQL 18 + loopback, 5 HTTP. История 1, 125 очков, одна коррекция, две выдачи B6, подтверждены поля события Elite Energy. Схема B91 в одноразовой копии.

## B9.6 • [Заготовка 66](B9_6_CANDIDATES.json)
132 строки candidate, ownerApproved=false. Генератор b96_prepare.py не подключается к БД.

## B9.4.1 • итоговые целевые проверки
292/292 вставки совпали со снимками после COMMIT. Проба отмены по UUID и снимку оставила 870 строк внутри транзакции, после ROLLBACK сохранены 1162. Все 690 позиций совпали с исходными. По 66 проверены даты из локального кэша, 40 двухсторонних и 26 односторонних заявок SA, 9 вариантов имени. Из 17 расхождений стран 7 Türkiye/Turkey, 10 оставлены с предупреждением. Для 43 указаны недостающие сведения, ни одна из трёх контрольных карточек не включена в подтверждённые реестра.

## B9.4.1 • footballrace_identity_b941
После фиксации 870 исходных и 292 новых строки. [Журнал вставок](B9_4_1_IMPORT.csv).

## B9.5 • итог
scripts/bonus2/test_sstats_local.mjs завершился с кодом 0. Временная БД удалена, кластер остановлен. 12 HTTP = 12 резервирований. Проверены запрет 151, настройка 20, одновременные разные URL, три процесса на общий GET с перестановкой параметров, доступность блокировки во время HTTP, файловый кэш и force, 429 в секундах и HTTP-date, запрет следующего URL при паузе 120 секунд, отказ при partial, остановка процесса с принудительным истечением аренды в тесте. Целевой tsc клиента, адаптера и теста, node --check четырёх скриптов без ошибок.

## B9.5 • Локально PostgreSQL 18 и HTTP 127.0.0.1
Первый прогон scripts/bonus2/test_sstats_local.mjs прошёл, три процесса на один GET. tests/unit/sstats.test.ts 8/8. Точечная проверка типов прошла.

## B9.4 • база ee9c69c
scripts/bonus2/b94_identity.py читает локальные три версии mapping_results и team_resolutions из соседнего audit_bonus_2_0/data/bonus2/out, кэш B9 и утверждённую для пробы очередь. Без параметров формирует CSV. С --dry-run использует только footballrace_regression_b91 на 127.0.0.1:55491. Режима применения нет.

В 690 карточках 666 полных пар, 564 разные пары кандидатов, 102 повторения только между клубом и сборной. Нет расхождений SA→LS и LS→SA среди выбранных пар. Это не число доказанных личностей. У 15 карточек пакета ID встречался как альтернатива для другой пары. В этих случаях у выбранного другого кандидата больше балл и иная дата рождения. В пакете 142 национальные карточки подтверждены по составу SA, 4 клубные по обоим составам. При моделировании национальным карточкам не приписан состав LS по гражданству.

|Игрок|SA|LS|Клуб / сборная|Позиции карточек|
|---|---|---|---|---|
|Myles Lewis-Skelly|313245|bDeyKrHT|Арсенал / Англия|MID / DEF|
|Michael Olise|19617|E5pvwqkK|Бавария / Франция|MID / FWD|
|Cody Gakpo|247|pWyuBud0|Ливерпуль / Нидерланды|MID / FWD|
|Pedro Neto|1600|lxtnUkIP|Челси / Португалия|MID / FWD|

У всех четырёх общие ID и дата, независимые свидетельства составов. Сборные входят в 146, клубы только в 66. Позиции сохранены.

Проба PostgreSQL 18, временная таблица LIKE public.player_provider_identities INCLUDING ALL по B3. Смоделированы 435 прежних карточек × 2 источника, без чтения боевых данных. Проба 146 × 2 со статусом candidate, 68 общих ключей с базой. После повторной вставки 1162 строки, 581 карточка, 513 ключей. Обе проверки коллизий дали 0. ROLLBACK TO вернул 870 строк, двустороннее EXCEPT ALL дало 0. Затем полный ROLLBACK и остановка временного сервера. Проверены 255 уникальных ключей в трёх непересекающихся очередях.

## B9.3
Vitest tests/unit/bonus2-team-of-week.test.ts, фильтр selects candidates — 1/1. Одно выступление ×2 за 45 минут, два ×1/×2 по 90 минут, четыре ×2 по 120 минут. Проверены веса, пределы и неполнота покрытия. SStats — статическая проверка, без сетевых тестов, сборки и регрессии.

## B9.2 • 23.12.2026
255 уникальных ключей B7.1, 225 candidate и 30 unmatched. Сверены mapping_results.json, upgraded, enriched, team_resolutions и кэш. SA 235, LS 241, оба 231, один 14. Все выбранные ID найдены в исходных файлах. Починены 68 клубных подсказок и справочный раздел старого пакета. Для 228 карточек есть исходный балл хотя бы одного источника. Для 17 с ID только из кэша оценку не придумывали.

В пакет отобраны 146 разных пар (142 сборных, 4 клуба) без решений. Учитывались статус обогащённого реестра, дата рождения, присутствие в составе SA, команда или страна LS, позиция, нормализованное имя LS, сходство имени SA от 92 и отсутствие обнаруженных конфликтов. Критерии служат только для отбора на проверку. Два представления поставщика не гарантируют независимости данных.
83 пары требуют ручной сверки. Минимум 26 требуют дополнительных данных — 10 без основного ID, 14 с одним, 2 с разными датами рождения (Xavi Espart, Omari Hutchinson). Для Said El Mala и Sebastiano Esposito из десяти без ID есть только подсказки из протокола клуба.

Повторная генерация HTML и CSV побайтно стабильна. Chrome с блокировкой сети — 255 строк, четыре фильтра, поиск SA/LS и подсказки, сохранение после перезагрузки, JSON и CSV по 255 записей, ошибок и обращений в сеть нет. Приложение и БД не затрагивались.

## B9.1 • 23.12.2026 • база cd774a5
Временный PostgreSQL 18 на 127.0.0.1:55491, footballrace_regression_b91, supabase-fixture.sql и 49 миграций. После проверок остановлен. Сервисы B75 в проверках не участвовали.
- tests/unit/b6-achievements.test.ts и tests/integration/b6-achievements.postgres.test.ts — 10/10. Бронза и серебро дают значки, золото каждой серии выдаёт очки ровно один раз. В БД 15 выдач, 5 проводок на 135. Граница включительна по finalizedAt, за 1 мс до неё, без границы и с выключенным флагом учёта нет.

|Серия|Условие|Уровни|Золото|
|---|---|---|---|
|Разогрев формы|Слоты от ×1,5|1/5/15|20|
|Матч жизни|Слоты ×2|1/3/10|30|
|Горячая рука менеджера|Матчи подряд со слотом от ×1,5, пропуск не прерывает|2/4/8|25|
|Точный выбор|Доля от ×1 в полном окне 20 слотов|50/65/80%|30|
|Командный баланс|Все три слота от ×1|1/5/15|30|

- tests/unit/bonus2-catchup-distance.test.ts — 6/6, tests/integration/b91-distance.postgres.test.ts — 1/1 после исправления. Ниже 15% нет награды, с 15/30/50/70% соответственно 1 деревянный, 1/2/3 серебряных. Не менее 80% прогнозов, при нуле выдачи нет. Лимиты 3/6, повторный день, другая версия, гонка, отсутствие снимка, неизменность восьми обычных кубиков. Окно активности 14 дней проверялось по существующим правилам и тестам points, отдельно не запускалось.
- Две целевые проверки bonus2-feature-flags прошли. winter-journal.test.ts:22 падает на identity, game-update-releases.test.ts:27 по результату B9 падает на secrets. Тесты оставлены включёнными. npm run typecheck и npm run build успешны, SSTATS отключён.

## B9 • 23.12.2026

|Экран|Компьютер|Телефон|
|---|---|---|
|Обзор и форма|[1440](b9-smoke/desktop-form.jpg)|[390](b9-smoke/mobile-form.jpg)|
|История|[1440](b9-smoke/desktop-history.jpg)|[390](b9-smoke/mobile-history.jpg)|
|Скаутинг|[1440](b9-smoke/desktop-scouting.jpg)|[390](b9-smoke/mobile-scouting.jpg)|
|Матч, личный протокол|[1440](b9-smoke/desktop-match.jpg)|[390](b9-smoke/mobile-match.jpg)|
|Архив|[1440](b9-smoke/desktop-archive.jpg)|[390](b9-smoke/mobile-archive.jpg)|
|Рейтинги|[1440](b9-smoke/desktop-ratings.jpg)|[390](b9-smoke/mobile-ratings.jpg)|
|Коллекционер|[1440](b9-smoke/desktop-collector.jpg)|[390](b9-smoke/mobile-collector.jpg)|
|Команда недели|[1440](b9-smoke/desktop-totw.jpg)|[390](b9-smoke/mobile-totw.jpg)|

Chrome, локальная production-сборка, 1440×950 и 390×844, эмуляция размера окна. Вход через GoTrue. Без входа личная история пуста. После входа история содержит 4 результата на 295, включая один ×2 на 125. В карточке матча итог тот же. Архив содержит тестовые матчи. Неделя без публикации. Проверена загрузка, не исчерпывающий обход фильтров.
- scripts/bonus2/b9-stand.ts — тестовая БД b7_5_stand, 50×2 и компенсация ×1,25. Откат неверного коэффициента, гонка, снижение, чтение истории и состава двумя профилями. Отдельно 8/8 отклонений через reviewManualLineupBonus, awardManualLineupBonus и submitManualLineupBonusBatch (выбор и снятие, флаг включён и выключен).
- Vitest, временные журналы b9unit.log, b9unit2.log и b9unit3.log в TEMP. 11/13 в первом запуске, затем 25/25 с PostgreSQL 047.6 и 8/8 после изменения истории. Один конфликт по тизеру остаётся. npm run typecheck и npm run build завершились с кодом 0.
- Трейлер B9 воспроизводится, длительность 64 с, fullscreen, переход к главе, Escape и закрытие. Из исходного ZIP ART-9 зачтены evidence/cinematics/RESULTS.json (13 успешных, 3 первоначальных сбоя), повторные evidence/cinematic-timing/results.json (2093 и 3385 мс первый показ, 664 и 496 мс повторный), cross-tab-retest.json (подавление повтора между вкладками и F5). Reduced Motion и пропуск подтверждены на исходном компоненте. Это не проверка доставки нового события из production.

# EVIDENCE_INDEX_BONUS_2_0 — B8.3.1

## Контрольные точки
- `3092ae4` — B8.3 checkpoint (база).
- `e2195ae` — B8.3.1: ToW структура ART-7.5 + импорт leaders/team CSS.

## Эталон ART-7.5 (скриншоты)
- `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\screenshots_b83\reference\ref-01-form.png`
- `...ref-02-history.png`
- `...ref-03-scouting.png`
- `...ref-04-match-center.png`
- `...ref-05-archive.png`
- `...ref-06-ratings.png`
- `...ref-07-collector.png`
- `...ref-08-team.png`
Источник: `C:\Users\shahm\AppData\Local\Temp\opencode\ART8_EXTRACTED\04_ANALYTICS_AND_MATCH_CENTER\FOOTBALLRACE_ART-7.5_ФИНАЛ.html` (локальный http.server).

## Факт FootballRace (live, после e2195ae + rebuild/restart)
- `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\screenshots_b831\01-form-fact-live-1920.png`
- `...02-history-fact-live-1920.png`
- `...03-scouting-fact-live-1920.png`
- `...04-match-fact-live-1920.png`
- `...05-archive-fact-live-1920.png`
- `...06-ratings-fact-live-1920.png`
- `...07-collector-fact-live-1920.png`
- `...08-team-fact-live-1920.png`
Стенд: `http://127.0.0.1:32518`, пользователь `b75test@local.test`.

## Проверки
- 2026-04-06 `npx tsc --noEmit -p tsconfig.json` (worktree) — PASS.
- 2026-04-06 `npx next build` — PASS (после удаления сломанного `art75-form-match.css`).
- 2026-04-06 browser smoke: `/analytics` вкладка «Команда недели» содержит `.fr-team` = true (DOM evaluate). Остальные 7 экранов визуально не соответствуют ART-7.5 (зафиксировано скриншотами факта).

## Исходники ART-7.5 использованные
- `05_RANKINGS_AND_COLLECTOR/Компоненты_ART-7.5/leaders.css|leaders.js`
- `06_TEAM_OF_THE_WEEK/Компоненты_ART-7.5/team.css|team.js`
- `04_ANALYTICS_AND_MATCH_CENTER/Исходники/compact/*`
- `04_ANALYTICS_AND_MATCH_CENTER/Исходники/Версия_ART-7.5/docs/*`

## B8.3.1 P0 hotfix (2026-12-22) — аналитика скрыта за картой
- Проблема владельца: после `f005f94` `/analytics` открывается (URL корректный, навигация активна), но видна только карта; контент аналитики не отображается.
- Диагностика (факт, браузер + DOM): `h1` "Футбольная аналитика" присутствовал в DOM (top=98, inView=true), но `document.elementsFromPoint(center)` возвращал `map-canvas` (`.map-stage`, `position:fixed; z-index:0`). Контент аналитики был static и рисовался под картой. Рейтинги видимы, т.к. `.frl-stage` = `position:relative; isolation:isolate`.
- Root cause: не-позиционированный контент страницы аналитики под fixed map-stage (z-index:0). Регрессия проявилась сильнее после `f005f94`, потому что `f005f94` убрал Panel-обёртку табов (`panel-holder`, z-index:46), которая ранее была единственным видимым слоем.
- Фикс: `app/(game)/analytics/page.tsx` — wrapper страницы стал positioned scroll container (`position:relative; z-index:46; flex:1; min-height:0; overflow-y:auto; pointer-events:auto`).
- Коммит: `f29fe8e` (поверх `f005f94`).
- Проверки: `npx tsc --noEmit -p tsconfig.json` PASS; `npx next build` PASS; Next start на `127.0.0.1:32518` (изолированный стенд).
- Браузерная проверка (авторизованный B75 Tester, реальный стенд): клик «Аналитика» в шапке → `/analytics` (видимый контент, topEl не map-canvas) ✅; прямой `/analytics` без query ✅; cinematic open (1014x611, centered) + skip/закрытие + Escape ✅; 5 вкладок (Форма/История начислений/Личные отчёты/Умный скаутинг/Команда недели) переключены, контент видим ✅; закрытие (на главную) + повторное открытие через шапку ✅; F5 на `/analytics` ✅; ART-7.7 трейлер через «Что нового» → «Линия поля» (video 986x554, `footballrace-art77-trailer-web.mp4`, кнопка «Пропустить трейлер») ✅. Console errors: 0.
- Скриншоты (видимая область): `B75_STAND/screenshots_b831/p0fix-01-click-analytics-header.png`, `p0fix-02-direct-analytics.png`, `p0fix-03-cinematic-open.png`, `p0fix-04-cinematic-closed-skip.png`, `p0fix-05-tab-form.png`, `p0fix-06-tab-history.png`, `p0fix-07-tab-personal.png`, `p0fix-08-tab-scout.png`, `p0fix-09-tab-totw.png`, `p0fix-10-totw-scrolled.png`, `p0fix-11-closed-home.png`, `p0fix-12-reopen-analytics.png`, `p0fix-13-f5-analytics.png`, `p0fix-14-trailer-art77.png`, `p0fix-15-trailer-skipped.png`.
- Ограничения: повторная авторизация после logout не выполнена (нет logout-маршрута в UI; сессия сохранялась). Login выполнялся в этой сессии браузера успешно до проверок. Matches страница имеет тот же класс stacking-проблемы (наблюдалось), но не менялась по no-global-regression ограничению — зафиксировать отдельно.

## B8.3.1 P0 systemic stacking fix (2026-12-22) — matches + единый контракт
- Коммит: `ce09d84` (поверх `b91d2d3`).
- Фикс: `.game-page-overlay` в `app/globals.css` (position:relative; z-index:46; flex:1; min-height:0; overflow-y:auto; pointer-events:auto). Применён к `app/(game)/matches/page.tsx` и `app/(game)/analytics/page.tsx`.
- Seed: `scripts/b831-seed-local-stand.mjs` добавляет идемпотентный фикс auth-контура (role='authenticated' для auth.users, grants на public для anon/authenticated/service_role) только в изолированной БД с marker.
- Проверка 8 экранов (1920, авторизованный B75 Tester, no map overlap, h1 in view):
  1 форма `final-01-form-1920.png`
  2 история `final-02-history-1920.png`
  3 скаутинг `final-03-scout-1920.png`
  4 Match Center `final-04-match-center-1920.png`
  5 Архив матчей `final-05-archive-1920.png`
  6 Рейтинги менеджеров `final-06-ratings-manager-1920.png`
  7 Коллекционер `final-07-collector-1920.png`
  8 Команда недели `final-08-totw-1920.png`
  + Личные отчёты `final-personal-reports-1920.png`
- 1280/390: Playwright-браузеры не установлены в окружении, установка не выполнялась (ограничение). Структурная проверка: фикс в CSS-классе, не зависит от breakpoint.
- «Не все клетки загрузились»: причина — в локальной stand DB 0 строк в `cells` при активном сезоне `route_version=legacy-v1` (запрос к БД подтверждён). GameHud показывает предупреждение при `!showingWinter && showMapOverlay && snapshot.cells.length < LEGACY_ROUTE.lastCell` (components/map/GameHud.tsx:1202). Предсуществующее состояние данных стенда, не регрессия B8.3.1.
- Auth contour: seed запуск подтверждён (`Auth contour grants/roles ensured`, идемпотентно). После перезапуска Next стенда логин/профиль работают (проверено браузером).
- Стенд оставлен работающим: http://127.0.0.1:32518 (next start).

## B8.4 recovery (2026-12-22) — аудит интеграции ART-7.5 + структурные фиксы

- Ветка/worktree: `audit/bonus-2.0` / `_work_f431/audit_bonus_2_0` (локально).
- Аудит (факт): финальный `FOOTBALLRACE_ART-7.5_ФИНАЛ.html` содержит 2 style-блока (большая база 5MB + `art75-compact` 25KB). `compact/build.py` подтверждает модель "compact overrides поверх базы 7.4". В проекте база form/match отсутствовала, leaders/team импортировались после compact (неверный порядок), assets stadium/arena/crests/people отсутствовали. `MatchesClient.tsx` использовал `stadium-board.module.css` DOM вместо mc-*.
- Фиксы: base CSS из финального 7.5 (`art75-form-base.css`, `art75-match-base.css`, `art75-leaders-base.css`, `art75-team-base.css`), порядок импортов base->compact в `app/(game)/layout.tsx`, копия assets в `public/assets/art5/*` и `public/assets/art6/*`, `MatchesClient.tsx` переведён на mc-* DOM (data-логика сохранена), seed патч для `matchday_matches`.
- Проверки: `npx tsc --noEmit -p tsconfig.json` PASS; `npx next build` PASS. Стенд перезапущен на новом билде `http://127.0.0.1:32518`.
- Smoke 1920 (B75 Tester, авторизован): все 8 экранов + личные отчёты рендерятся, h1 в viewport, контент не под картой. Скриншоты: `B75_STAND/screenshots_b831/b84-01-form-1920.png`, `b84-02-history-1920.png`, `b84-03-scout-1920.png`, `b84-04-match-center-1920.png`, `b84-05-archive-1920.png`, `b84-06-ratings-1920.png`, `b84-07-collector-1920.png`, `b84-08-totw-1920.png`, `b84-personal-reports-1920.png`.
- Ограничения (честно): строгая 1:1 визуальная приёмка по всем 8 экранам/5 брейкпоинтам и полный side-by-side HTML-отчёт с эталонными рендерами не завершены в этом проходе; 1280/390 фактические скриншоты не сняты (Playwright browsers не установлены в окружении, установка не выполнялась); Ratings/Analytics всё ещё содержат смешение fr-* и module CSS классов и требуют следующей доводки DOM до полного соответствия ART-7.5; cinematic/trailer регрессия не проверялась повторно в этом проходе (код не менялся).



## B8.4 visual acceptance report (2026-12-22)
- Создан HTML-отчёт: `docs/bonus-2.0/B8_4_VISUAL_ACCEPTANCE_REPORT.html` + скриншоты `docs/bonus-2.0/b84-visual/*`.
- Фактические скриншоты 1920 (stand 32518, B75 Tester): form/history/scout/match-center/archive/ratings/collector/totw/personal-reports.
- Эталонный рендер приложен для формы (финальный ART-7.5 04). Для остальных экранов эталонные рендеры 04/05/06 не сняты отдельными файлами в этом проходе; сравнение частичное, статус честно зафиксирован как не закрытый.
- Ограничение: Playwright browser binaries для 1280/390 не установлены (установка не выполнялась).


## B8.5 TECHNICAL HANDOFF (2026-04-06)
- Решение владельца: вариант Б (OpenCode только тех/сервер; ART-9 визуал — Шмакадек). Зафиксировано в `DECISION_LOG_BONUS_2_0.md` (D-B85-001).
- Резервная точка B8.4: ветка `backup/b8.4-state-20261222`, SHA `60663fa2577c941d3342c2f9256c40c3fa03926e`.
- Пакет: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\B75_STAND\FOOTBALLRACE_B85_FRONTEND_HANDOFF.zip`.
- Состав пакета: `source/` (чистый снимок без .env/node_modules/.next), `reference_art75/` (04/05/06), `handoff_docs/*_RU.md`, `SHA256SUMS.txt`.
- Проверки (исходный репозиторий): `npx tsc --noEmit -p tsconfig.json` PASS; `npm run build` PASS.
- Безопасность: `.env*` исключены (кроме `.env.example`); production/SSTATS/реальные данные не включались.
B16 • Локально 30 снимков / 4 оценки / 0 очков shadow, TypeScript и build пройдены. Supabase 20261228 применена после резерва, 210/210, 519 разрешены в рамках 210/60. Публикация shadow в работе, начисления запрещены. Продолжение в docs/bonus-2.0/B16_FINAL_PRODUCTION_REPORT.md.
B16 • 24.12.2026 09:12 UTC. b9ee554 отправлен в frontend-finish. Render обслуживает B16, Live SHA отдельно не прочитан. Только shadow, Legacy работает. 173 ожидают, 0/519, 210/210, резерв 60. Защита B16_PILOT.sql активна. Ожидание в сессии отменено владельцем. Следующий шаг — читать журнал и БД после освобождения квоты, не запускать пробу вручную. См. docs/bonus-2.0/B16_FINAL_PRODUCTION_REPORT.md.
B16 • [Отчёт](B16_FINAL_PRODUCTION_REPORT.md). 51581748223 — ответ EU 200 br ×3. Проверки b11_replay и b16_missing, 85 пар без дублей. Read-only SSR с 66 формами, 26 личными записями. Локальный тест подтвердил хранение статистики без рейтинга и неизменность личной истории при добавлении невыставленной карточки.
24.12 12:50 UTC. Последний успешный 51588397366, Render evt-dcmh9vu1egvs73emvqa0. Сохранены 161/173. Подробнее B16_FINAL_PRODUCTION_REPORT.md, B16_PARSER_REFRESH.sql и B16_FINISH.sql уже применены.
B18 • Production 85b9979b51701c72f82355781ec4c5ce9fe120d6, защищённый observe 51643682111 success 24.12.2026 18:27 UTC. FIC +31. 171/173, 5337 снимков, 358/519, осталось 161. Shadow. Legacy 211/3830, дублей 0. 0 стабильных, 176 ждут вторую проверку 25.12 с 06:09 UTC, 89 без достаточных данных. 186 без исходного enabled-снимка. NO-GO. Далее сверить плановые подтверждения, 2 TRC и подлинные исходные снимки. Порядок B18 в docs/bonus-2.0/B13_RELEASE.md.

## B21 (2026-12-25, локально)
- Код: `d683af9` (ToW snapshot catalog + preview + coverage facts) + текущий B21 commit (миграция публикаций/history, totw campaign counter, авто-публикация, gated collector).
- Проверки: `npx tsc --noEmit -p tsconfig.json` PASS; `npx vitest run tests/unit/bonus2-team-of-week.test.ts tests/unit/bonus2-team-of-week-snapshot.test.ts` PASS (6/6); `npm run build` PASS.
- DB-факты (read-only): 7 недель, 0 публикаций, covered=false; snapshot valid/latest 5337 (171 матч, 2634 игрока); missing in-scope 153 (145 FT). Неделя 07-13.12: 591 snapshot по 19 матчам недели, но только 3 in-scope покрыты из 50.
- SStats: 0 запросов выполнено. Бюджет кампании B16 111 остаток (не трогался). totw_limit по умолчанию 0 (не подтверждён).
- Не выполнено: деплой, применение миграции в production, UI browser smoke, дозагрузка missing матчей, новый подтверждённый cron-run после деплоя.

## B21 production rollout (2026-12-25)
- Backup: E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_06\_work_f431\backups\prod_before_b21_20261229_20261225_041235.dump (4,421,603 bytes), pg_restore --list EXIT:0 (TOC 1683).
- Pre-check: bonus2_runner idle (owner null, lease_active false, last_status ok, last_finished 2026-12-25 00:11:05Z). No active sstats_flights, no leased protocol queue rows.
- Control metrics before=after: enabled evals 122/4215, shadow 176/0, score_events lineup_bonus 328/8045, exact_score 109/4360, prediction_hit 2836/28360, achievement_reward 29/725, publications 0.
- Migration 20261229 applied to production DB with ON_ERROR_STOP=1: PASS. Schema/constraints/indexes verified (author_check, source_check, history_dedupe unique index). Data preserved.
- Budget after migration: daily_limit=729, observe_reserved=0, b16_reserved=408, totw_reserved=0, totw_limit=600, cooldown=0, starts_24h=729. (Only totw_limit changed 0->600.)
- Historical SStats load NOT started. Achievements NOT enabled.

## B21 final production smoke (2026-12-25)
- GH Actions Sync cron: run 51694419403 (workflow_dispatch, frontend-finish, SHA 75ff836) completed success; jobs: sync=success, bonus2=success (00:31:06Z-00:31:23Z "Обработать очередь Bonus 2.0 на Render"), bonus2-observe=skipped. Run 51693708899 (75ff836) completed success but bonus2 job skipped.
- Prod DB runner after run: last_status=ok, last_finished=2026-12-25 00:31:23.140562Z, owner null, lease inactive.
- Metrics unchanged (no new accruals): score_events lineup_bonus 328/8045, exact_score 109/4360, prediction_hit 2836/28360, achievement_reward 29/725. Evaluations enabled 122/4215, shadow 176/0. No duplicate lineup_bonus refs. Publications 0.
- SStats/quota: daily_limit=729, observe_reserved=0, b16_reserved=408, totw_reserved=0, totw_limit=600, cooldown=0, starts_24h=729 (window full; no TOTW spend). No SStats calls made.
- TOTW data source intact (read-only): valid/latest snapshots 5337, matches 171, players 2634; week coverage unchanged (09-11.11 32/34 missing 2; 16-22.11 17/28 missing 11; 23-29.11 10/51 missing 41; 30.11-06.12 11/39 missing 28; 07-13.12 3/50 missing 47; 14-20.12 27/41 missing 14; 21-27.12 2/12 missing 10).
- Gate b13_release: mode=enabled, service=srv-dcmiijeq1p3s73ddu5tg, boundary=2026-12-26T06:00:00Z. Achievements flag not enabled by agent.
- GO/NO-GO: Achievements = GO (technical), enable only by owner flag after boundary; no retro rewards. TOTW restore campaign = GO (technical), owner sets BONUS2_TOTW_COLLECT_ENABLED=true + BONUS2_TOTW_RESTORE_CAMPAIGN=true; will auto-wait for quota window (starts_24h at cap). Regular future ToW uses sync lane independent of totw_limit.

## B21 final winter+bonus acceptance (2026-12-25)
- HOTFIX 047.8 (47b2472) is ancestor of deployed SHA 75ff836: YES.
- Read-only prod audit (9 winter participants): wins 8/8 = ????? (7bd49b79, diamond aura, 4 grants, NO santa_foundation/chest) and ??????? (1709c007, diamond aura, 4 grants, NO santa_foundation/chest). ?????? 7/8 gold, ????? 6/8 gold, ?????? 4/8 silver, ????? 2/8 bronze, ?????? 2/8 bronze, ??????? 0/2 none, ???? 0/3 none. No duplicate secret_hunter foundations/grants; no santa_gift chests/foundations exist in prod.
- Recovery (prepared, NOT executed): `npx tsx scripts/recover-winter-8of8-rewards.ts` (dry-run) then with owner permission `npx tsx scripts/recover-winter-8of8-rewards.ts --apply` (idempotent, uses ensureSecretHunterSantaReward/reconcileWinterTrialProgress). Targets missing 8/8 only.
- Winter pass code: boundary 09:00 MSK (06:00 UTC), 7 limited days then day 8 allowance=null (limit removed), cubes/roll inventory not deleted by pass; window depends on WINTER_PASS_START_DATE env (not readable from local env).
- NY2027 code: curfew/start window 2026-12-31 00:00 MSK (repo constants). B13/Bonus2 boundary independent (same clock moment 09:00 MSK but different systems).
- Bonus2 env flags on Render not readable by agent; DB shows totw_reserved=0 (campaign not started), achievements flag not enabled by agent, gate boundary 2026-12-26T06:00:00Z set.

## HOTFIX 047.9 (2026-12-25)
- Root cause: awardNewYearFoundation blocked by NY2027 disabled (env/cfg). Prod cfg ny2027.enabled=false.
- Fix: bypass campaign gate only for secret_hunter in lib/repo/new-year-2027.ts.
- Targeted tests: tests/integration/winter-trial-santa-8of8.postgres.test.ts PASS (2/2) on local PG; ad-hoc RCA test with NY2027 disabled PASS (foundation+chest created).
- Prod recovery (owner-approved): dry-run 2 (Zahar, Malber) -> apply (chests 7abbee2e-3a78-40a2-b95d-5fdc345fe2ab, 21bbbab1-64e0-411f-af97-45a6f6cd24a6) -> dry-run 0. DB verified: 2 foundations, 2 available unopened santa_gift chests, no duplicates.
- NY2027 readiness: curfew window 2026-12-31..2027-01-02 MSK, holiday 2027-01-01..2027-01-10 MSK, badge asset public/badges/achievements/.../new_year_2027_curfew_badge.png present, metric new_year_2027_curfew_visit in code. Campaign DB config enabled=false (needs owner enable by env/config when intended).

## NY2027 activation readiness (2026-12-25)
- Time boundaries (code check, MSK): 26.12 08:59:59 => winter pass day 7 allowance 5 (limit active); 26.12 09:00:00 => day 8 allowance null (limit removed). Curfew window true only 2026-12-31 00:00:00 <= t < 2027-01-03 00:00:00 MSK. Holiday window true only 2027-01-01 00:00:00 <= t < 2027-01-11 00:00:00 MSK.
- Early activation local DB test (WINTER_NEW_YEAR_2027_ENABLED=true + cfg.enabled=true): visit before 31.12 00:00 MSK recorded but curfewAwarded=false, no foundations, no task events/progress. Curfew awarded at 31.12 00:00 MSK. Task before 01.01 not counted; at 01.01 counted. After 03.01 no curfew award. After 11.01 task not counted.
- 047.9 scope: with campaign disabled, secret_hunter award succeeds; curfew_battle and holiday_week awards blocked (no bypass).
- Safe activation (owner action only): Render env WINTER_NEW_YEAR_2027_ENABLED=true; SQL: update public.new_year_campaign_config set enabled=true, updated_at=now() where campaign_id='ny2027'; Campaign not enabled by agent.
- TOTW/achievements after owner activation: unchanged from smoke (TOTW not started, totw_reserved=0; achievements flag not enabled). No SStats calls.
B23 • B23_LIVE_IMPACT.md. Реальные HTTP 3, 42P10 воспроизведён и исправлен, TS/build, локальный PG и Chromium 1360/390 PASS.
B23 • Production 26.12.2026 19:35 UTC. Render Live fa1f89816040e872cc0d455a999cc02892bbbcc2, штатный запуск 51997990642 завершил B23 успешно. Миграция и RLS подтверждены. Суточная блокировка снята, в БД 10015 за 24 ч при 150/мин. 2 FT, 63 выступления, 0 проводок. LIVE→FT пройден изолированно. В окне выпуска 0 LIVE в игровом охвате, следующий старт в 20:00 UTC. Режим начислений B13 не менялся.
B23 • Личный вклад проверен 26.12 19:49 UTC. Render Live fbc587b62ff0e89adfa9b09b8d5ed01eef9113bf, запуск 51999526648, 1 HTTP, 30 выступлений в FT. Маршрут и SSR реальных составов: Mbaye 24 мин / 7,0 / предварительный ×1, Onana «Привязка футболиста не подтверждена». Начислений 0, правила 6/24 не изменены. TS и build прошли.
B23.2 • Готово локально. Статус невыхода отделён от недоступности, предварительный бонус по исходному снимку, подтверждённые выплаты и 0 без прочерков. 5 тестов, TS/build, Chromium 1360/390, read-only проверка Mbaye и Onana. Скриншоты b232-*.png в артефактах. Production не изменён.
