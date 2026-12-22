# B8.4 Journal


## 2026-12-22 — аудит интеграции ART-7.5 (root-cause recovery)

- Сопоставлены ART-8 исходники (final 7.5 HTML, compact/build.py, section CSS, 04/05/06 assets) с React-реализацией.
- Root cause: база ART-7.5 (полные стили секций) не была подключена; подключались только compact overrides; leaders/team импортировались после compact. Assets (stadium/arena/crests/people) отсутствовали. MatchesClient рендерил stadium-board.module DOM.
- Фиксы: base CSS извлечены из final 7.5 HTML (scoped по fr-analysis/fra/mc/frl/fr-team/t-*), импорт base->compact, assets скопированы в public, MatchesClient переведён на mc-* DOM (data-логика сохранена), seed фикс matchday_matches.
- Проверки: tsc PASS, build PASS. Smoke 1920: 8 экранов + личные отчёты видимы, не под картой. Скриншоты b84-*.png.
- Остаток: полная 1:1 визуальная доводка всех 8 экранов к эталону, side-by-side 8x5, 1280/390, повторный cinematic/trailer smoke.
