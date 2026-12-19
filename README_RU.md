# FootballRace 04.6.1-04 — FullDev (передача основной разработки)

## Назначение
Самодостаточный комплект исходной базы для продолжения разработки (передача Шмакадеку). Содержит код/ассеты/миграции/тесты/документы на подтверждённой базе (см. `BASE.json`), без `.git/.next/node_modules/.env*`/секретов/реальных данных.

## Состав (внутри пакета)
- Исходный код приложения (Next.js/TS), `app/`, `components/`, `lib/`, `public/`, `tests/`, `scripts/`, `supabase/migrations/`, `vendor/`, конфиги.
- `BASE.json` — зафиксированная база (HEAD/tree/версии/lockfile hash/миграции/пересечения).
- `ENVIRONMENT.md` — окружение, env, запуск/остановка, PG/auth.
- `OWNERSHIP.md` — границы ответственности.
- `OPEN_ITEMS.md` — незакрытые пункты (честно).
- `SCENARIOS.md` — сценарии проверки.
- `CONTRACT_DELTA.md` — дельта контрактов 04.6.1-03.
- `transfer.py` — упаковка/проверка/восстановление (лимит 280 000 000 байт на файл).
- `SHA256SUMS.txt` — контрольные суммы файлов внутри этого пакета (будет сгенерирован перед упаковкой).

## Как восстановить из transfer-частей
Передача может быть разбита на части (`FR_*.zip`) + `FR_manifest.json` (лимит 280 000 000 байт на каждый файл).

Проверка/восстановление (Python 3.9+; на Windows можно `py -3`):
```bash
python3 transfer.py restore <папка-с-частями>/FR_manifest.json restored.zip
```
Команда запускается в папке, где лежат `FR_manifest.json` и все `FR_*.zip`. Скрипт проверяет порядок/размеры/SHA-256/CRC и собирает исходный ZIP.

После восстановления:
1. Проверьте SHA-256 восстановленного ZIP по значению из отчёта/списка передачи.
2. Распакуйте `restored.zip` в новую папку.
3. Проверьте `SHA256SUMS.txt` внутри распакованного пакета.

## Быстрый запуск (Windows / Linux)
См. `ENVIRONMENT.md`. Кратко:
```bash
npm ci
# настроить .env (локальный PG + локальный auth) по .env.example / ENVIRONMENT.md
npm run build
npm run dev -- --hostname 127.0.0.1 --port 32411
```
Перед запуском примените миграции на изолированную локальную БД и поднимите локальный auth contour.

## Что проверено (факт, Windows, изолированная среда)
- `npm ci` на извлечённой копии: PASS (node v24.16.0 / npm 11.13.0).
- `npx tsc --noEmit -p tsconfig.json`: PASS.
- `npx vitest run`: PASS (104 passed, 18 skipped; 691 tests passed, 24 skipped).
- `npm run build`: PASS (Next.js 15.5.9).
- Runtime smoke на извлечённой копии (`next start`, порт 32411, acceptance DB `footballrace_stage046_acceptance@127.0.0.1:55459`, локальный auth contour 32390/32391): `/` 200, `/login` 200, `/collection` 200, `/ratings` 200.
- Реальный локальный вход через GoTrue password grant (локальный контур): PASS (access token получен для синтетического пользователя).
- Одна server-side reward transaction (open/read path) через реальный код репозитория на изолированной БД: PASS (openTriumphChest вернул стабильный state).
- `git status` на базе: clean. PG 55459 восстановлен штатной командой `pg_ctl -w start`; 5432/production не использовались.

Не проверено: полный browser+PG сценарный пакет 03 v2 (A0/A1/C1/B2), фактический Linux-run, визуальная/художественная приёмка, И1/04.7.

## Важно
- Не использовать production/реальные данные/секреты.
- Не применять к production/5432.
- И1/04.7 не начаты.
- Известные незакрытые пункты — в `OPEN_ITEMS.md`.
