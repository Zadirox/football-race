# OPENCODE STAGE 01 — Итоговый отчёт (фактический, technical closure pass)

Дата: 2026-12-15  
Ветка/worktree: `codex/winter-final` / `C:\Users\shahm\.codex\worktrees\winter-final\football`  
Исходный HEAD (начала Stage 01): `72647c9fbb0042c3d867000a78902a73ed10c413`  
HEAD до этого прогона: `4159ef36d815bac7c3b4aaaf84ddd3e92d586df6`  
Итоговый HEAD (code+docs, после этого прогона): см. `git log -1 --oneline` (ожидаемо docs commit поверх `8747ca9` + `30fbfba`)  
Backup: `codex/winter-final-backup-72647c9` (не трогался)

## 1. Исходный / итоговый HEAD
- Исходный (Stage 01): `72647c9`
- До этого прохода: `4159ef3`
- Коммиты этого прохода: `30fbfba` (test: isolate postgres regression runs and allow clean regression db), `8747ca9` (fix(winter): adapt exclusive aura to zoom with protected screen-size cap), плюс docs commit с этим отчётом/evidence.

## 2. Причина и результат исправления регрессионной БД
**Причина (подтверждённая):** интеграционные postgres-тесты использовали одну общую регрессионную БД `footballrace_regression` и запускались параллельно (Vitest default). Несколько тестов создают активные сезоны (`status='active'`) и читают снимок сезона; `winter-roll.postgres.test.ts` также использует общий singleton `db()` и вызывает `closeDb()` в finally. При параллельном запуске это давало гонки/чужой active season (ранее наблюдалось несовпадение ожидаемого season id). При прерванном/таймаутном прогоне cleanup мог не завершиться, оставляя активные test seasons в DB; повторный прогон ломался на ожидании конкретного active season. Дефолтный timeout Vitest 5000ms был пограничным для `winter-roll` под контенцией (наблюдался 5027ms/timeout в отчёте прошлого прохода).

**Исправление:**
- Подготовлена новая чистая изолированная регрессионная DB на локальном PostgreSQL: `footballrace_regression_stage01` @ `127.0.0.1:55459` (fixture `tests/integration/supabase-fixture.sql` + 26 миграций по порядку). `footballrace_real_auth` не использовалась.
- Guard в postgres integration tests изменён безопасно: localhost + имя DB с префиксом `footballrace_regression*` (реальная DB не допускается). Это позволяет использовать чистую изолированную regression DB без доступа к real_auth.
- `vitest.config.mts`: `fileParallelism: false` (последовательный прогон файлов) для устранения cross-file гонок по active season/shared db singleton.
- Таймауты не увеличивались, assertions не ослаблялись.

**Результат:** полный `npm run test:run` с `WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage01` = **86 files / 573 tests / 0 skipped PASS** (подтверждено после VFX/test изменений и после production build).

## 3. Результаты серверных тестов достижения
`tests/integration/winter-trials.postgres.test.ts` (PASS, чистая regression DB):
- Переход 0->1 после первой победы: PASS.
- Переход 1->2 после второй победы (bronze): PASS.
- Последовательный прогресс до 7: PASS.
- Rollback не фиксирует 7->8: PASS.
- Переход 7->8 при финальной победе: PASS.
- Однократная выдача diamond/cosmetic (concurrent credit retries): PASS.
- Duplicate win после 8/8 не выдаёт повторно: PASS.
- Pending reward scene формируется (unseen grant -> `reward_scene_pending=true`, equipped=false): PASS.
- Серверная выдача и просмотр сцены независимы (mark-seen не отзывает grant/equip): PASS.
- Две параллельные отметки просмотра (two-tabs mark-seen race) идемпотентны, pending снимается: PASS.
- Ручной equip/unequip после просмотра не создаёт повторный pending и не создаёт повторную выдачу (grant count остаётся 4): PASS.
- RLS/ownership checks (чужой пользователь не может читать/экипировать чужую ауру): PASS.

## 4. Результаты проверки автоматической сцены
- Code path (проверено кодом): `WinterEggsLayer` получает `secretHunterRewardUnlocked` через `onRewardUnlocked` от trial hotspots (включая `chimneySanta`) и открывает cinema после закрытия presentation/result (`rewardCinemaPending` effect). `ChristmasThiefReward` авто-открывает pending first-view на achievements page.
- Browser E2E полного 1->2 / 7->8 прогона в обычном UI: **NOT TESTED** (интерактивные мини-игры). Серверная часть и состояние pending подтверждены интеграционным тестом.

## 5. Экипировка без перезагрузки
- Server action `equipChristmasThiefAuraAction`: пишет DB (`setChristmasThiefAura`), `invalidateSeasonSnapshotCache()`, `revalidatePath('/', 'layout')`. Client `ChristmasThiefReward` вызывает `router.refresh()` после equip/close. Code path: PASS.
- Server-side persistence/идемпотентность equip/unequip и pending-scene independence: PASS (integration test).
- Реальный browser сценарий (экипировка/снятие/возврат на карту/без reload/после повторного входа/видно второму игроку): **NOT TESTED** (нужна ручная приёмка обладателем ауры). Не заявляю UI-обновление без reload подтверждённым только по наличию `router.refresh()`.

## 6. Таблица измерений ауры до/после
Источник: `docs/winter-capital/evidence/stage01/aura-adaptive-measurements.json` (детерминированный `getVfxReadability`, без визуального анализа моделью).

| Состояние | scale (к ширине токена) | glow/ring weight | arc alpha factor | particles factor | secondary factor |
|---|---:|---:|---:|---:|---:|
| До (фикс.) | 1.15 на всех zoom | far=1.04 (усилен) / play=1.02 / close=1.00 | far-ветка=0.72 | far скрыты, но профиль давал 0.30; close=1.0 | crown скрыт на far; ice скрыт на far/play |
| После, zoom 0.9 (far) | 0.92 | 0.52 | 0.42 | 0.0 | 0.0 |
| После, zoom 1.2 (far) | 0.924 | 0.522 | 0.422 | 0.003 | 0.0 |
| После, zoom 1.78 (far edge) | 0.971 | 0.588 | 0.488 | 0.129 | 0.109 |
| После, zoom 2.5 (play) | 1.045 | 0.737 | 0.638 | 0.402 | 0.423 |
| После, zoom 3.5 (play/close) | 1.102 | 0.894 | 0.805 | 0.736 | 0.784 |
| После, zoom 4.8 (close) | 1.15 | 1.0 | 0.92 | 1.0 | 1.0 |

Protective cap: `maxScale=1.18`.

## 7. Реализованный механизм адаптивных VFX
- Использована существующая система `getVfxReadability`/profile (вариант A) + защитный cap (из B) внутри того же механизма. Второй независимый механизм масштабирования не создан.
- `WinterMapAuras.tsx`: world-scale = `tokenWorldWidth * profile.auraScale`; zoom вычисляется из текущего map transform/cover; profile передаётся в `AuraEngine.update()`. Double scaling отсутствует (пропорция только к ширине токена).
- `AuraEngine.ts`: glow/ring weight, arc alpha, secondary visibility (crown/ice/extra arcs/snow) и particle budget используют profile factors. Canvas/геометрия/материалы не пересоздаются на zoom; меняются uniforms/transform/visibility.
- `profile.ts`: `MAP_AURA_READABILITY_TUNING` для художественной настройки (без правки шейдеров). 
- Ограничение: обычные 6 аур 01–06 рендерятся master-vfx Aura61 bundle (не этот engine); механизм проверен/применён на exclusive aura path. Совместимость без регресса подтверждена typecheck/build и отсутствием изменений в master-vfx bundle.

## 8. Техническая готовность 25 предметов
| Slot | IDs | Ресурсы/IDs | Browser per-item | Статус |
|---|---|---|---|---|
| token | token-01..06 | 6/6 GLB есть в `public/art/cosmetics/v6/tokens` | NOT TESTED | PARTIAL |
| dice | dice-absolute-zero/magma/emperor/matrix/christmas/singularity | 6/6 GLB есть в `public/art/cosmetics/v6/dice` | NOT TESTED | PARTIAL |
| trail | trail-01..06 | IDs в catalog/effects + master-vfx trail bundle присутствует | NOT TESTED | PARTIAL |
| aura | aura-01..06 | IDs в catalog/effects + Aura61 bundle присутствует | NOT TESTED | PARTIAL |
| aura | christmas-thief | server ownership/equip + map engine + scene wiring + adaptive profile | server integration PASS; browser NOT TESTED | PARTIAL |

Ограничение Stage 01: server-side ownership обычной косметики отсутствует (по плану Stage 02), поэтому полноценный player-owned per-item браузерный сценарий для всех 25 не закрыт.

## 9. Результаты полного регресса
- `npm run typecheck`: PASS.
- `npm run build`: PASS.
- Full Postgres regression (`WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage01`): **86 files / 573 tests / 0 skipped PASS**.
- QA routes: 32294 = 200/200/200/200/200/200/200; 32296 = 404/404/404/404/404/404/404.
- Disabled WebGL smoke (Playwright+Chrome, login, 32296/32294): no page errors, no React #310/#418. Enabled WebGL smoke: same, no errors.
- Sites restarted after last code change: mirror.py sync + restart 32296/32294; 32296/32294 login 200.

## 10. Оставшиеся ручные проверки владельца
- Реальная победа 1->2 в обычном UI.
- Реальная победа 7->8 Santa в обычном UI.
- Авто-запуск сцены после закрытия победного trial result (map) и на achievements.
- Reload до/после просмотра, две вкладки, no repeat auto after viewed.
- Ручной повтор сцены без повторной выдачи.
- Экипировка/снятие exclusive aura без reload + возврат на карту + повторный вход + второй игрок.
- Визуальная оценка ауры на 3 zoom уровнях и 2 разрешениях (художественное решение за владельцем/Шмакадеком).
- Персональная per-item визуальная приёмка 25 предметов.

## 11. Рабочие ссылки
- Игра (актуальная): `http://127.0.0.1:32296/login`
- QA (актуальная): `http://127.0.0.1:32294/login`
- Master: `http://127.0.0.1:32194/`
- Панель приёмки: `E:\topprojects\FootballRace-Handoff\final-review\STAGE01_OWNER_ACCEPTANCE_PANEL.html`
- Evidence: `docs/winter-capital/evidence/stage01/` (measurements, webgl smoke, aura QA screenshots, badge compare)

## 12. Готовность к Stage 02
**Технически частично готово.** Закрыты: чистая изолированная регрессия (0 skips), server-side доказательства achievement/aura grant/pending/mark-seen/equip persistence, VFX adaptive base (tunable), build/typecheck/full tests, QA routes isolation, disabled WebGL smoke без React ошибок. Не закрыты браузером: реальные 1->2/7->8 UI прогоны, live equip UI без reload на обладателе, per-item 25 cosmetics browser matrix. Stage 02 не начинался.
