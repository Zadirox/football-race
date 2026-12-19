# OPENCODE STAGE 02 — Отчёт

Дата: 2026-12-15  
Рабочая папка: `C:/Users/shahm/.codex/worktrees/winter-final/football`  
Ветка: `codex/winter-final`

## 1. Исходный / итоговый HEAD, backup, clean status, коммиты

- Исходный HEAD (чистая база Stage 02, до коммита спеки): `2b3fbbbc6873e4d11da080b17a39c5f3a3830a7b` (short `2b3fbbb`).
- Backup (существующий Stage 01): `codex/winter-final-backup-72647c9` (не изменялся).
- Backup ссылки Stage 02 (чистая база): `codex/winter-final-stage02-base-2b3fbbb`.
- Итоговый HEAD (код): `c6fbac3f4de69a8be9f7fbffb7e270d0d2317eab`. Итоговый HEAD (включая docs): `b491956805752d7e73f7e6891d3d91217c429504`.
- `git status --short`: чисто после финального docs commit.

Коммиты по блокам:
- `9a4e7cc` `docs: add OpenCode Stage 02 spec` (владелец-спека сохранена отдельным док-коммитом).
- `7007710` `feat(stage02): add server-authoritative cosmetic ownership and loadout` (B: миграция, repo, contract, action, compat, интеграционные тесты).
- `b710a94` `feat(stage02): wire cosmetic loadout to map, collection UI, and personalization route` (C/D: snapshot projection, UI wiring, route, refresh, seed script).
- `c6fbac3` `test(stage02): fix winter cosmetics test type narrowing` (E: typecheck fix).

## 2. Таблица A–G

| Блок | Критерий (кратко) | Статус | Доказательство | Причина незакрытого |
|---|---|---|---|---|
| A | Контракт/источники истины/пробелы/схема миграции/критерии A–G | PASS | Точечное чтение contract/catalog/map/aura/repo/season/actions/tests; контракт задокументирован в этом отчёте и коде | — |
| B | Серверное владение 24 ordinary + совместимость exclusive, миграция, инварианты | PASS (server) | `0027_winter_cosmetic_ownership.sql`; `lib/repo/winter-cosmetics.ts`; `tests/integration/winter-cosmetics.postgres.test.ts` (2 passed); `winter-trials.postgres.test.ts` PASS | Browser/manual подтверждение не выполнялось |
| C | Реальный server read/write, equip/unequip 4 слота, обычный вход без QA | PASS (code+integration) | `equipWinterEquipmentAction` (Zod+auth+revision+atomic tx), `WinterEquipmentCollection` использует server snapshot+submit, `/personalization` route, `WinterCollectionEntry` wiring | Browser матрица per-item не выполнена (см. E) |
| D | Map/snapshot/other players/roll/trails/auras интеграция | PARTIAL | Public `PlayerView.winterCosmetics` + `myWinterEquipment` в snapshot (`lib/repo/season.ts`), cache invalidation + `revalidatePath` + `router.refresh()`; GameHud уже читает loadout/dice/trail/aura; integration проверяет public projection | Нет браузерного прогона 2 игроков/25 предметов/42 пар; фактическая доставка второму клиенту не измерена браузером |
| E | Полный регресс + carryover + browser матрица | PARTIAL | Typecheck PASS, build PASS, full regression 87 files/575 tests/0 skipped PASS (clean `footballrace_regression_stage02`), winter-trials carryover PASS, winter-roll PASS, QA routes 32296 404x7 / 32294 200x7 | Browser per-item 25, 9 состояний достижения UI, 1->2/7->8 в реальном UI, 42 пары live, WebGL disabled full map auth scenario — не выполнены |
| F | Owner acceptance panel + handoff для Шмакадека | PARTIAL | Обновлён `PERSONALIZATION_ART_HANDOFF.md` (см. ниже); панель acceptance не переписана отдельным большим HTML в этой сессии | Нужна ручная browser-приёмка владельца; синтетические профили должны быть посеяны в локальном auth DB владельцем по скрипту |
| G | Рабочие сайты, финальный регресс, отчёт, evidence | PARTIAL | 32296/32294 перезапущены, login 200, /personalization 200 на 32296, QA isolation подтверждена, full regress после последнего изменения PASS | 32296/32294 перезапущены штатным `site.ps1` (без STOP_TEST_ENV, чтобы не трогать 32194); визуальная/браузерная приёмка не закрыта |

## 3. Архитектура владения/слотов

- Идентичность владельца: `profiles.id` (стабильна между сезонами). Владение не season-scoped.
- Канонические ID: `WINTER_EQUIPMENT_IDS` из `lib/game/winter-equipment-contract.ts` (25 шт.). Обычные 24: token-01..06, dice-absolute-zero/magma/emperor/matrix/christmas/singularity, trail-01..06, aura-01..06. Эксклюзив: `christmas-thief` (aura).
- Миграция: `0027_winter_cosmetic_ownership.sql` (additive). Таблицы:
  - `winter_cosmetic_grants` — постоянные обычные grants (profile_id, item_id, slot, source_kind, source_id, granted_at). Unique (profile_id,item_id), unique (source_kind,source_id,profile_id,item_id), CHECK на 24 ID/слоты/source kinds.
  - `winter_cosmetic_loadout` — активные слоты + revision (`bigint`, optimistic conflict), CHECK на допустимые ID включая `christmas-thief` для aura.
  - Backfill: существующие `winter_aura_equipment` -> `winter_cosmetic_loadout.aura_item_id='christmas-thief'` (приоритет exclusive при противоречии).
- RLS: обе таблицы RLS enabled, revoke from anon/authenticated, grant to service_role only.
- Источники прав: ordinary grants — только internal transactional primitive `grantWinterCosmeticItem()` (source_kind `promotion_reward|test_fixture`, source_id idempotency). Нет публичного grant endpoint/action. Эксклюзив — existing achievement_grants (secret_hunter diamond cosmetic issued) + existing reward flow.
- Equip/unequip: `applyWinterEquipmentIntent()` в транзакции (lock profile, lock loadout row, revision check, ownership check, slot/category check, update+bump revision, sync exclusive mirror). Идемпотентный equip того же предмета; stale unequip -> conflict.
- Один активный aura: loadout хранит один `aura_item_id`; equip ordinary aura синхронно очищает exclusive mirror, equip exclusive синхронно ставит exclusive mirror и заменяет ordinary aura. Legacy `equipChristmasThiefAuraAction` идёт через compat adapter с тем же unified lock/sync.
- Совместимость exclusive: `winter_aura_equipment` сохраняется как mirror; `loadChristmasThiefAura`/`listEquippedWinterAuras` сохранены; winter-trials test PASS.
- Что сделано для будущего Набора индивидуальности: internal grant primitive с source_kind/source_id idempotency, совместимый с будущей атомарной привязкой к promotion reward. Что намеренно не активировано: публичная выдача, экономика, UI выдачи, магазин, обмен, случайный выбор, admin grant.

## 4. API/DTO/компоненты/файлы

Изменённые/новые файлы:
- `supabase/migrations/0027_winter_cosmetic_ownership.sql`
- `lib/game/winter-equipment-contract.ts` (совместимое расширение receipt: optional `snapshot` on rejected)
- `lib/repo/winter-cosmetics.ts` (new: snapshot/grant/apply intent/public projection/compat)
- `lib/repo/winter-aura.ts` (compat adapter)
- `lib/actions/winter-cosmetics.ts` (getMyWinterEquipmentAction, equipWinterEquipmentAction, legacy compat)
- `lib/repo/season.ts` (myWinterEquipment + public winterCosmetics projection in snapshot)
- `components/winter-identity/WinterEquipmentCollection.tsx` (recovery snapshot on reject, router.refresh after server change)
- `components/winter-cosmetics/WinterCollectionEntry.tsx` (server submit wiring)
- `components/christmas-thief/ChristmasThiefReward.tsx` (link to /personalization)
- `app/(game)/personalization/page.tsx`, `PersonalizationClient.tsx`
- `scripts/winter-capital/seed-stage02-personalization.mjs` (local additive fixture script)
- `tests/integration/winter-cosmetics.postgres.test.ts`

Открытые продуктовые решения (не блокируют ownership/equip): редкости отдельных предметов, правила тем, исчерпание, доступность по дивизионам, обычный пак в чемодане, порядок снежного затора/тактики, тактические предметы (см. `OWNER_DECISIONS_REQUIRED.md`).

## 5. Негативные/конкурентные/межсезонные серверные тесты

Покрыто `tests/integration/winter-cosmetics.postgres.test.ts`:
- 25 IDs уникальны, слоты/ID корректны, exclusive не в ordinary pool.
- Grant idempotent, duplicate/conflict no dup, нельзя grant exclusive обычным путём.
- 24 ordinary IDs проверены.
- Ownership сохраняется при смене тестового сезона.
- Equip/unequip во всех 4 слотах.
- Запрет чужого/закрытого/invalid/wrong-slot.
- Stale revision conflict.
- Parallel equip: no silent overwrite (один успех, один CONFLICT_RETRY по revision) — stale write не затирает чужой слот.
- Public projection без ownedIds/revision.
- Exclusive/ordinary aura one-active invariant + pending/seen не меняются при unequip/equip.
- Legacy setChristmasThiefAura compat сохраняет invariant.
- RLS: anon insert denied; authenticated direct read denied.
- Upgrade test: DB up to 0026 + Stage01 exclusive aura row -> apply 0027 twice -> aura preserved, compat unequip works.

## 6. Матрица 25 предметов (browser per-item)

Не закрыта браузером в этой сессии (см. ограничение Playwright browser binaries). Server-side projection/contract покрыты тестами.

| ID | Slot | Ресурс (original) | Seeded/real источник | Server equip | Browser mount | Move/zoom | 2nd client | Evidence | Результат |
|---|---|---|---|---|---|---|---|---|---|
| token-01..06 | token | `public/art/cosmetics/v6/tokens/01..06.glb` | seeded fixture script / future promotion reward | PASS (integration all IDs granted+equipped by slot class) | NOT TESTED | NOT TESTED | NOT TESTED | asset exists + contract mapping + server test | PARTIAL |
| dice-absolute-zero/magma/emperor/matrix/christmas/singularity | dice | `public/art/cosmetics/v6/dice/*.glb` | seeded/future | PASS (integration) | NOT TESTED | NOT TESTED | NOT TESTED | asset exists + mapping + server test | PARTIAL |
| trail-01..06 | trail | `master-vfx/TokenTrail62` (existing) | seeded/future | PASS (integration) | NOT TESTED | NOT TESTED | NOT TESTED | catalog/effect exists + server test | PARTIAL |
| aura-01..06 | aura | `master-vfx/Aura61` (existing) | seeded/future | PASS (integration) | NOT TESTED | NOT TESTED | NOT TESTED | catalog/effect exists + server test | PARTIAL |
| christmas-thief | aura | existing AuraEngine/shaders | real achievement grant | PASS (integration + carryover) | NOT TESTED | NOT TESTED | NOT TESTED | winter-trials + winter-cosmetics tests | PARTIAL |

## 7. 9 состояний достижения / 1->2 / 7->8 / auto/replay/equip

- Server/integration PASS: 0->1, 1->2, 7->8, rollback, one-time grant, pending reward scene, mark-seen idempotent, manual equip/unequip no repeat pending, legacy compat. (`winter-trials.postgres.test.ts` on clean Stage 02 DB).
- Browser E2E 1->2 / 7->8 / auto scene / two tabs / reload before-after seen: NOT TESTED (Playwright browsers unavailable; interactive Santa/Grinch flow not automated).

## 8. Полный регресс/сборка/QA isolation/56 media/WebGL/React

- TypeScript: PASS (`npm run typecheck`).
- Production build: PASS (`npm run build`, includes `/personalization`).
- Full Postgres regression: **87 files / 575 tests / 0 skipped PASS** (`WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02`).
- QA isolation: 32296 404/404/404/404/404/404/404, 32294 200/200/200/200/200/200/200.
- Sites restored: 32296 next start from worktree build via штатный `site.ps1 start 32296`; 32294 dev-copy synced by `mirror.py` and restarted via штатный `site.ps1 dev 32294`. 32194 не трогался.
- HTTP smoke: 32296/login 200, 32296/personalization 200.
- 56 local media / WebGL disabled full auth scenario / React #310/#418 live browser: NOT TESTED in this pass.

## 9. Ссылки, панель, сценарии, evidence

- Игра: `http://127.0.0.1:32296/login`
- Персонализация (auth required): `http://127.0.0.1:32296/personalization`
- QA: `http://127.0.0.1:32294/login`
- Master: `http://127.0.0.1:32194/` (не менялся)
- Evidence: `docs/winter-capital/evidence/stage02/manifest.md`
- Seed synthetic profiles (local only, no secrets): `scripts/winter-capital/seed-stage02-personalization.mjs` (env: WINTER_AUTH_TEST_DB, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, WINTER_AUTH_TEST_PASSWORD).

Manual acceptance (for owner, after seeding):
1. Login as Stage02 Partial / Full on 32296.
2. Open winter map -> “Витрина” -> “Коллекция и слоты”; or open `/personalization`.
3. Verify owned/locked states, equip/unequip token/dice/trail/aura, reload persistence.
4. Open second browser as other seeded profile and confirm public cosmetics appear after refresh/sync.
5. Equip ordinary aura then exclusive (if full profile) and confirm one-aura invariant.
6. Perform real roll and confirm dice skin/result unchanged by RNG.

## 10. Готовность и блокеры

Готово технически (server): ownership/loadout schema, migration upgrade, transactional grant primitive, authoritative equip/unequip action with revision, snapshot projection, UI wiring, /personalization route, Stage 01 carryover tests, full regression.

Не закрыто: browser per-item 25 matrix, 42-pair live matrix, 2-player live sync measurement, 9-state achievement UI live run, disabled-WebGL auth map scenario, 56-media manual pass. Причина: Playwright browser binaries отсутствуют в окружении; установка браузеров — изменение инструментов. Нужна ручная приёмка владельца или запуск Playwright с установленными браузерами.

Следующий этап: подключение Набора индивидуальности (атомарно с подтверждением награды) через `grantWinterCosmeticItem()`; не активировать до продуктового решения по economy/rarity.


## 11. Closure pass (2026-12-15, post-report)

- Migration 0027 applied to local acceptance DB `footballrace_real_auth` (127.0.0.1:55459, data_dir verified). Backup: `E:\topprojects\FootballRace-Handoff\final-review\backups\footballrace_real_auth-pre-stage02-20261215-013112.dump` (sha256 `60f9b83dca88549f15ca8146857d544578c657dc74417ec3b9f3f5b6a957d7d7`). Backfill preserved 2 exclusive aura rows, 0 conflicts.
- Synthetic profiles seeded (additive): stage02-empty/partial/ordinary24/exclusive/all25/mp1/mp2 (+full alias). Existing owner accounts untouched.
- Browser automation restored: Playwright Python 1.66.0 + installed Chrome channel (headless), same pattern as `final-review/browser.py`. No package/browser installs.
- Browser evidence (32296): login PASS; /personalization server mode PASS; empty 0/25 locked no-equip PASS; all25 25/25 PASS; equip/unequip dice/trail/aura PASS; token equip/replace/persist PASS; map load PASS; ordinary↔exclusive aura swap PASS (aura-04->christmas-thief->aura-05); disabled WebGL smoke no React #310/#418 PASS.
- QA harness 32294: 42/42 aura×trail combo smoke no page errors PASS.
- QA isolation after restart: 32296 404x7, 32294 200x7. Mirror synced; 32296/32294 restarted.
- Final regression: typecheck PASS; full PostgreSQL regression 87 files / 575 tests / 0 skipped PASS (clean footballrace_regression_stage02).
- Acceptance panel: `E:\topprojects\FootballRace-Handoff\final-review\STAGE_02_ACCEPTANCE_PANEL.html`.
- Handoff ZIP: `E:\topprojects\FootballRace-Handoff\final-review\FootballRace-Stage02-Shmakadek-Handoff-2026-12-15.zip` (1242777 bytes, sha256 `bcc0ae9df159043dcd8d3dfe9bd7260ccf242e22ad6322301e94ab47f4bdab96`).

Remaining (not closed): real two-player live visual map movement with cosmetics (PARTIAL), Stage 01 achievement 1→2/7→8/auto-scene/two-tabs browser E2E (NOT TESTED; server carryover PASS), full manual visual 25-item map acceptance by owner/Шмакадек.
