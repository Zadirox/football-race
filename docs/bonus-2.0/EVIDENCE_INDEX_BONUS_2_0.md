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