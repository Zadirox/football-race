# B15.4 status (production pipeline failure)

## Факты (без новых внешних SStats запросов)
- Prod DB: `sstats_budget` daily_limit=200, observe_reserved=50 (добавлено), daily_starts used=200 (окно 24ч исчерпано). `player_performance_evaluations`=0, `bonus2_observations`=0.
- До фикса: 28 `bonus2_checks` застряли в `first/incomplete` с выставленным `claim` (освобождены SQL: claim/reason сброшены, next_at=now, attempt=0). 158 были due.
- Внешних HTTP к SStats в этой сессии: 0.

## Первопричины #1802
1. `budgetStopped=true` — срабатывал лимит `maxMatches` (5>=5) при планировании 6-го матча; имя/причина не различали batch-limit и исчерпание бюджета.
2. `httpRequests=0` при ошибках — координатор возвращал 429 при исчерпанном общем дневном бюджете (200/200) до фактического HTTP; счётчик requests не увеличивался.
3. `http:*` — реальный отказ: общий SStats budget исчерпан обычной sync-частью (общая квота, без резерва для observe).
4. `apply:*` — маскировка: ошибка HTTP пробрасывалась как generic `apply:<slotId>`, claim не освобождался, один отклонённый promise переиспользовался для всех слотов матча (каскад).
5. Workflow был зелёным при фактическом провале: route возвращал 200 ok=true.

## Исправление
- `stability.ts`: подтверждение 6ч/24ч (next_at=+first/+second); добавлен `releaseClaim()`; предварительная загрузка отделена от подтверждения.
- `automation.ts`: предварительная shadow-оценка сохраняется сразу (без начислений/score events) если eval отсутствует; подтверждение идёт по due-check (6/24). Реальные ошибки с классификацией (`http:*:http429:...`), освобождение claim, дедуп failed match, stopReason/budgetExhausted/maxMatches/maxExternalRequests/time_budget.
- `sstatsCoordinator.ts` + `client.ts`: lane `observe|sync`; observe использует общий лимит, sync ограничен `daily_limit - observe_reserved` (резерв 50). Миграция `20261227_b154_observe_budget_reserve.sql`, prod колонка добавлена.
- `route.ts`: статусы success/skipped/partial_batch_limit (200) vs budget_exhausted/budget_stopped_with_errors/failed (409/500); фактические счётчики в result.
- `.github/workflows/sync-cron.yml`: manual `workflow_dispatch` mode `observe|sync|all` (observe без параллельного sync).

## Ограничения
- Квота не сбрасывалась, лимит не увеличивался. Новых внешних SStats запросов не выполнялось.
- Legacy сохранён. Автоматические начисления выключены.
- Бюджет сейчас исчерпан (200/200); запуск до окна сброса даст budget_exhausted (красный, не зелёный).
