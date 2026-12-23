## B9.4 • вне пакета
Для club:como:assane-diao в обогащённом реестре альтернативный Usse Diao (LS vgOuY8zA) имеет ту же дату 2005-09-07, что и выбранный Assane Diao (LS rZziaoTk). Ранее подтверждённую связь не меняли. Нужна отдельная сверка, в 146 и 109 не входит.

## B9.2 • исправлено в HTML
В mk_identity_pkg.py выбор ls or sa подставлял непустой контейнер даже без выбранного игрока. Поля искались на верхнем уровне вместо sa.selected и ls.selected, а confidence вместо score. mkdata.py так же терял ID клубных подсказок, mkhtml_b72.py переносил незаполненные значения. Новый генератор читает оба источника отдельно и проверяет по локальному кэшу. Архивные выгрузки не изменялись.

## B9.1 • уточнение статуса
- Исправлены приём события другого профиля, ошибочной даты и недопустимого множителя в расчёте пяти серий.
- Исправлены выдача трёх граней вместо двух для дерева, повтор при смене версии и превышение банка при устаревших данных. Выдача привязана к снимку игрового дня.
- Зимний выпуск. В e8cace1 и 6e0cff6 секции identity и secrets без media. b1fe81d добавил бутсы и ГУМ. UpdatePresentation выводит media также при наличии SecretLetter. Два теста требуют отсутствия media. Регрессия относительно проверяемого контракта, подтверждения его отмены не найдено. Передано владельцу и Шмакадеку для решения, материалы не изменены.

## B9 • 23.12.2026
- B7.7-RESIDUAL-001 частично закрыт. На стенде исправлены сравнение UUID с текстом, подмешивание dry_run, неверный ключ компенсации, отсутствие отчёта, повторная сумма доначисления и обход проверки через пакетное снятие. В production нет подтверждённого источника и вызова единого расчёта. Не включать.
- Зимний тизер. Тест game-update-releases требует отсутствия иллюстрации для secrets, в базовом материале есть ГУМ. Удаление не согласовано, тест оставлен красным.
- У недели сообщение о неполноте восстановлено, тест исправного состава теперь относит CM к полузащите. Добавлены проверки дублей и числа слотов.

# BUG_REGISTER_BONUS_2_0 — B8.3.1

## B831-BUG-001 — Сломанный экстракт CSS из ART-7.5 demo (Unclosed block)
- Статус: **исправлено (обход для сборки)**; корректный экстракт CSS ещё не сделан.
- Симптом: `next build` падал с `Syntax error ... art75-form-match.css Unclosed block (330:1)`.
- Причина: ручной экстракт CSS из 17MB `FOOTBALLRACE_ART-7.5_ФИНАЛ.html` через наивное разбиение по `}`/фильтрацию по селекторам. Это обрезало `@keyframes mc-enter` (остался `from{opacity:.68}` без закрытия) и добавило мусорные фрагменты. Проверка PostCSS/HTML-парсер не использовались.
- Влияние: блокировало production build.
- Исправление: удалён `app/(game)/art75-form-match.css` и импорт из `layout.tsx`; build восстановлен.
- Правильное решение (обязательно): извлекать `<style>` из HTML через HTML-парсер (parse5/cheerio), валидировать через PostCSS, использовать оригинальные отдельные исходники ART-8 (`Исходники/compact`, `components/*`) там где доступны. Не резать CSS regex/строками.
- Дата: 2026-04-06.

## B831-BUG-002 — ToW не выбирается по `?tab=totw`
- Статус: **открыт (не критично для переноса, но ухудшает smoke/ссылки)**.
- Симптом: `/analytics?tab=totw` открывает analytics, но вкладка по умолчанию `form`; ToW нужно кликать вручную.
- Причина: `AnalyticsClient.tsx` инициализирует `tab` как `'form'` и не читает URL search param.
- Влияние: smoke/скриншоты требуют клика; прямые ссылки на ToW не открывают вкладку.
- Следующий шаг: аккуратно добавить чтение `tab` из `useSearchParams()` без поломки существующего поведения.
- Дата: 2026-04-06.

## B831-BUG-003 — P0 REGRESSION: аналитика не отображается (только карта), контент скрыт за map-stage
- Статус: **исправлено (локально), подтверждено на стенде браузером**.
- Проявление: после `f005f94` (и фактически также для не-Panel страниц) при открытии `/analytics` URL корректный, пункт навигации активен, `h1` в DOM, но визуально видна только игровая карта.
- Доказанная первопричина: `.map-stage` в `app/globals.css` — `position: fixed; z-index: 0` внутри `.app-shell` (`position: fixed; isolation: isolate`). Контент аналитики (`<div className="container page">` + статический `fr-analysis`) не был позиционирован и не создавал stacking context выше карты; по правилам stacking map-stage (positioned z-index:0) рисуется поверх non-positioned block content. Рейтинги видимы, т.к. `.frl-stage` имеет `position: relative; isolation: isolate` и идёт позже в DOM. `Matches` также подтверждённо страдал тем же классом проблемы (center element = map-canvas).
- Почему выглядело как регрессия после `f005f94`: до `f005f94` внутри AnalyticsClient был `<Panel title="Разделы аналитики">` (`.panel-holder` с `position:relative; z-index:46`) — видны были только табы-панель, а реальный контент вкладок был скрыт за картой. `f005f94` убрал Panel, из-за чего скрылись даже табы. Корневая причина существовала до `f005f94`.
- Исправление: `app/(game)/analytics/page.tsx` — контейнер страницы сделан positioned scroll container (`position:relative; zIndex:46; flex:1; minHeight:0; overflowY:auto; pointerEvents:auto`). Без дублирующих окон/старой композиции.
- Проверка (факт): клик «Аналитика» в шапке → `/analytics`, h1 в viewport, center element = контент аналитики (не map-canvas); прямой `/analytics` без query; 5 вкладок переключаются; F5; закрытие/повторное открытие; cinematic skip/Escape; ART-7.7 трейлер через «Что нового» → «Линия поля» (video 986x554, src footballrace-art77-trailer-web.mp4). Скриншоты `B75_STAND/screenshots_b831/p0fix-01..15*.png`. Console errors: 0.
- Коммиты: код `f29fe8e` (поверх `f005f94`).
- Дата: 2026-12-22.

## B831-BUG-004 — P0 системный stacking: Match Center/Архив матчей скрыты за картой
- Статус: **исправлено (локально), подтверждено на стенде браузером**.
- Проявление: `/matches?tab=active` и `/matches?tab=archive` рендерились, но центр viewport попадал в `map-canvas` (контент под картой). Тот же класс, что B831-BUG-003.
- Причина: static-контент страниц без positioned stacking context под `.map-stage` (fixed z-index:0).
- Исправление: единый контракт `.game-page-overlay` (globals.css: position:relative; z-index:46; flex:1; min-height:0; overflow-y:auto) применён к обёрткам `/matches` и `/analytics` (analytics переведена с inline-style на класс).
- Проверка: 1920 скриншоты `final-04-match-center-1920.png`, `final-05-archive-1920.png`; top element не map-canvas; h1 в viewport. 1280/390 — проверка структурная (класс resolution-independent); скриншоты 1280/390 не сняты из-за отсутствия установленных браузеров Playwright (скачивание не выполнялось).
- Коммит: `ce09d84`.
- Дата: 2026-12-22.

## B84-BUG-001 — ART-7.5 base CSS отсутствовал (только compact overrides) + неверный порядок импортов
- Статус: **исправлено в коде (локально)**.
- Проявление: интерфейс визуально не соответствовал ART-7.5 (фоны/границы/карточки/графика/декор отсутствовали или были неполными).
- Причина (аудит): в `app/(game)/layout.tsx` подключались только compact CSS (`art75-compact.css`, `*-compact-src.css`) и полные section CSS для leaders/team ПОСЛЕ compact. По build-модели ART-7.5 (`compact/build.py`) compact CSS — это override поверх полного базового CSS (в финальном 7.5 HTML база была внутри 7.4). В проекте база для form/match отсутствовала; для leaders/team compact перебивался full section в неправильном порядке. Также отсутствовали asset-файлы (stadium/arena/crests/people), на которые ссылались CSS.
- Исправление: добавлены base CSS, извлечённые из финального ART-7.5 HTML (`art75-form-base.css`, `art75-match-base.css`, `art75-leaders-base.css`, `art75-team-base.css`) + compact overrides после них; порядок импортов в `layout.tsx` выстроен как base -> compact. Скопированы assets (stadium/arena/demo avatars/crests/people/team-of-week photos) в `public/assets/art5/*` и `public/assets/art6/*`.
- Проверка: `npx tsc --noEmit` PASS; `npx next build` PASS; браузерный smoke 1920 (B75 Tester) — 8 экранов видимы, h1 в viewport, не под картой.
- Дата: 2026-12-22.

## B84-BUG-002 — MatchesClient (экраны 4-5) использовал stadium-board.module DOM вместо ART-7.5 mc-*
- Статус: **исправлено в коде (локально), smoke PASS**.
- Проявление: Match Center / Архив матчей не соответствовали ART-7.5 композиции/компонентам.
- Причина: `MatchesClient.tsx` рендерил inner DOM через `stadium-board.module.css` классы (`stadium.*`) при наличии только частичного fr-match shell.
- Исправление: inner DOM переведён на ART-7.5 mc-* структуру (mc-heading/mc-match-select/mc-fixture/mc-scoreboard/mc-versus/mc-pane/mc-stat-list/mc-player-card/mc-ledger-hero и т.д.), сохранена прежняя data-логика (snapshot matches, lineups, stats, bonus/elite events, polling, auth guard).
- Проверка: `/matches?tab=active` и `/matches?tab=archive` — 3 fixture, h1 в viewport, top stack = mc-* (не map), скриншоты `b84-04-match-center-1920.png`, `b84-05-archive-1920.png`.
- Дата: 2026-12-22.

## B84-BUG-003 — Seed не связывал matches с matchday (snapshot matches пустой)
- Статус: **исправлено локально (DB + seed script)**.
- Проявление: `/matches` показывал пустое состояние при наличии 3 матчей в `matches`.
- Причина: в `matchday_matches` не было строк; snapshot loader берёт матчи через matchday.
- Исправление: добавлена идемпотентная вставка `matchday_matches` в `scripts/b831-seed-local-stand.mjs`; на локальной БД выполнена идемпотентная связка.
- Проверка: `/matches` показывает 3 матча.
- Дата: 2026-12-22.



### B85-NOTE-001 — B8.4 визуально отклонён; передача в ART-9 (Шмакадек)
- Статус: OPEN (внешняя визуальная сборка у Шмакадека).
- Суть: независимая экспертиза B8.4 выявила критические визуальные несоответствия ART-7.5 (см. B8.4 отчёт/known gaps). Визуальная переделка OpenCode отменена; OpenCode подготовил только технический handoff-пакет.
- Ограничение: не воспроизводить и не фиксить через визуальные правки в OpenCode.
