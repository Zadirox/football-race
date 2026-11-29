# Working State

## Current goal
2026-11-29: срочный фикс отсутствующего матча Барселоны — матч команды из белого списка в домашней лиге должен попадать в расписание всегда.

## Completed
- **Legendary club reveal video (2026-11-27)**: `components/cards/PackOpenReveal.tsx` + `public/videos/legendary-reveals/` (29 mp4) + `public/packs/` art. Коммиты: `7b9c042`, `6c0a22a`, `f43b9ed`.
- **Prod bugfix legendary video (2026-11-27, committed/pushed `9399783`)**: probe timeout очищался после успешного metadata, из-за чего видео считалось недоступным до рейтинга; фикс — cleanup очищает timeout, timeout увеличен до 12s.
- **Live stats wipe fix (2026-11-28, committed/pushed `6377219`)**: `lib/repo/sync.ts` `quickUpdateInScopeMatch` больше не затирает minute/stats null-значениями из fallback-обновления; использует `coalesce` для minute и подробной статистики. Проверки: `npx tsc --noEmit` OK, `npm run test:run` 37 files / 411 tests.
- **Club sync resilience (2026-11-28, committed/pushed `6377219`)**: приоритизация comps без матчей в окне, одна короткая повторная попытка после таймаута/ошибки, логирование добора/неуспеха.
- **Ligue 1 roster hotfix (2026-11-28, committed/pushed `b383897`)**: добавлены Lorient/Troyes/Le Mans в FL1 domestic roster; локальный sync подтянул ПСЖ — Лорьян (FD 559614 / sstats 1552835, in_scope matchday 2026-11-28).
- **Whitelist domestic scope fix (2026-11-29, local, user chose option A)**: `isClubMatchAllowedForCompetition` теперь разрешает матч в whitelist_only соревновании, если хотя бы одна сторона в whitelist (включая домашние лиги). Причина: «Депортиво — Барселона» (PD, 2026-11-29 15:15Z, FD 564766 / sstats 1570465) был в источнике/БД, но не попадал в расписание из-за fail-closed roster-проверки соперника. Дополнительно добавлен `Deportivo`/`Deportivo La Coruna` в `team-names` для устранения suspicious unknown_team. После локального sync (с явным подтверждением) FD матч прикреплён к matchday 2026-11-29, in_scope=true. Проверки: `npx tsc --noEmit` OK, `npm run test:run -- tests/unit/data.test.ts tests/unit/club-whitelist-matching.test.ts` OK (2 files / 21 tests).
- **Test legendary packs (2026-11-27, explicit DB approvals)**: выданы/очищены тестовые легендарные клубные паки/карточки для Малека, Клыка, Димасика, Серхио; pack `00000000-0000-0000-0000-00000000a999` и grants остаются в БД.

## Decisions confirmed (user, this task)
- 2026-11-27: легендарное видео A/A/A/A; pack art C/B/A; commit/push подтверждения; DB test-pack выдачи/удаления по явным подтверждениям.
- 2026-11-28: подтверждён фикс пропадающей статистики; выбран вариант A для добора club comps; подтверждён commit/push обоих фиксов (`6377219`); подтверждён локальный sync; подтверждено добавление FL1 roster и commit/push (`b383897`).
- 2026-11-29: пользователь сообщил, что матч Барселоны в whitelist должен попадать всегда. Предложены варианты A/B; **выбран вариант A** — матч команды из белого списка в синхронизируемой домашней лиге всегда в scope. Явное подтверждение: «да, запускай синк и коммить/пушь».

## Not done / risks / approvals pending
- Текущие локальные изменения (scope fix + team-names + test + WORKING_STATE) будут закоммичены/запушены по уже полученному явному подтверждению.
- sstats строка `1570465` Deportivo La Coruna vs Барселона существует, но не прикреплена к matchday; FD строка `564766` прикреплена и in_scope=true — нужно мониторить, не создаёт ли это дубль/путаницу в UI/синке.
- Betis-Rayo (sstats 1570463, in-scope 2026-11-28) имел обнулённую подробную статистику из-за fallback wipe; фикс предотвращает повтор, восстановление зависит от успешного sync.
- Временный тестовый пак `00000000-0000-0000-0000-00000000a999` и grants остаются в БД; удалять только по явному подтверждению.
- Dirty/unrelated worktree items remain (не трогать): `docs/superpowers/specs/2026-11-22-board-phase1-pack-choice-and-new-mechanics-design.md`, `lib/game/board.ts`, `tests/unit/board.test.ts`, `.playwright-mcp/`, `tmp/`, `клубы/`, `сборные/`, `public/packs/*.orig.png`.

## Next step
- Закоммитить и запушить scope/team-names/test/docs изменения по уже полученному явному подтверждению.
- После деплоя проверить, что «Депортиво — Барселона» отображается в расписании на проде и мониторить sync на дубли/подозрительные матчи.
