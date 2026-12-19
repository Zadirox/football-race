# Stage 03 — Server Integration Handoff

Дата: 2026-12-16  
Ветка/worktree: `codex/winter-final` / `C:\Users\shahm\.codex\worktrees\winter-final\football`  
Базовый HEAD до Stage 03: `ceae083d5cb97552ba102cd8d7d9b6b3fa34cda8`  
Резервная точка: tag `stage03-start-ceae083` (локально)

## Объём Stage 03 (фактически сделано)

1. **Server-authoritative publication state для игровых обновлений**
   - Новая таблица `public.game_update_releases` (migration `0028_game_update_releases.sql`).
   - Статусы: `draft | published | withdrawn` (withdrawn = withdrawn/unavailable в БД-политике).
   - Поля: `id` (stable release id, PK), `status`, `published_at`, `sort_order`, timestamps.
   - Контент/арт/секции остаются в типизированном реестре `lib/game/update-releases.ts` (ключ = stable release id). DB хранит только публикационное состояние.
   - Миграция **не публикует** Winter Capital автоматически (безопасно для production apply).

2. **Server-authoritative seen state**
   - Новая таблица `public.game_update_seen` (migration `0029_game_update_seen.sql`).
   - Уникальность: PK `(profile_id, release_id)`.
   - FK на `profiles` и `game_update_releases`.
   - RLS: authenticated select только own; writes через service role / server SQL. Прямые client write grants отозваны.
   - Запись выполняется server action `markGameUpdateSeenAction` → `markGameUpdateSeen`:
     - проверяет auth session (`getViewer()`),
     - проверяет, что release опубликован и доступен (`status='published' and published_at <= now()`),
     - идемпотентный insert `on conflict do nothing`,
     - не принимает profile id от клиента.

3. **История обновлений в реальном UI**
   - `app/(game)/layout.tsx` загружает server-visible releases через `loadVisibleGameUpdatesForViewer()`.
   - `Header`/`GameUpdateEntry`/`UpdateCenter` получают только server-filtered published releases.
   - Черновики/будущие/withdrawn обычному пользователю не возвращаются сервером.
   - История показывает опубликованные релизы (новый сверху), reopen работает.
   - Пустое состояние: кнопка/центр не рендерятся, если published releases нет.

4. **Auto-show политика**
   - Авто-показ только на главной карте (`/`), только newest published unseen release.
   - Показ только в безопасный момент: нет `document.hidden`, нет reward cinematic, нет `gameBusy`, нет `arrivalPending`, нет открытого dialog/modal/arrival scene.
   - Пометка seen — при deliberate close/skip/complete (onClose презентации). Не на mount.
   - Повторные попытки: polling/timeout с backoff-проверкой состояния; Web Lock best-effort для координации вкладок.
   - Нет очереди исторических непрочитанных релизов.

5. **Chapter II arrival (server-authoritative)**
   - Новая таблица `public.season_chapter_arrival_ack` (migration `0030_winter_arrival_ack.sql`), FK на `season_chapter_entries`.
   - Авторитетный факт входа: существующая `season_chapter_entries` (chapter=2, own profile, active large season).
   - `SeasonSnapshot.myWinterArrival` добавлен (персонально для viewer, без shared leakage): `own-first-entry | already-visited | visitor | unavailable`.
   - `ArrivalScene` (существующая, 9.6s) подключена в `GameHud`.
   - Показ только для own-first-entry, только когда карта зимней главы видима/готова и нет busy/pending/roll/cinematic/dialog.
   - Ack server action `acknowledgeWinterArrivalAction` (completed/skipped/reduced-motion), idempotent, owner-checked.
   - `art-unavailable` не ack-ается (можно повторить после reload/исправления), но блокируется повтор в текущем mount, чтобы не было бесконечного цикла.
   - `arrivalPending/gameBusy` DOM flags блокируют auto update/promotion во время pending arrival.

## Безопасность / инварианты

- Нет прямой записи seen/arrival с client-supplied profile id.
- Draft/withdrawn/future не отдаются обычному UI.
- QA маршруты остаются под существующим guard (`winterPresentationEnabled` + NODE_ENV/loopback checks). QA update mode не пишет server seen.
- Миграции additive, sequential (0028-0030), без изменения исторических миграций.
- Production/реальная БД/секреты не использовались.

## Проверки (факт)

- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- `npm run test:run` + PostgreSQL (`WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02`) — PASS, 103 files / 626 tests / 0 skipped.
- Новые тесты:
  - `tests/unit/stage03-update-arrival-contracts.test.ts`
  - `tests/integration/stage03-updates-arrival.postgres.test.ts`

## Локальный acceptance (подготовлено)

Изолированная БД: `postgresql://postgres@127.0.0.1:55459/footballrace_stage03_acceptance` (local loopback, создана локально), migrations 0001–0030 применены.

Команды:
```powershell
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:55459/footballrace_stage03_acceptance'
node scripts/stage03-local-publish.mjs
node scripts/stage03-acceptance-seed.mjs
```

Синтетические IDs (после seed):
- season: `11111111-1111-4111-8111-111111111111`
- playerA: `22222222-2222-4222-8222-222222222222` (chapter II entered, arrival NOT acked, update NOT seen)
- playerB: `33333333-3333-4333-8333-333333333333` (position 10, no chapter II entry)
- playerSeen: `44444444-4444-4444-8444-444444444444` (chapter II entered, arrival acked, update seen)

QA ссылки (при запуске с `FOOTBALLRACE_VISUAL_QA=1` и loopback env):
- `/winter-master-qa/updates?firstVisit=1`
- `/winter-master-qa/updates`
- `/winter-master-qa/arrival`

## Ограничения / ручная приёмка

- Не выполнен полноценный browser e2e с реальным Supabase Auth (в изолированном DB нет GoTrue/Auth сервера). Login-flow на обычном `/` требует локальный Supabase Auth stack.
- Не выполнена ручная проверка реального GPU/аудио/reduced-motion на физическом устройстве.
- Playwright UI click-through в этой сессии не запускался.
- Production публикация Winter Capital не выполнена.

## Остаток (Stage 04+ / ручная проверка)

- Owner manual acceptance: auto-show update, history reopen, no-repeat, multi-tab, reload/offline, own-first-arrival, repeat entry, visitor, chapter II access boundaries, reduced-motion/mobile.
- После приёмки Stage 03: Stage 04 (cosmetics actual delivery scope) — не начинать без отдельного согласования.
- Финальная обязательная QA-матрица должна сохранить Stage 02 physical risks (GPU/audio) как незакрытые, пока не подтверждены владельцем.

## Stage 03.1 addendum (2026-12-16)

- Authenticated isolated acceptance contour prepared: `footballrace_stage03_auth` + GoTrue/PostgREST/gateway/Next (32390/32391/32393/32394/32396). No production.
- Added migration `0031_game_update_auto_show_claim.sql`: idempotent auto-show claim to prevent double visual show across independent contexts/devices. Does not mark release seen.
- Fixed ordering bug: `overlayViewer` now preserves viewer-personal `myWinterArrival`; arrival auto-show retries safely after temporary blocking modal.
- Auto-show rule tightened: only newest published release can auto-show; never open old unread backlog when newest is seen.
- E2E (real UI, Playwright MCP + DB assertions) covered: login, update auto-show/close/seen/reload/relogin/clear-storage/reopen/independence, next release publish+history, old-unread-no-autoshow, no drafts/future/withdrawn, real roll I->II, arrival scene, skip/ack, no repeat, promotion after arrival no deadlock/no double reward, double visual auto-show fixed.
- Remaining owner/manual: physical GPU/audio/reduced-motion/mobile real device, final visual acceptance. Stage 04 not started.

