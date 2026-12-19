# ENVIRONMENT (FullDev 04.6.1-04)

## Что это
Локальная изолированная среда для проверки/разработки FootballRace (Next.js 15 + PostgreSQL + локальный Supabase/GoTrue auth contour).

## Версии (фактические на момент упаковки)
- Node.js: v24.16.0 (проверено)
- npm: 11.13.0 (проверено)
- Next.js: ^15.5.0 (package.json)
- PostgreSQL tooling: psql 18.6 (локально)
- OS проверки: Windows (фактический запуск). Linux: команды аналогичны, фактический Linux-run не выполнялся.

## Внешние зависимости
- Node.js + npm.
- PostgreSQL (локально). Docker **не требуется**; Docker не использовался в этой проверке.
- Для реального входа через штатный контур: GoTrue (supabase-auth) + небольшой gateway (Node). Можно использовать существующий `supabase-auth`/`postgrest` runtime (Windows binaries присутствовали в локальной среде владельца; в пакете есть helper-скрипты и шаблон). Для Linux нужны Linux-бинарии GoTrue/PostgREST.
- Сетевой доступ не нужен для сборки при наличии npm cache/зависимостей; `npm ci` может требовать доступ к npm registry.

## Переменные окружения (пример, синтетические значения)
См. `.env.example`. Минимально для локального запуска:
- `SUPABASE_URL=http://127.0.0.1:32390` (локальный gateway)
- `SUPABASE_ANON_KEY=<локальный anon key>`
- `SUPABASE_SERVICE_ROLE_KEY=<локальный service role key>`
- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:32390`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY=<локальный anon key>`
- `DATABASE_URL=postgresql://postgres@127.0.0.1:55459/<db_name>`
- `SUPABASE_DB_URL=<тот же DATABASE_URL>`
- `WINTER_TRIALS_ENABLED=true` (для проверки winter/trials сценариев)
- `WINTER_TRIUMPH_CHESTS_ENABLED=true` (для сундуков)
- `WINTER_PROMOTIONS_ENABLED=true` (по необходимости)
- `WINTER_TACTICAL_INVENTORY_ENABLED=true` (по необходимости)
- `WINTER_COSMETICS_ENABLED=true` (по необходимости)
- `WINTER_NEW_YEAR_2027_ENABLED=true` (по необходимости)
- `SSTATS_ENABLED=false`

Важно: `.env*` с реальными секретами в пакет не включаются. Ключи/пароли генерировать локально.

## Подготовка БД (изолированная)
1. Создайте **новую** пустую БД на локальном PostgreSQL (loopback). Не используйте production/чужие БД.
2. Примените миграции по порядку из `supabase/migrations/*.sql` (41 файл, порядок по имени).
   - Windows (пример, psql): `psql -h 127.0.0.1 -p 55459 -U postgres -d <db_name> -f supabase/migrations/<file>.sql`
   - Linux: аналогично через `psql`.
3. (Опционально) Загрузите справочные данные, если нужны полные card_sets/cards: `npm run load:reference-data` (требует корректный `DATABASE_URL`; проверьте источник данных в скрипте перед запуском).
4. Создайте синтетического админа/сезон при необходимости:
   - `npm run bootstrap:admin` (нужны `BOOTSTRAP_ADMIN_*` env)
   - `npm run bootstrap:season`

## Локальный auth contour (реальный вход, без обхода проверок)
Используется локальный GoTrue + gateway (как в stage03/stage046):
- GoTrue слушает `127.0.0.1:32391`
- Gateway слушает `127.0.0.1:32390` и проксирует `/auth/v1/` на GoTrue
- Параметры `GOTRUE_JWT_SECRET`, anon/service keys должны быть сгенерированы локально (см. `local-auth/README.md` и `scripts/stage03-auth-seed.mjs`/`scripts/stage046-acceptance-seed.mjs`).

Минимальная схема:
1. Сгенерируйте локальные ключи/секрет (JWT secret + anon + service_role) и сохраните их в локальный файл vars (не коммитить).
2. Запустите GoTrue с env на вашу изолированную БД (schema `auth`).
3. Запустите gateway (`local-auth/gateway.mjs`).
4. Запустите seed-скрипт сценария (создаёт auth users через GoTrue Admin API + игровые данные в БД):
   - `node scripts/stage046-acceptance-seed.mjs --vars <path-to-vars.json>` (env: `DATABASE_URL`, `SUPABASE_URL=http://127.0.0.1:32390`)

Примечание: в репо есть helper-скрипты stage03/stage046 с дефолтным путём vars владельца; передавайте `--vars`/env явно.

## Запуск приложения
- Установка: `npm ci`
- Dev: `npm run dev -- --hostname 127.0.0.1 --port 32411` (пример свободного порта)
- Build: `npm run build`
- Start: `npm run start -- --hostname 127.0.0.1 --port 32411`

Для проверок dev/build используйте отдельные копии/порты и не перезаписывайте чужую активную `.next`.

## Проверки (минимум)
- `npm ci`
- `npx tsc --noEmit -p tsconfig.json`
- `npx vitest run`
- `npm run build`
- Runtime smoke: `/login`, `/`, `/collection`, `/ratings` (HTTP 200), login синтетическим пользователем, одна транзакция награды, F5, старт находки (см. SCENARIOS.md).

## Linux
Команды те же. Нужны Node/npm/PostgreSQL и Linux-бинарии GoTrue/PostgREST для auth contour. Фактический Linux-run в этой упаковке не выполнялся.
