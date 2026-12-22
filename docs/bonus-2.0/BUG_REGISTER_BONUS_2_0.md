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

