## Текущая итерация (HOTFIX 047.8 — восстановление наград зимних испытаний 8/8)

- ТЗ: задача пользователя HOTFIX 047.8 (P0). Правила: `AGENTS.md`.
- Рабочая копия: `E:\topprojects\football\tmp\worktrees\hotfix-0478-winter-reward-recovery`
- Ветка: `hotfix/0478-winter-reward-recovery`
- Базовый коммит: `f5d96b2` (`origin/frontend-finish`, production HEAD).
- Ограничения: не менять production-БД, не push/deploy до разрешения; не сбрасывать прогресс/ауру/достижения; не требовать повторного прохождения; без полной регрессии.

### Чек-лист
1. [in_progress] Диагностика Захара/затронутых (код+SQL-готовность). 
2. [pending] Первопричина подтверждена доказательствами.
3. [pending] Системный фикс выдачи (идемпотентно).
4. [pending] Идемпотентное восстановление для всех пострадавших (кодовый self-heal + SQL для владельца).
5. [pending] Целевые тесты + tsc + build.
6. [pending] Документация + фиксация для переноса в B12.

### Диагностика (код)
- Симптом: 8/8 пройдено, достижение/финальная сцена/аура есть, нет сундука Санты и бонуса персонализации первого подарка.
- Контракт кода: 8/8 даёт алмаз «Охотник за секретами» (косметическая аура) + основа NY2027 `secret_hunter` => сундук Санты (`santa_gift`, triumph chest) + при первом полученном подарке Санты обязательный бонус персонализации применяется при явном открытии сундука.
- Механизм: `creditVerifiedTrialWin` засчитывает победу, пишет прогресс достижений (аура) и при новом переходе 8/8 вызывает `awardNewYearFoundation(secret_hunter)`.
- ROOT CAUSE (подтверждено кодом 047.6): `finalizeWonAttemptAtomically()` атомарно вставляет строку победы в `winter_trial_wins` через CTE, затем вызывает `creditVerifiedTrialWin()`. Но `creditVerifiedTrialWin()` считает «новый переход» только если САМ вставил строку победы (`INSERT ... RETURNING`). После CTE вставка возвращает пусто => `isNewWinTransition=false` => аура/прогресс начисляются, а выдача сундука Санты пропускается. Ошибка тихо маскируется (award в try/catch). Reconcile также не выдаёт сундук Санты.
- Затронуты: все игроки, у кого 8/8 победа была зафиксирована через 047.6 атомарный путь и у кого нет `new_year_campaign_foundations`/santa_gift chest для `secret_hunter`; также возможны старые случаи с прерванной доставкой (foundation без chest_id).
- Доступ к production БД отсутствует (нет credentials) — фактическая выборка по Захару/всем 8/8 не выполнена; подготовлены read-only SQL запросы.

### Следующий шаг
- Внести системный фикс + self-heal + тест.

### Результат
- Кодовый фикс внесён (системный, идемпотентный).
- Root cause: HOTFIX 047.6 атомарно вставлял win row в CTE (`finalizeWonAttemptAtomically`), затем `creditVerifiedTrialWin()` считал "новый переход" только по собственной вставке win row. Так как win row уже был вставлен CTE, `isNewWinTransition=false` и ветка выдачи сундука Санты пропускалась; аура/прогресс при этом начислялись. Это даёт ровно симптом Захара.
- Исправление: `creditVerifiedTrialWin` теперь выдаёт/доделывает Санта-награду при подтверждённой выигранной попытке и прогрессе >=8 (идемпотентно), а не только когда win row вставлен именно этой функцией. Добавлен `ensureSecretHunterSantaReward()` + recovery в `reconcileWinterTrialProgress()` и self-heal в `getMyWinterTrialProgressAction()` (при открытии прогресса 8/8 с pending/потерянной наградой).
- Что восстанавливается: запись основания `secret_hunter` (NY2027) и сундук Санты (`triumph_chests`, `santa_gift`, source `ny2027:secret_hunter`). Дубликаты не создаются (`on conflict`/идемпотентные проверки). Бонус персонализации первого подарка Санты не выдаётся отдельным сундуком: он применяется штатно при явном открытии первого полученного подарка Санты (существующая логика `ensureSantaMandatoryBonusApplied`), поэтому после восстановления сундука Санты игрок получит его при открытии без повторного прохождения.
- Проверка "всех игроков 8/8": прямой доступ к production БД отсутствует в окружении (секретов нет). Подготовлены read-only SQL и идемпотентный скрипт `scripts/recover-winter-8of8-rewards.ts` (`--dry-run` / `--apply`).

### Проверки (факт)
- `vitest run tests/unit/winter-trial-progress-read.test.ts tests/integration/winter-trial-santa-8of8.postgres.test.ts` — PASS: 1 file passed, 1 skipped (integration skipped: no WINTER_CAPITAL_TEST_DB); 3 passed / 2 skipped.
- `npx tsc --noEmit --pretty false` — PASS.
- `npm run build` — PASS (Next 15.5.9).

### Файлы
- `lib/repo/winter-trial-progress.ts` (root cause fix + idempotent recovery)
- `lib/actions/winter-trials.ts` (self-heal on progress read)
- `tests/integration/winter-trial-santa-8of8.postgres.test.ts` (regression case 047.6 CTE path)
- `scripts/recover-winter-8of8-rewards.ts` (dry-run/apply recovery)
- docs обновлены.

### Ограничения / риски
- Production БД не изменялась. Захар и другие пострадавшие не проверены фактическим SQL на prod (нет доступа).
- После деплоя self-heal сработает при открытии прогресса зимних испытаний / повторном заходе в испытание / любом подтверждённом credit-пути; для массового восстановления без ожидания визита игрока использовать скрипт (только с разрешения владельца).
- "Сундук персонализации" как отдельная сущность в коде не существует; фактическая сущность — сундук Санты + обязательный бонус персонализации первого подарка при открытии. Это соответствует текущему контракту кода/теста.

### Следующий шаг (после разрешения владельца)
- Разрешение на push/deploy. После деплоя: выполнить dry-run скрипта на production DB (read-only) для списка пострадавших, затем при необходимости `--apply` (идемпотентно) или подтвердить self-heal. Обязательно перенести фикс в B12.
- PG integration (local 127.0.0.1:55459, isolated DB `footballrace_regression_hotfix0478` from template `footballrace_regression_hotfix0476`): 2/2 PASS (`winter-trial-santa-8of8.postgres.test.ts`). Log: `E:\topprojects\football\tmp\hotfix-0478-pg-vitest4.txt`.
