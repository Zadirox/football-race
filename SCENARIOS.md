# SCENARIOS (FullDev 04.6.1-04)

Сценарии воспроизводятся на изолированной локальной БД/контуре. Реальные аккаунты/production не используются.

## 0) Предусловия
- Локальный PostgreSQL доступен (рекомендуемый порт 55459, loopback).
- Применены миграции (`supabase/migrations` по порядку) на пустую/выделенную БД.
- Локальный auth contour поднят (GoTrue + gateway), см. `ENVIRONMENT.md`.
- Приложение запущено с env, указывающими на эту БД и локальный auth.

## A. Быстрый smoke (проверка пакета)
1. `npm ci`
2. `npx tsc --noEmit -p tsconfig.json`
3. `npx vitest run`
4. `npm run build`
5. Запустить app + открыть `/login`, `/`, `/collection`, `/ratings` — страницы отдаются (HTTP 200 в smoke).
6. Войти синтетическим пользователем (seed) и открыть `/collection`.

## B. Stage 04.6 acceptance (витрина сундуков / наград)
Seed: `scripts/stage046-acceptance-seed.mjs` (создаёт сезон `stage046-acceptance` и синтетических пользователей; loopback-only).

Пароль для созданных пользователей задаётся env `STAGE046_PASSWORD` (по умолчанию в скрипте — тестовый локальный пароль; менять при необходимости).

| Аккаунт (email) | Сценарий |
|---|---|
| promo-map@example.test | Повышение на карте (chapter 2, promotion-offer), сундук через карту |
| chest-lvl1@example.test | Доступный сундук I (promotion) |
| chest-lvl2@example.test | Доступный сундук II (promotion) |
| chest-lvl3@example.test | Доступный сундук III (promotion) |
| chest-lvl4@example.test | Доступный сундук IV (promotion) |
| upgrade-1-4@example.test | Неожиданное повышение I -> IV (achievement_threshold) |
| santa-gift@example.test | Подарок Деда Мороза (santa_gift, II) |
| history-replay@example.test | Завершённый сундук (racer_pack) — история/повтор сцены |
| draft4@example.test | Сундук IV в pending_choice/scout_draft — возобновление драфта |
| cosmetics@example.test | Косметика разных редкостей |
| stage046-admin@example.test | Админ (служебный) |

Проверки:
- Login -> `/collection` -> открыть сундук -> сцена/skip -> выбор награды.
- История: у `history-replay` открыт завершённый сундук (повтор без повторной выдачи).
- Draft: у `draft4` pending_choice/scout_draft — возобновление.
- Карта/повышение: у `promo-map` есть promotion-offer на карте.

## C. Stage 03 isolated (arrival/update/promo)
Seed: `scripts/stage03-auth-seed.mjs` (создаёт сезон `stage03-e2e` и пользователей для arrival/update/promo).

Полезные аккаунты: `e2e-arrival-a/b`, `e2e-update`, `e2e-promo`, `owner-*` (см. вывод скрипта).

## D. P1 discovery (находка 139-142)
- На acceptance DB сезон `large-season-v1`. Проверено SQL-доказательством: eligible player (pos=83, role=player) проходит discovery check; chapter-1 (pos=10) получает ограничение по позиции.
- Для browser-подтверждения: войти пользователем с позицией в нужной главе и кликнуть по пасхалке на обычном маршруте; ожидать non-spoiler сообщение при недоступности или запуск при доступности.

## Ограничения
- Полный browser+PG пакет 03 v2 (A0/A1/C1/B2) не закрыт в этой передаче; см. `OPEN_ITEMS.md`.
- Любые проверки делать только на синтетических данных/локальной БД.
