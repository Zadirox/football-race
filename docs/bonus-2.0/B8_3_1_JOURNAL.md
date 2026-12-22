# Журнал B8.3.1

## 2026-04-06 — Продолжение после /compact (сессия)
- Восстановлен контекст из checkpoint summary + код/документы.
- Проверен стенд: `http://127.0.0.1:32518` отвечал 200.
- Подключены ART-7.5 CSS из ART-8 в game layout: `app/(game)/art75-leaders.css`, `app/(game)/art75-team.css`.
- `AnalyticsClient.tsx`: вкладка `totw` переписана на структуру `fr-team/t-*` с привязкой к данным (week select, status, pitch 4-3-3, detail, breakdown). Typecheck PASS.
- Попытка экстракции form/match CSS из demo HTML через ручную фильтрацию — неудача (Unclosed block). Файл/импорт удалены, build восстановлен. Зафиксировано как B831-BUG-001.
- `next build` PASS. Стенд перезапущен на новом prod build (PID 24828).
- Browser smoke: ToW показывает `.fr-team=true`. Сняты фактические скриншоты 1–8 (1920) в `B75_STAND\screenshots_b831\`.
- Кодовый checkpoint: `e2195ae`.
- Документация B8.3.1 создана/актуализирована (WORKING_STATE/HANDOFF/EVIDENCE/DECISION/BUG/журнал) + AGENTS.md дополнен указателем.
- Остаток: экраны 1–7 React-разметка, корректный CSS form/match, seed данных, HTML сравнение 5 брейкпоинтов, полный smoke.

## 2026-04-06 — продолжение (экраны 1-7 + seed/report)
- Исправлен `start-next-b75.ps1` (битая строка `='1'`) для штатного запуска стенда.
- Экраны 1-3 (Analytics): ART-7.5 структура (`fr-analysis/fra-*`, `fr-match--history`, `fra-scout`) + реальные данные + чтение `tab` из URL. Commit `0e33f8f`.
- Подключены компактные ART-8 исходники CSS: `art75-shell-compact-src.css`, `art75-form-compact-src.css`, `art75-match-compact-src.css` (PostCSS OK).
- Экраны 4-5 (Matches): `fr-match fr-match--match` / `fr-match fr-match--archive`, tab archive, реальные данные. Commit `3c1d55b`.
- Экраны 6-7 (Ratings/Collector): оболочка `fr-leaders/frl-stage/frl-head` + чтение `mode` из URL. Commit `3c1d55b` + `793c3e1`.
- Typecheck PASS, build PASS (повторный после transient _not-found invariant). Стенд перезапущен штатным `start-next-b75.ps1`.
- DOM smoke: form/history/scouting/match/archive/ratings/collector показывают ожидаемые ART-7.5 классы.
- Seed: `scripts/b831-seed-local-stand.mjs` (идемпотентный, контур 127.0.0.1:55464/b7_5_stand проверяется; сидит players/profile/season; cards schema-specific — пропуск безопасный). Запуск PASS. Commit `360b817`.
- HTML отчёт: `B75_STAND/B8_3_1_VISUAL_COMPARE_REPORT.html` (8 экранов, эталон/факт 1920).
- Остаток: доводка 1:1 разметки/декора/анимаций для 4-7 (и полировка 1-3,8) под эталон; полное наполнение данными (cards/instances/stats/accruals/tow demo) по реальной схеме; проверка 1366/1280/390/320; полный overflow/console/hydration smoke.

## Следующая запись
(добавлять после каждого завершённого экрана/исправления/проверки)

## 2026-04-06 продолжение
- Seed B8.3.1: scripts/b831-seed-local-stand.mjs (контур+DB-side marker) + запуск на изолированной b7_5_stand; 4 участника, карточки/коллекция, состав/линия, lineup_card_results и player_performance_evaluations (resolved).
- Ratings page: реальные manager/collector расчёты из БД (player_performance_evaluations/card_instances).
- RatingsClient: ART-7.5 podium/gallery композиция (frl-*).
- ToW: локальный demo fixture demo-b831.ts (11 игроков) для visual QA стенда; compute.ts переключён на demo fixture (локальный путь).
- Проверки: tsc PASS, next build PASS (clean). Smoke: 8 страниц открываются, ToW 11 игроков, рейтинги реальные; overflow только map-canvas (предсуществующий).
- Отчёт 40 пар: B75_STAND/B8_3_1_VISUAL_COMPARE_REPORT.html + screenshots_b831/*fact* (5 брейкпоинтов).
- Остаток: полная 1:1 композиция 4-7 и полировка 1-3/8; покадровые эталоны не-1920; ToW demo заменить на продовый источник после согласования.

## 2026-12-22 — P0 hotfix (owner acceptance failed after f005f94)
- Воспроизведено на реальном стенде (авторизованный B75 Tester): клик «Аналитика» в шапке → URL `/analytics`, nav active, но визуально только карта.
- Root cause (доказано): `map-stage` fixed z-index:0 рисуется поверх static-контента; analytics wrapper был static. До `f005f94` видимой была только старая Panel с табами (panel-holder z-index:46), а контент под ней был скрыт; `f005f94` убрал Panel и скрыл всё.
- Фикс: `app/(game)/analytics/page.tsx` wrapper = positioned scroll container (zIndex 46). Коммит `f29fe8e`.
- Проверено: клик по шапке, прямой `/analytics`, cinematic open/skip/Escape, 5 вкладок, закрытие/повторное открытие, F5, трейлер ART-7.7 через «Что нового» → «Линия поля». Console errors 0. Скриншоты `p0fix-01..15`.
- Наблюдение (не фиксировалось): `/matches?tab=active` имеет тот же stacking-класс проблемы (center element = map-canvas) — вне запрошенного фикса, зафиксировано в BUG_REGISTER как наблюдение.

## 2026-12-22 — системный stacking /matches + контракт
- Подтверждён P0: `/matches?tab=active|archive` центр viewport = map-canvas.
- Фикс: единый `.game-page-overlay` класс (globals.css) применён к analytics и matches wrappers. Коммит `ce09d84`.
- 8 экранов 1920 проверены браузером, скриншоты `final-01..08-*` + personal reports.
- Seed усилен идемпотентным auth-contour fix (grants/role) для изолированной БД.
- Причина «Не все клетки загрузились»: 0 rows в `cells`, legacy-v1 season; GameHud предупреждение по условию. Предсуществующее состояние стенда.

