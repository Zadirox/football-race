# Winter Capital — журнал решений

- Правила перехода между главами, подтверждённые источники и GLB V2 — [решение 0002](../decisions/0002-winter-capital-route-and-sources.md).
- Экономические таблицы и пожизненные победы в испытаниях — [решение 0003](../decisions/0003-winter-capital-rewards-and-trials.md).
- На время ночного прогона владелец делегировал обратимые технические решения, локальные тесты и контрольные коммиты. Варианты геймдизайна и ассетов с открытым согласованием сохраняются в [вопросах владельцу](OWNER_DECISIONS_REQUIRED.md).

- Для этапа наград добавлен приватный журнал выбора на основе серверной записи входа в главу. «Набор гонщика» выдаётся только по явному выбору. Первый работающий вариант доступен под флагом до подключения остальных вариантов.

- «Сердце города» использует общую серверную запись попытки. Правила 4/6/8 из Master, для повторного запроса сервер сверяет кольцо и позицию. Пока флаг и подтверждение обнаружения ограничивают доступ.

- Зимнее радио использует порядок, перечень включённых дорожек и сведения об авторстве из принятой сборки. Управление эффектами остаётся отдельным.

- Кинематографическая сцена доступна владельцу гранта на странице достижений. Оригинальный рендерер сцены выполняется в одном полноэкранном Canvas. На зимней карте эффекты экипированных игроков используют отдельный общий Canvas. Повторный просмотр только читает владение.

- При передаче реализации готовим локальный контрольный коммит, самодостаточный Git bundle и навигатор. Продолжение начинается с интеграции «Украденного Рождества» через обнаружение на карте. Технические решения сохраняют ограничения полного ТЗ.
- Сервер доверяет личности, подтверждённой через Auth. Существующий кэш профилей доступен после этой проверки.

## 2026-12-14 · Final Art Approval

- Владелец утвердил все три постановки: «Последний свет на стадионе», «Шкафчик капитана» и «Стартовая решётка». Разрешён необходимый реквизит; правила, вероятности, экономика и условия выдачи не меняются.
- Утверждены 01 A … 17 A по листу FOOTBALLRACE_17_PNG_REVIEW.pdf. Источники и SHA-256 в [реестре утверждения](PNG_APPROVAL_REVIEW.md). Решение: `Sentinel_eeb7078d2dec8191b01695e2cafb406e`. Изображения восстановлены без перекодирования, GLB не заменены.
- `b3a33c5` сохранён отдельно; новая ревизия развивается поверх него. Обычный opener, весь предшествующий серверный контур и допущенные механики сохранены.

## 2026-12-15 · Stage 02 (OpenCode, server cosmetics)
- Реализован server-authoritative ownership/loadout для 24 обычных cosmetic + совместимость exclusive `christmas-thief` (migration 0027, unified loadout+revision, compat mirror). Обычная выдача не активирована (только internal idempotent primitive). Решения по rarity/theme/exhaustion/division availability остаются открытыми.

## 2026-12-15 — Winter Art Direction integration (patch dfcde23 / candidate 2a9a9d9)

- Интегрирован пакет `FOOTBALLRACE_WINTER_ART_DIRECTION_FROM_dfcde23.zip` (SHA-256 `A5A9CB7DC6D1FD9C4396CC68AA2985E422F1A46DCE3BEF765107311E8ACE7588`) на чистую базу `c795eda`/tree `fb6ffc95`; итоговое дерево `a1b56e72` совпало. Отдельный коммит `de74631`.
- **Утверждённые решения владельца (зафиксированы, не расширять без подтверждения):**
  - Персонализация показывает только полученные предметы.
  - Примерка неполученных предметов запрещена.
  - «Набор индивидуальности» (Identity Set) выдаёт один случайный обычный предмет без выбора.
  - Повторная выдача одного и того же предмета запрещена.
  - Эксклюзивная аура (`christmas-thief`) исключена из обычного пула.
  - Музыка включена по умолчанию с небольшой громкостью (default 12%).
- **Не утверждено / не реализовывать:** вероятности, веса категорий, редкость, компенсация при полной коллекции; server-side выдача random locker reward (Stage 04 handoff); серверная публикация/seen-state update presentation.
- Публичный доступ к файлам моделей/ресурсов не перестраивался; ограничение зафиксировано в `WINTER_OWNED_COLLECTION_HANDOFF.md`.
- Stage 03 не начат. Production/экономика/обычные паки/утверждённые игровые правила/серверные контракты не менялись.

## 2026-12-15 - Owner Acceptance Fixes (Stage 02, technical)

- FR-OWNER-001: confirmed existing server/UI chapter-2 gating (shown only when winterBoard exists in snapshot; winterBoard exposed after first authoritative season_chapter_entries row in active large season). Chapter switching remains local view state only, no game-state mutation. ArrivalScene server trigger (one-per-player, own first entry) not implemented - Stage 03.
- FR-OWNER-002: minimal technical fix for scouting draft reveal artifact (opaque aperture frame + anchored/clean scan-bar end). No art/sound/sequence/selection-mechanic changes.
- FR-OWNER-003: minimal technical fix for atlas I->II freeze (chapter commit moved to animation end; finished leaf remains cover while destination mounts). No animation-duration increase, no living-world/quality reduction. Hardware GPU PASS not claimed (headless).

## 2026-12-16 — Stage 03 server integration (technical, reversible)

- Publication authority: `game_update_releases` table (migration 0028) is the only authority for status/published_at/sort_order/visibility. Registry `lib/game/update-releases.ts` keeps approved content keyed by stable release id. Migration creates schema only and does not publish.
- Seen state: `game_update_seen` (migration 0029), PK (profile_id, release_id), server action validates auth session and published+due release, idempotent insert. No client profile id authority.
- Arrival ack: `season_chapter_arrival_ack` (migration 0030) FK to `season_chapter_entries`; only completed/skipped/reduced-motion stored. `art-unavailable` is not stored to allow retry after asset fix/reload; client prevents infinite loop per mount.
- Snapshot personal field `myWinterArrival` is viewer-personal (per-viewer cache key preserved). overlayViewer fallback returns visitor/unavailable only (no false own-first-entry).
- Update auto-show marks seen on deliberate close/complete/skip, not mount. Only newest published unseen release auto-shown.
- QA update page remains local/guarded and does not mutate server seen state.


## 2026-12-16 — Stage 03.1 auth e2e and defect fixes (technical, reversible)

- Isolated auth contour for acceptance: fresh DB `footballrace_stage03_auth` on loopback 127.0.0.1:55459, dedicated GoTrue/PostgREST/gateway/Next ports (32390/32391/32393/32394/32396). No production/real accounts.
- Added migration 0031 `game_update_auto_show_claims` (additive): server-side idempotent claim prevents double visual auto-show across independent browser contexts/devices; does NOT mark release as seen.
- Fixed `overlayViewer` to preserve viewer-personal `myWinterArrival` (fallback only when absent). Previous fallback overwrote own-first-entry and allowed promotion to open before arrival.
- Added safe retry for pending arrival when a temporary modal blocks the scene (no overlap/deadlock).
- Auto-show newest-only rule made explicit in code: if newest published release is already seen, do not auto-open older unread backlog.
- Added harmless test registry entry `stage03-test-release-2` (draft by default) only to validate "publish next release/history" in isolated contour; no production publish performed.



## Stage 03.4 completion (2026-12-16)
- Atlas: destination rendered as base layer during turn; source only on turning page; turn duration 1600ms. Readiness reveal kept (safety timeout only).
- Journal audio: winter-bed -20% (0.608), journal Foley -10%; no-saved-pref default remains on; explicit mute respected; button enabled.
- Journal copy: integrated provided winter-capital-2026 authorial copy (cover/8 sections/secret letter), stable IDs/media/GLB/layouts preserved.
- Local stage03 auth DB: GoTrue migration-state repaired (isolated contour only) to restore auth; search_path set for postgres on stage03_auth DB.

## 2026-12-16 — Stage 03.5: chapter switcher stability + header responsiveness

- FR-OWNER-008: did not weaken server gate. `winterBoard`/chapter-II visibility remains server-driven (`loadVisibleWinterBoard`: chapter 2 visible after first lawful entry in active large season; available for viewing by others). No client force-show.
- FR-OWNER-008: hardened `MapChapterNavigation` portal mount (continuous host resync + rAF/timed retry) because header/map are separate Suspense boundaries and portal can miss slot during hydration/streaming. Original disappearance not reproduced in Playwright; fix is minimal/rule-safe.
- FR-OWNER-009: chose responsive reflow (explicit grid areas + 3-row layout at 901-1899px when switcher present, 1-row >=1900px, compact <=420px) over global font shrink / transform scale / hiding tabs. Preserves readability and artistic header.


## 2026-12-16 — Stage 03 owner acceptance + future reward-chest decision (document only)

- Owner officially accepted Stage 03, including final FR-OWNER-009 header positioning CSS fix (logo/map-switch/promotion group shifted right with real 20px gap; "Достижения" no longer overlapped). Accepted checkpoint base: `b25645e20bf514442a895e4137cca245a25099fc` + final CSS fix committed in follow-up checkpoint.
- Owner-approved future direction (NOT implemented): universal **“Сундук триумфа”** system, 4 levels, player chooses 1 of 6 rewards. Sources may later include promotions, achievements, and other game actions. Documented only; no Stage 04 implementation.
- Residual QA limits preserved: original FR-OWNER-008 disappearance not reproduced in automated Playwright (portal mount hardened); no physical device/GPU/mobile Safari/Edge/reduced-motion pass; full Playwright E2E suite not rerun at final CSS-only checkpoint.


## 2026-12-16 - Stage 04.1 Triumph Chest server foundation (technical, reversible)

- Scope: implemented Stage 04.1 only (server/domain foundation). No Stage 04.2 UI, no public issuance, no achievement scanning/backfill, no final full randomness engine.
- Config: versioned server-only `TRIUMPH_CHEST_CONFIG` (`lib/game/triumph-chests.ts`, rules version `triumph-chests-v1`) with level->reward-family matrix, promotion chapter mapping, F queue constants, and extra-upgrade weights table; cross-checked against existing `PROMOTION_REWARD_RULES` racer-dice values to prevent drift. Config/weights are never exposed in public DTOs.
- Migration 0032: added `public.triumph_chests` (ownership/right/receipt, lifecycle states `earned|available|pending_choice|completed`) and `public.triumph_chest_transitions` (audit). Uniqueness: partial unique index on `(profile_id, source_kind, coalesce(season_id, zero-uuid), source_event_id)` for active rights. RLS enabled; anon/authenticated revoked; grants to service_role only.
- Promotion barrier: legacy `claimRacerPack` now locks/checks promotion reservation and refuses when Triumph Chest owns reserved/completed right; new path refuses when legacy claim exists for a different reward. Legacy claim row is inserted only at atomic completion of new racer_pack path (never before choice).
- Racer-pack v1: synthetic/test-safe full path implemented as atomic DB transaction (right/available -> complete racer_pack -> grant dice -> insert legacy promotion claim row -> receipt + audit). Real dice rows inserted using existing dice table contract.
- Queue (F): pure planning helper added (`lib/game/triumph-chest-queue.ts`) with 38-day direction cooldown, 4/30-day window, 7-day global min gap, FIFO; no amplification (final level = base level in v1). Not wired to live automatic sources.
- Env gate: `WINTER_TRIUMPH_CHESTS_ENABLED` default false; server actions return disabled when off.
- Factual schema correction: confirmed live contract is 0023 reward key `racer_pack` (not `badge_case/tactical_crate/scout_dossier/signal_relay`) and 0024 tactical item names `shield,second-chance,cleanse,trip`.
- Not done / not claimed: no production migration apply, no public issuance, no UI, no family implementations beyond racer_pack completion, no automatic achievement scans, no final RNG proof beyond deterministic config/queue validation and atomic DB path.

## Stage 04.2 - server issuance for 6 families (2026-12-16, local control)

- Scope: Stage 04.2 server core only behind `WINTER_TRIUMPH_CHESTS_ENABLED=false`. No UI/public issuance/Phase C/art/copy/live achievement sources/Santa.
- 04.1 closure proof: migrations 0032-0034 applied on fresh disposable DB `footballrace_regression_s041fresh` (127.0.0.1:55459); 0032 sanity checks passed; existing 04.1 integration + queue integration passed on fresh DB; rollback test extended with successful retry. Sim diff for `scripts/stage04-sim` empty.
- Queue (0.3): added `advanceEarnedTriumphQueueForProfile` (transactional, profile row lock, idempotent rerun, upgrade fixed once at availability) + `rollExtraChestFinalLevel`. Deterministic queue planning remains pure.
- Migration 0033 (`pack_grants`): additive support for triumph-issued packs (`source='triumph_chest'`, `triumph_chest_id`, `odds_override`, `cards_count_override`, unique `(triumph_chest_id, grant_index)`). Existing pack sources unchanged.
- Migration 0034 (`season_tactical_pending`): FIFO overflow queue for tactical items when 5 slots/2-copy limit blocks delivery; reusable `applyTacticalPendingDelivery` (no cron/auto-hook).
- Promotion pack: reserves normal pack_grant via existing cards path with server odds/cards_count override from chest level; collection chosen by player (national/club) and validated for active pack + enough new templates.
- Scout draft (reversible adapter): pool built from active national card catalog not already owned by profile in season; fixed server pool stored in chest offer (pending_choice), confirm validates option IDs/count/ownership/no-duplicates and grants card_instances atomically.
- Mystery case: atomic roll by level weights; contents granted immediately (dice/ordinary pack grants/tactical with overflow). Embedded promotion pack does not second-roll case; chest enters pending_choice with stored case result and awaits collection choice, then grants promotion pack grant once.
- Individuality: ordinary 24-item catalog only (no `christmas-thief`); rarity selected by level weights then random among not-owned items of available rarity. Full catalog: voluntary/non-promotion => blocked; promotion-source exhaustion => compensation 1 gold die (explicit, server-side).
- Racer pack preserved as existing atomic path; legacy promotion claim barrier preserved.
- Reversible technical decisions (documented): rarity catalog for 24 ordinary cosmetics is PLACEHOLDER mapping pending owner confirmation; scout draft uses national-catalog adapter pending authoritative mixed-collection rule; tactical overdue >24h marked delivered with note `issued_after_24h_no_slot` by reusable delivery function (no slot-consumption) to avoid queue deadlock while keeping audit.


## Stage 04.2.1 - server discrepancy closure (2026-12-16, local control) [CANCELLED/OVERRIDDEN BY 04.2.2 WHERE NOTED]

- Scope: Stage 04.2.1 only. No Stage 04.3, no UI/Phase C, no live achievement sources, no Santa, no push/deploy/production.
- Fixed racer_pack universality: completion path now works for any chest source_kind (promotion/achievement_threshold/manual_test). Promotion keeps legacy claim/reservation barrier and chapter-level validation; non-promotion sources do not require chapter entry and do not write season_promotion_claims. (STILL VALID in 04.2.2)
- [CANCELLED by 04.2.2] Fixed individuality 24/24 compensation: compensation (1 gold die) applies to ANY source_kind when ordinary 24-item catalog is exhausted. Options listing exposes compensation as available (not blocked) for exhausted catalog.
- [CANCELLED by 04.2.2] Fixed guaranteed pack actual opening: grantPromotionPackToPlayer now grants AND opens pack via existing openPackGrant server path (same odds/cards_count override path). Mystery case ordinary packs are also opened after grant. Result includes opened card IDs/instances.
- Technical refactor: openPackGrant supports being called inside an existing postgres transaction (tx has no .begin) to keep chest issuance atomic. (STILL VALID in 04.2.2)
- Catalog note (for owner confirmation): 24 ordinary cosmetic IDs are real contract IDs (token-01..06, dice-absolute-zero/magma/emperor/matrix/christmas/singularity, trail-01..06, aura-01..06). Dice display names come from asset filenames; token/trail/aura human names are not present in code contract (numbered 01-06). Rarity mapping remains PLACEHOLDER and must not be treated as final. (STILL VALID)

## 2026-12-16 — Stage 04.2.3 (утверждённая косметика + обязательный бонус)

- Владелец утвердил 24 пары ID + русское имя + редкость (ТЗ Stage 04.2.3). Зафиксировано в одной версионированной таблице `lib/game/winter-cosmetic-catalog.ts` (`winter-cosmetics-v1`). Сверка ID со `winter-equipment-contract` и привязками ассетов — конфликтов нет.
- [CANCELLED by 04.2.3] PLACEHOLDER rarity catalog / env-guard `WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG` как рабочая зависимость — отменены. Реальный каталог утверждён. Синтетические каталоги допустимы только в тестах (аргументы валидации).
- Ошибка каталога: закрывать только семейство `individuality_set` без списания права и без отказа остальных пяти семейств.
- Обычная косметика доступна только при явном выборе «Набор индивидуальности» в сундуке либо как обязательный бонус Подарка Санты. Устаревшие самостоятельные косметические выдачи за 4/8, прогнозы, точные счета, активность и коллекцию отменены (в коде таких grant-путей нет; `grantWinterCosmeticItem` ограничен доверенными source kinds).
- Обязательный бонус Санты (внутренняя операция, без public action): доверенное серверное основание + привязка к конкретному подарку (source_kind+source_id), устойчивый уникальный ключ эффекта, повтор = та же квитанция.
- 24/24 обязательный бонус = ровно 1 золотой кубик в подтверждённый сезон. Без подтверждённого season context право сохраняется. 23/24 — бонус даёт последнюю вещь. <24 — выбор предмета только по явно переданной тестовой серверной политике; реальный путь недоступен до утверждённой policy весов (веса не назначались в ТЗ).
- Добровольный выбор individuality при 24/24 остаётся заблокированным (без компенсации). Разделение добровольного/обязательного эффектов подтверждено тестом.
- `christmas-thief` — эксклюзив 8/8, отдельная награда/сцена, не в 24/24, не в сундуках/Санта/компенсации.

## Stage 04.2.2 - discrepancy corrections per approved spec (2026-12-16, local control)

- Scope: Stage 04.2.2 only. No Stage 04.3, no UI/Phase C, no live achievement sources, no Santa, no push/deploy/production.
- Individuality 24/24 (voluntary choice): BLOCKED for any source. No gold-die compensation for voluntary choice. Compensation of 1 gold die is reserved ONLY for mandatory guaranteed cosmetic bonus (e.g. Santa Gift) - not implemented in Stage 04.2.2. `listTriumphChestFamilyOptions` marks individuality unavailable (`individuality_catalog_complete`) when 24/24 owned.
- Individuality 23/24 concurrency: profile row lock serializes grants; if selected item is already taken / catalog becomes complete, selection fails with CONFLICT and chest remains available so player can choose another reward (no silent completion, no compensation).
- `christmas-thief` remains excluded from ordinary catalog and random grants (config assert). Granted only by existing 8/8 achievement special scene (out of Stage 04.2.2 scope).
- Packs are NOT auto-opened on chest reward grant. Grant creates `pack_grants` only (saved to collection). Actual opening happens later via normal `openPackGrant` path, which creates `pack_openings` / `pack_opening_cards` / `card_instances`. Applies to promotion_pack family, mystery_case ordinary packs, mystery_case embedded promotion pack.
- Guaranteed promotion pack odds/cards_count overrides remain stored on grant; openPackGrant honors them (existing path unchanged).
- Embedded promotion pack right is preserved when both collections are exhausted: resolve attempt throws CONFLICT and chest remains `pending_choice` (`mystery_case`) until an eligible collection is available.
- Old promotion reward remains unavailable while waiting for embedded reward: chest is pending_choice for mystery_case and legacy claim is marked as mystery_case; other family selection is blocked.
- Scout draft (server-only, no UI): player must choose collection (`club` or `national`) before pool formation. Server forms and saves pool once in chest offer (`collection`, `picks`, `options`, `createdAt`). Re-entry/refresh/repeat request returns existing pending offer and does not reroll or change collection. Confirm validates picks against saved offer.
- PLACEHOLDER rarity catalog is test-only guard: `assertTriumphChestConfig()` throws outside test env unless `WINTER_TRIUMPH_ALLOW_PLACEHOLDER_CATALOG=true`.
- Existing ordinary pack opening path/animations/probabilities/duplicate rules/bonus logic not changed (only stopped calling it from chest grant flows).


## 2026-12-16 - Stage 04.3 achievement accounting (local)
- Decision: implement Stage 04.3 as gated server accounting only (`WINTER_TRIUMPH_CHESTS_ENABLED` + explicit `triumph_achievement_launch` boundary). No boundary => no accounting; no retro accrual from old results/collection/series.
- Decision: use resolved matchday facts as authority for predictions/accuracy; `is_bonus=false` = ordinary, `is_bonus=true` = exact score. Active day/series uses existing accepted semantics (matchday with player answer; consecutive active matchdays in season order).
- Decision: collection identity uses card template id (`cards.id`), not `card_instances.id`; count only real receipts after boundary (pack open/scout draft confirm). Full-team mapping is best-effort by owned distinct templates per set+team.
- Decision: lineup bonus connection uses existing real manual batch award server path; no fake automated evaluator added. Whole-squad bonus (GK+OF1+OF2 awarded for one match) mapped as one-off II trigger.
- Decision: when a day-award already exists for direction/day, do not upgrade/revoke it on late re-resolve (safety over guessed upgrade). Accumulative counters cap at threshold; no guess-award after restriction without a fresh crossing event (documented fork).
- Decision: due earned rights can be advanced by callable server operation `advanceDueTriumphChestQueues` (no cron/UI).


## 2026-12-16 — Stage 04.3.1 v2 (А/Б утверждены пользователем)

- Решение А (утверждено): накопительная шкала, заполненная до порога во время 38-дневной блокировки направления, сохраняется на пороге. Первое новое валидное событие-активация после окончания блокировки допускает эту шкалу к дневному конкурсу (даже если значение уже на пороге). Дубликат/повторная обработка старого дня/другое направление/вход/таймер не активируют. Если в тот день есть более приоритетное условие — оно побеждает, неиспользованная накопительная шкала остаётся полной. Разовые достижения и отработавшая сезонная альтернатива не возобновляются. FIFO/7/30 без изменений.
- Решение Б (утверждено): «Полная команда» использует критерий существующей ачивки «Полная команда» на уровне конкретной команды (distinct player_name, роли GK/DEF/MID/FWD; правило 11+ или small-team). Идентификация команды в 04.3.1 — по реальным полям схемы (`club_name`/`national_team_id`) из-за расхождения `team_name` в старой ачивке. Право только при первом переходе «неполная -> полная» после launch boundary из-за фактического поступления карты; старое владение учитывается, но исторически полная команда не награждается. Не сбрасывать историю из-за нового сезона.
- Реализационное решение 04.3.1: отложенная финализация дневного победителя (migration 0037, только regression DB) для same-day priority upgrade без промежуточного сундука/двойного сброса. Финализация прошлых дат сразу; текущая дата matchday-driven направлений — когда все matchday даты закрыты. Collection текущего дня остаётся pending до прошлой даты/следующего события или due-queue pass (до today UTC) — чтобы не терять same-day upgrade.
- Факт-расхождение (не решалось как продукт): `lib/repo/achievements.ts::fullTeamRows` ссылается на `cards.team_name`, но в текущей схеме `public.cards` такой колонки нет. Код/награды старой ачивки не менялись.

## 2026-12-16 — Stage 04.3.2 (закрытие технических долгов 04.3/04.3.1, локально)

- Решение (владелец, 04.3.2): исправить старую ачивку «Полная команда» (`full_teams_completed`) и использовать тот же критерий для сундука II «Полная команда». Пороги/награды/порядок/значки/история выдач старой ачивки не менять; массовый пересчёт всем не запускать.
- Реализация: общий серверный расчёт полноты команды вынесен в `lib/repo/full-team.ts`. Идентификатор команды — стабильный (`club_id` / `national_team_id`). Legacy-имя клуба без ID допускается только при однозначной привязке; неоднозначные одноимённые группы не объединяются. Уникальность игрока — устойчивый ключ (`player_slug` / `player_id` / `external_player_id` / `player_name` fallback).
- Критерий полноты (единый): 11 разных игроков и все GK/DEF/MID/FWD; если в каталоге команды <11 — все игроки и все доступные роли; пустая команда не засчитывается. Старая метрика считает фактическое количество полных команд (включая исторические). Сундук II даётся только на первый законный переход конкретной команды из неполной в полную после границы учёта; уже полная команда не даёт новый сундук.
- Финализация дня: `advanceDueTriumphChestQueues` финализирует созревшие pending day-awards для безопасно прошедшего игрового дня до продвижения очереди F. Cutoff консервативный: `now - 10h` UTC по дате (окно игрового дня 09:00 D -> 08:59:59 D+1), чтобы не закрыть активный день преждевременно. Повтор/конкурентный вызов безопасны (идемпотентность).
- Подключение к периодической обработке: best-effort вызов добавлен в существующий cron `app/api/cron/expire-pending`; добавлен явный внутренний endpoint `app/api/cron/triumph-maintenance` (cron-secret). Внешний планировщик для нового endpoint не настроен в этом проходе.
- Ограничение (зафиксировано): после успешного `rpc_resolve_matchday` ingest достижений выполняется отдельно (`lib/repo/sync.ts`); при сбое ingest автоматического retry/recovery для triumph-ingest нет. Нужен отдельный owner decision/задача.
- Документационное решение по Санте (код не менялся, 04.3.2): гарантированная обычная косметика с весами II выдаётся только за первый полученный подарок праздничной программы на профиль, независимо от источника и порядка открытия. При 24/24 обязательный бонус заменяется одним золотым кубиком. Каждый из трёх подарков праздничной программы сохраняет один выбор из шести уровня II с прежними ограничениями. Максимум четыре обычных предмета за программу. `christmas-thief` — исключительно за 8/8 со своей сценой. Раннее правило «обычная косметика за каждый подарок» отменено для будущей реализации.

## 2026-12-17 — Stage 04.3.3 (восстановление ingest после resolve + граница игрового дня, локально)

- Решение: потеря Triumph-ingest после успешного `rpc_resolve_matchday` закрывается durable outbox-job (`public.triumph_matchday_ingest_jobs`), создаваемой атомарно в той же транзакции, что и фиксация результата (миграция 0038, RPC заменён аддитивно). Отдельная запись после RPC не используется как механизм гарантии.
- Решение: восстановление выполняет bounded worker `recoverPendingTriumphMatchdayIngests()` (только matchdays/jobs, без полного обхода истории игроков), вызывается из общего обслуживания `advanceDueTriumphChestQueues()` до дневной финализации и очереди F. Успех отмечается только после сохранения прогресса ingest; ошибка одной записи не блокирует другие независимые дни/профили (ошибка фиксируется в job, повтор возможен).
- Решение: финализация matchday-driven дневных наград блокируется, пока для того же сезона/игрового дня есть pending/failed ingest-job у resolved matchday (collection не блокируется). Текущий ingest исключает собственный matchday из self-block.
- Решение: граница игрового дня = единый календарь проекта `gameDateOf(now)` (`Europe/Moscow`, 09:00 МСК). UTC(now-10h) shortcut удалён. Активный день не закрывается до 09:00 МСК следующего дня; первый штатный вызов после границы может финализировать созревший день при готовых фактах.
- Ограничение: внешний scheduler не настроен; recovery/финализация живут в существующем cron/явном maintenance endpoint. Pre-boundary resolved matchdays помечаются skipped_before_boundary без ретроначислений.

## 2026-12-17 — Stage 04.4 (тактические применения, локально)

- Реализован серверный флаг `WINTER_TACTICALS_ENABLED` (default false). При выключенном флаге новые применения/предложения не создаются; уже созданный `second_chance` pending может быть разрешён (keep/timeout/reroll path через существующий pending) чтобы не оставлять бросок зависшим.
- Автощит трактуется как тактический предмет инвентаря (переключатель в `season_players.tactical_auto_shield`), а не как клеточный эффект `shieldki`; потребляется только при фактическом принудительном откате назад (`delta < 0` / фактический отрицательный сдвиг), no-op не расходует.
- Подножка и freeze представлены как снимаемые эффекты состояния (`trip_penalty`, `freeze`) в общем engine/state; runtime-блокировка броска из-за freeze не внедрялась (не подтверждено существующей механикой), но cleanse/freeze-правила и автощит учтены.
- Second chance: пауза через `pending_actions(kind='second_chance')` до первого перемещения; модификаторы применены один раз при планировании, состояние после модификаторов сохранено в payload; reroll использует тот же tier, свежий server roll, повторно применяет сохранённые модификаторы по значению без повторного списания зарядов; keep/timeout не расходует предмет; timeout = keep.
- Интервальная защита: открытый second-chance pending блокирует другие ручные применения до завершения окна (защита от двух ручных действий в одном интервале броска).
- Playwright не запускался (нет подготовленного изолированного стенда с синтетическим игровым входом); UI подтверждён typecheck/build/кодовым путём.

## 2026-12-17 — Stage 04.5 New Year 2027 local control point

- 04.4 gap closure (separate commit `b3e43cd`): confirmed by code evidence — recovery path `0038` outbox + `recoverPendingTriumphMatchdayIngests()` + `advanceDueTriumphChestQueues()`; MSK 09:00 boundary via `gameDateOf(now)` in triumph logic; freeze blocks manual tactics except cleanse-freeze, normal roll not freeze-blocked, auto-shield remains active on actual backward delta; second_chance timeout resolves keep idempotently (expire-pending endpoint exists, vercel cron schedule not configured in repo). Added own-profile tactical stats in profile page. Light FX from 04.4 spec only partially completed (notification highlight + existing dice/tactical flows; full 4-effect set not fully wired on map).
- 04.5 scope decision (technical, within spec): Santa gift modeled as `triumph_chests.source_kind='santa_gift'` (level 2 / Master II, status available, outside F queue/promotion). New migration `0040_new_year_2027_campaign.sql` extends source_kind check and adds campaign/config/profile/foundation/visit/task-event tables (RLS on, service_role grants).
- 04.5 first-gift bonus: fixed at foundation award time (`new_year_campaign_profiles.first_gift_chest_id` + chest details `hasMandatoryCosmeticBonus=true`), applied idempotently before options/selection via `grantMandatoryCosmeticBonus` (source `santa_gift_bonus`, key `ny2027:{profileId}:first_gift_bonus`, independent from main chest choice). No reroll/transfer on missing season context (handled by existing bonus contract).
- 04.5 windows (MSK calendar): curfew 2026-12-31 00:00 MSK <= t < 2027-01-03 00:00 MSK (31 Dec–2 Jan inclusive); holiday week 2027-01-01 00:00 MSK <= t < 2027-01-11 00:00 MSK (1–10 Jan inclusive). Calendar windows separate from 09:00 matchday boundary.
- 04.5 hooks implemented (best-effort, behind `WINTER_NEW_YEAR_2027_ENABLED`): visit record + curfew foundation + visits_5 task; tactical successful spend actions (`manual_use/auto_shield/second_chance_reroll`) -> tactics_2; pack opening completion -> packs_3. Not implemented in this control point: predictions_10, exact_2, steps_20, automatic secret_hunter 8/8 foundation award hook.
- 04.5 UI: minimal campaign panel on own profile page (progress, foundations, greeting modal, visit recording). No header change, no blocking modal on map. "Итоги 2026" and organizer diagnostics UI not completed.
- Not done: production apply, flag enable, scheduler confirmation, Stage 04.6.


## 2026-12-17 — Stage 04.5.1 v2 (часть A, server)

- A1 visit: глобальный клиентский mount-трекер в `app/(game)/layout.tsx` (общая auth-часть игровых страниц, не QA) вызывает server action `recordMyNewYearVisitAction`. Сервер определяет профиль/время; дедуп по unique (campaign,profile,msk_date) + unique foundation.
- Памятный значок «С Новым 2027 годом!» привязан к штатной achievement-системе: добавлена one-off lifetime запись `new_year_2027_curfew_badge` (metric `new_year_2027_curfew_visit`), выдаётся в `recordNewYearVisit` при фактическом award `curfew_battle`.
- A2.1 predictions_10: hook в `submitRoll?` нет — в `lib/actions/game.ts` submit answer; считаем только `wasInserted=true`, eventKey=`prediction:{questionId}`, same tx.
- A2.2 exact_2: идемпотентный ingest `ingestNewYearMatchdayExactScores` из сохранённых фактов (`prediction_questions.status='resolved' && predictions.is_exact=true && submitted_at в holiday window`), вызывается в sync resolve/re-resolve. Recovery — повторный sync (idempotent).
- A2.3 steps_20: учёт в `moveAndResolve` только при `rollId` и `forwardDelta>0`; eventKey=`roll:{rollId}:step:N`. Preview second-chance не проходит через moveAndResolve.
- A3: silent-swallow убран для packs_3/tactics_2/steps_20 (атомарная запись в tx). Для exact_2 сохранён recoverable path по сохранённым фактам.
- A4: `secret_hunter` NY foundation выдаётся в `creditVerifiedTrialWin` при подтверждённом `progress>=8` (server-side, без client trust). Backfill не делался.
- A5 бонус: семантика изменена на «первый открытый (полученный)» santa_gift (а не первый awarded). Бонус применяется только на explicit open (`openTriumphChest`) и в mutation path; не в list/get/options-list. Источник бонуса стабильный `ny2027:{profile}:first_gift_bonus`, idempotent.


## 2026-12-17 — Stage 04.5.2 (P1–P5)

- P1: восстановлен только изолированный PG кластер `E:\topprojects\FootballRace-Handoff\final-review\pg` на 127.0.0.1:55459 штатным `pg_ctl start` (без auth-стенда). Stale postmaster.pid (PID не существовал) был заменён запуском pg_ctl; 5432 не трогался.
- P2 (binding бонуса): бонус Santa Gift привязан к first RECEIVED (awarded) подарку (`new_year_campaign_profiles.first_gift_chest_id`), а не к первому открытию. Добавлен детерминированный fallback по earliest earned foundation (если binding отсутствовал). `ensureSantaMandatoryBonusApplied` возвращает `not_first_received_gift` для не-первого полученного подарка.
- P2 (runtime bonus): `grantMandatoryCosmeticBonus` получил безопасный default policy (`test_uniform`) для santa_gift_bonus в runtime, чтобы бонус не блокировался конфиг-ошибкой; test_fixture по-прежнему только в test runtime.
- P3.2: добавлен server-side guard `getHolidayWeekStartBlockReason` и блокировка `awardNewYearFoundation` только для `holiday_week` при <5 заведомо доступных источниках (по flags/config; неизвестное расписание не блокирует). Прямой вызов подтверждён PG.
- P3.3: `awardNewYearFoundation` теперь уважает env flag (`WINTER_NEW_YEAR_2027_ENABLED`) как и DB config. Award секретного охотника выполняется в savepoint (не ломает core 8/8 flow).
- Schema fix: добавлена аддитивная миграция `0041_triumph_chests_details.sql` (`details jsonb not null default '{}'::jsonb`) — код 04.5.1 ссылался на колонку, отсутствующую в реальной схеме triumph_chests.
- B5: добавлен изолированный `TacticalFxLayer` (custom event `footballrace:tactical-fx`) + CSS; события диспатчатся на подтверждённые действия (trip success, исчезновение эффекта, новое shield-уведомление). Визуальный smoke не выполнялся.


## 2026-12-17 — Stage 04.5.3 (A, server/test)

- A1: `grantMandatoryCosmeticBonus` для `santa_gift_bonus` больше не использует `test_uniform` по умолчанию. Добавлен явный selector/policy уровня II (Master) из `TRIUMPH_CHEST_CONFIG.divisions.master.individualityWeightsBp` (4000/3600/1900/500). Выбор: фильтр непустых редкостей -> перенормировка весов -> выбор редкости -> случайный отсутствующий предмет выбранной редкости. Для `test_fixture` default policy сохранён `test_uniform` (совместимость существующих тестов). Некорректная конфигурация santa_gift_bonus (test_uniform/пустой пул) даёт fail-closed ошибку до фиксации выдачи.
- A4: `awardNewYearFoundation` теперь фиксирует durable obligation (row в `new_year_campaign_foundations`) в основной транзакции до доставки сундука; доставка сундука выполняется в savepoint `ny2027_foundation_delivery`. При сбое доставки obligation остаётся (chest_id null) и может быть выполнена идемпотентным recovery-вызовом без ретро-выдачи (`createObligationIfMissing=false`). `creditVerifiedTrialWin` больше не оборачивает award во внешний savepoint, чтобы obligation 7->8 не откатывалась вместе с доставкой.
- A3 доказательство: holiday_week блокируется фактическим server-side award вызовом при недоступных источниках (`awarded=false` при отключённом campaign). Прогресс 4/6->5/6->6/6 подтверждён реальными repo-операциями (`recordNewYearStepsProgress`, `recordNewYearVisit`) с идемпотентным 0->1->1 для holiday_week.
- Ограничение evidence: heavy end-to-end exact_2 recovery после сбоя при отключённой обычной Triumph-очереди подтверждён кодовым путём (`ingestNewYearMatchdayExactScores` вызывается отдельно, без `rpc_resolve_matchday`/пересчёта матча), отдельный PG fixture не собирался.

## 2026-12-17 - Stage 04.5.3 B (server-authoritative normal-map trials)

- B implementation: reused existing pure game logic modules as server-authoritative source of truth (public/trials/games/football-game.js for fan/manholeUltra, public/trials/chaos/claw.js for gift, public/trials/chaos/warehouse.js for passenger). No demo service / no QA route wired into normal game.
- Server wrappers added (lib/repo/trials/{football,gift,passenger,*-attempt}.ts) with redaction of football correct/source before allowed reveal. Client sends only action inputs; server advances by DB clock and persists state.
- creditVerifiedTrialWin remains the only credit path (inside ctOnTrialAttempt on server-confirmed won transition). Existing cooldown/attempt lifecycle reused.
- UI wiring: decorative master-egg scene remains the discovery/art surface; after scene user can open training/real attempt via MasterModuleTrial on normal winter map. No debug buttons added.

## 2026-12-17 - Stage 04.6 (C2 integration)

- Пакет C2 использован как источник истины; скопирован в `public/triumph-cinema/`. Оригинальный архив не менялся. Для браузерного импорта без importmap добавлен `public/triumph-cinema/cinema/index.app.js` (оригинал `index.js` сохранён); в public-копии пропатчены 3 vendored-файла (`GLTFLoader.js`, `utils/BufferGeometryUtils.js`, `utils/SkeletonUtils.js`) — bare `three` -> относительный путь к `vendor/three/build/three.module.js`. Восстановлен `vendor/three/build/three.core.js`.
- Маппинг сцен: `santa_gift -> santa/santa`; уровни 1/2/3/4 -> `professional/master/elite/legend`. В cinema передаются `baseLevel/finalLevel` из серверного состояния (`levelEarned/levelFinal`); до старта сцены в обычном режиме не раскрывается повышение.
- Реальный поток награды сохранён server-authoritative: `open/list/select/confirm draft/resolve case` actions не заменены; cinema только презентация. Close/skip/error сцены не блокируют серверный поток.
- Поведение: крестик/Escape закрывает сцену и сохраняет право (onClose, без загрузки вариантов); «Пропустить» завершает сцену и переводит к загрузке вариантов/продолжению (onDone).
- Повышение на карте: при `WINTER_TRIUMPH_CHESTS_ENABLED=true` `PromotionReward` использует `ensureAndOpenPromotionTriumphChestAction` + C2 + `TriumphChestChoicePanel` (6 наград). При выключенном флаге сохраняется legacy `choosePromotionRewardAction` (racer_pack). Завершение выбора promotion-chest помечает legacy claim сервером (существующая логика repo) — дубль не выдаётся.
- UI выбора: `TriumphChestChoicePanel` — 6 семейств, реальные описания/доступность/причина недоступности, выбор коллекции где нужен, подтверждение, draft/case шаги. Квитанция показывает серверный результат; для racer_pack вызывается существующая сцена кубиков (`showRacerRewardScene`), для tactical_set — `TacticalSetCinema` (local-preview), для individuality_set — карточка редкости + ссылка на гардероб `/profile/me`.
- Public-пакет C2 очищен до runtime+лицензии: удалены docs/QA/demo/scripts/tests/служебные файлы; сохранён `vendor/three/LICENSE`.
- Acceptance stand (изолированный): PG `footballrace_stage046_acceptance` на 127.0.0.1:55459, 41 миграция; auth contour stage03 (GoTrue 32391/gateway 32390, vars `E:\topprojects\FootballRace-Handoff\final-review\stage03-auth-vars.json`); сид `scripts/stage046-acceptance-seed.mjs`; app http://127.0.0.1:32396.
- Найденная/исправленная проблема сессии: русские строки в новых UI-компонентах были повреждены encoding-ом (mojibake) — переписаны корректным UTF-8.

## 2026-12-17 — Stage 04.6.1-01 workspace handoff

- Визуальные правки по предыдущему ТЗ приостановлены; прогресс сохранён.
- Зафиксирована база передачи: `31f1a4f50d0bf07d23f9ee79bd53118f6b356cf5` (tree `2dcb2f1151a37ddd1b7f5503ef4f843c7e9411a7`, tag `stage04.6.1-01-base`).
- Подготовлен переносимый ZIP для визуального разработчика: `E:\topprojects\FootballRace-Handoff\final-review\_transfer_04_6_1_01\FootballRace_Visual_Workspace.zip` (SHA256 `72dba67ec2d1447ac913a7e909e494bba4bb5a4d9d1488cb9325038e275fb7bf`).
- В export copy добавлен изолированный visual-workspace адаптер (без реальных DB/GoTrue/auth/RNG основной игры); изменения перечислены в OWNERSHIP/README_RU внутри ZIP.
- Smoke распакованной копии (Windows, Playwright+Edge headless): карта, collection I->IV до результата, history/replay подтверждены. Открытие находки как полный server-flow в mock не автоматизировано (карта показана). S4 покрыт частично (см. SCENARIOS.md в ZIP).

## 04.6.1-01 D1 (2026-12-17) — mock-сценарии только в export-copy
- Решение: все недостающие S4 сценарии/панель сценариев/задержка/ошибки реализованы только в export-копии (`FootballRace_Visual_Workspace`), без изменения основного игрового кода репозитория.
- Обоснование: ТЗ запрещает менять основной игровой код и делать художественные правки; нужен автономный пакет для визуального разработчика.
- Ограничение: mock имитирует состояния/ответы UI, не заменяет реальный server-flow/БД/идемпотентность.

## 04.6.1-01 audit-fix (2026-12-17) — контрактный патч mock
- Решение: исправить export-copy mock до контрактных форм реального server API (без изменения основного игрового кода и без перезаписи визуальных компонентов).
- Решение: не пересобирать полный 630MB архив; выдать маленький ZIP-патч.
- Решение: SHA256SUMS манифест workspace генерировать без включения самого себя.
- Решение: scout_draft pending моделировать контрактно (`options[].cardId/playerName/rarity/setId`, picks, collection, version/family/level/createdAt); mystery_case — детерминированный завершённый путь (валидный по контракту).

## 2026-12-18 — 04.6.1-03 reward-details contract (additive)
- Решение: добавить в `options[]` (`getTriumphChestOptionsAction`) `publicContents` (<=240, русский) и `publicDetails` (version `triumph-reward-details-v1`, guaranteed/possible/conditions/steps, imageKey/qty/range/rarity) из тех же серверных правил, без весов/процентов/скрытых ID.
- Основание: ТЗ reward-details (FOOTBALLRACE_0461_03_OPENCODE_REWARD_DETAILS.md) + требование 03 v2 о CONTRACT_DELTA при новых полях.
- Совместимость: аддитивно; существующие поля не удалены; scout draft pending по-прежнему санитизируется (optionKey only).
- Проверка: `tsc --noEmit` PASS; `vitest tests/unit/triumph-reward-details.test.ts` PASS (28).

## 04.6.1 F4.3 · решения
- Ограничение относится к позиции до броска: переход с 80 на 81 не тратит зимний пропуск; каждый следующий новый бросок главы II проверяет и расходует его одной транзакцией с кубиком.
- Событие выключено без явных флага и даты. Лимит общий по календарю, персонален только факт расхода, к 09:00 МСК. Миграция 0044 не включает событие.
- Модальная/немодальная зимняя сцена и открытие награды держат очередь сюжета. Прочитанный Кубыч запоминается на текущем профиле и устройстве; повтор Ф5 не показывает закрытую реплику.
- Янтарное заполнение на Складе означает «на проверке», не начисление баллов. Штатные GLB, приёмка наград и обычный opener сохраняются.

### F4.3.1 · Решение владельца
Только целевые исправления приёмки F4.3. Не добавлять функции, не расширять QA-матрицу, не начинать 04.7. Управление Склада, принятая сложность автомата и запоминания предметов сохранены. Серверное решение по жизни, времени и наградам Снеговика не переносится на клиент.
Техническая фиксация F4.3.1: UI-эффект броска Снеговика не подтверждает попадание; новый матч не стартует до видимой подготовленной сцены. Архитектурные маски скрывают пасхалки только в покое, не меняют ID и не перекрывают штатные сцены после активации. Пустой журнал не скрывает вход, но не публикует выпуск автоматически.

- Составы 5+2. Владелец утвердил случайный автоподбор подходящих карточек в основу и запас. Подбор заполняет свободные места, заявка подтверждается обычной кнопкой. Сохраняются прежние селектор матчей и зимнее поле.
