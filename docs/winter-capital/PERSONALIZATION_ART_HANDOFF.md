# PERSONALIZATION_ART_HANDOFF — Winter Capital (Stage 01 handoff)

Дата: 2026-12-14  
Статус: технический handoff для художественной/продуктовой доработки страницы персонализации (Stage 02+). Художественную переработку в этом этапе не делать.

## 1) Что уже есть (факт)

### Клиентские компоненты (существующие)
- `components/winter-identity/WinterEquipmentCollection.tsx` — основной UI коллекции/экипировки (слоты, фильтры, выбор, предпросмотр, equip/unequip через `submit` transport, локальный/серверный режим).
- `components/winter-identity/CaptainLocker.tsx` — preview-сцена (`LockerPreview`) для предмета.
- `components/winter-identity/catalog.ts` — каталог UI-элементов (семейства/карточки/названия/постеры).
- `components/winter-identity/posters.ts` — постеры/превью.
- `components/winter-cosmetics/WinterCollectionEntry.tsx` / `winter-collection-entry.module.css` — точка входа в коллекцию.
- `components/winter-cosmetics/WinterCosmeticGallery.tsx` — галерея косметики (включает спец-эффект `christmas-thief` в превью).
- `components/winter-cosmetics/EffectStage.tsx` / `ModelStage.tsx` / `DiceSoundSample.tsx` — превью VFX/моделей/звука.
- `components/winter-cosmetics/WinterMapCosmetics.tsx` — рендер обычных косметических предметов на карте (token/dice/trail/aura 01–06).
- `components/winter-cosmetics/WinterRollSkin.tsx` — скин кубика при броске.
- `components/christmas-thief/ChristmasThiefReward.tsx` — экран/контролы наградной сцены и экипировки эксклюзивной ауры (текущий временный UX в карточке достижения).
- `components/christmas-thief/ChristmasThiefCinema.tsx` — оригинальная наградная сцена (cinema).
- `components/christmas-thief/WinterMapAuras.tsx` + `AuraEngine.ts` / `Aura.tsx` / `aura-shaders.ts` — рендер эксклюзивной Christmas Thief ауры на зимней карте.
- QA-страницы: `app/winter-master-qa/*` (equipment/mechanics/cinematics/rewards/tactics/tactics/inventory). Доступ только при `winterPresentationEnabled` (локальный QA-флаг + loopback env).

### Серверные/данные (существующие)
- `lib/game/winter-equipment-contract.ts` — контракт экипировки/снимка инвентаря (слоты, IDs, snapshot, intent, receipt, project/observe).
- `lib/game/winter-cosmetics-map.ts` — map-loadout (renderer keys 01–06) + QA palette (`qaWinterMapLoadout`, `readWinterMapQaStart`).
- `lib/actions/winter-cosmetics.ts` — server action экипировки **только** эксклюзивной `christmas-thief` ауры (`equipChristmasThiefAuraAction`).
- `lib/repo/winter-aura.ts` — серверное состояние выдачи/экипировки эксклюзивной ауры (в т.ч. `reward_scene_pending`).
- `lib/repo/trials/attempt.ts` — серверная фиксация победы испытания и выдача награды (8/8 secret hunter -> cosmetic grant).

## 2) Слоты экипировки (4)

Слоты (`WINTER_EQUIPMENT_SLOTS`): `token`, `dice`, `trail`, `aura`.

## 3) ID/форматы (факт)

- Токены: `token-01..token-06`
- Кубики: `dice-absolute-zero`, `dice-magma`, `dice-emperor`, `dice-matrix`, `dice-christmas`, `dice-singularity`
- Трейлы: `trail-01..trail-06`
- Обычные ауры: `aura-01..aura-06`
- Эксклюзивная аура награды: `christmas-thief` (слот `aura`)

Map renderer keys (обычная косметика на карте): `01..06` (`WINTER_COSMETIC_KEYS`) для `token/dice/trail/aura`.  
Эксклюзивная `christmas-thief` **не** кодируется ключом 01–06 и рендерится отдельной системой.

## 4) Текущее состояние владения/экипировки (важно)

### Реализовано (Stage 01)
- Серверное владение/выдача/экипировка **только** для эксклюзивной ауры `christmas-thief` (награда secret hunter 8/8).
- `reward_scene_pending` / unseen grant логика для первого показа наградной сцены.
- Обычная косметика (6 token + 6 dice + 6 trail + 6 aura) отображается через QA-палитры/preview-механику и локальные preview-контракты; **реального серверного владения обычной косметики нет**.

### Не реализовано (это Stage 02, не делать сейчас)
- Серверный инвентарь/ownership для обычных косметических предметов.
- Серверная экипировка обычных token/dice/trail/aura (кроме уже существующей эксклюзивной aura action).
- Покупка/выдача/миграции/экономика обычной косметики.

## 5) Различие QA-примерки и штатного владения

- **QA-примерка (локально/визуально):** `qaWinterMapLoadout` / `winter-cosmetics-qa=01..06` на карте, QA-страницы `/winter-master-qa/*`, `WinterEquipmentCollection` в `local-preview` режиме с fixture/transport. Не означает владение.
- **Штатное (серверное):** только `christmas-thief` aura ownership/equip state (`winter-aura.ts` + `equipChristmasThiefAuraAction`).

## 6) Оригинальные ассеты и ограничения VFX

- Оригинальные визуальные ассеты/шейдеры/материалы не заменять и не "улучшать" произвольно.
- Эксклюзивная аура: `components/christmas-thief/AuraEngine.ts`, `Aura.tsx`, `aura-shaders.ts`, map-обвязка `WinterMapAuras.tsx`.
- Обычные map-VFX: `components/winter-cosmetics/master-vfx/*` и `WinterMapCosmetics.tsx`.
- Dice skins (модели/звуки): см. `components/winter-cosmetics/game-models.ts`, `winter-roll-skins/*`, `WinterRollSkin.tsx`.
- Текущее Stage 01 исправление по ауре было только техническим (привязка масштаба к ширине токена), без изменения шейдеров/материалов.

## 7) Требования к отдельной странице персонализации (для следующего этапа)

- Отдельная страница/экран персонализации (не временный блок в достижении).
- 4 слота экипировки: token / dice / trail / aura.
- Понятное разделение: "в коллекции / экипировано / недоступно (preview-only на Stage 01)".
- Для `christmas-thief` (эксклюзивная награда): показывать реальный серверный статус владения/экипировки.
- Повтор наградной сцены — внутри карточки достижения/экрана награды достижения (не как основной вход в персонализацию).
- Не путать "предпросмотр в QA" с "выдано навсегда".
- Не ломать текущие игровые правила/экономику/серверные инварианты.


## 6.1) Адаптивный VFX-механизм (Stage 01, техническая основа)

Реализовано для эксклюзивной ауры Christmas Thief (map) через существующую систему читаемости VFX (`components/vfx-readability/profile.ts`) — без второго независимого механизма масштабирования.

- Масштаб ауры = ширина токена в world units * `profile.auraScale` (пропорционально токену, без двойного масштабирования DOM/WebGL).
- Защитный cap: `maxScale=1.18` (от ширины токена).
- Плавная адаптация по zoom (map cover zoom): far/small zoom уменьшает scale/glow/arc alpha/secondary/particles; close zoom сохраняет оригинальную детализацию.
- Canvas/объекты не пересоздаются при zoom; обновляются только uniforms/transform/видимость.

Настраиваемые параметры (для художественной доводки, без правки шейдеров/материалов):
- файл: `components/vfx-readability/profile.ts`, константа `MAP_AURA_READABILITY_TUNING`
- `scaleFar/scalePlay/scaleClose`, `maxScale`
- `glowFar/glowPlay/glowClose`
- `arcFar/arcPlay/arcClose`
- `secondaryFar/secondaryPlay/secondaryClose`
- `particlesFar/particlesPlay/particlesClose`
- пороги/шаги: `minZoom/maxZoom/steps`

Объективные измерения (детерминированно, `getVfxReadability`): `docs/winter-capital/evidence/stage01/aura-adaptive-measurements.json`.
Сравнительные скриншоты (smoke/QA, без художественного анализа моделью): `docs/winter-capital/evidence/stage01/aura-qa-desktop.png`, `aura-qa-mobile.png`, `disabled-webgl-32296.png`, `enabled-webgl-32296.png`.

Ограничение: обычные 6 аур (01–06) используют master-vfx Aura61 bundle; общий механизм применён там, где совместим (exclusive aura path). Для полной художественной настройки 01–06 требуется решение Шмакадека/владельца.

## 8) Что проверить дизайнеру/владельцу отдельно (визуально)

- 4 значка secret hunter (бронза/серебро/золото/алмаз, концепт «Печать тайного архива») утверждены владельцем 2026-12-15 и подключены только к достижению `secret_hunter` (`public/art/reward/tiers/*.svg`); глобальные значки остальных достижений не менялись.
- Читаемость и уместность масштаба эксклюзивной ауры на карте при разных zoom/экранах.
- Компоновка будущей страницы персонализации (UI/арт-дирекшн) — вне Stage 01 кода.

## 9) Stage 02 update (server-authoritative, 2026-12-15)

- База: `codex/winter-final` @ `c6fbac3` (Stage 02 server wiring). Спека: `docs/opencode/OPENCODE_STAGE_02.md`.
- Реальный серверный ownership/loadout теперь есть для 24 обычных предметов + отдельный exclusive `christmas-thief`.
- Источник истины (server): `winter_cosmetic_grants` (permanent ordinary ownership, profile_id, unique owner+item) + `winter_cosmetic_loadout` (active slots + revision) + existing `achievement_grants`/`winter_aura_equipment` mirror for exclusive.
- Публичная проекция: `PlayerView.winterCosmetics` (render keys) и `SeasonSnapshot.equippedWinterAuraIds`; приватная: `SeasonSnapshot.myWinterEquipment` (`{revision, ownedIds, active}`).
- Actions: `getMyWinterEquipmentAction()`, `equipWinterEquipmentAction({revision,slot,op,itemId})` -> `{source:'server',kind:'accepted',snapshot}` или rejected (+optional recovery snapshot). Legacy `equipChristmasThiefAuraAction(boolean)` сохранён как compat adapter.
- UI вход: `/personalization` (обычный маршрут) и карта -> «Витрина» -> «Коллекция и слоты». `WinterEquipmentCollection` принимает `snapshot/source/submit` и подтверждает только после server response.
- Состояния UI: owned/locked/active/unknown; locked = только предпросмотр, экипировка запрещена.
- QA-примерка остаётся QA-only (`winter-cosmetics-qa`, winter-master-qa). Она не выдаёт ownership и не пишет loadout.
- Для художественной доработки Шмакадеку: менять только презентацию компонентов/стилей, не меняя IDs, server contract, grant source rules, revision/conflict semantics, original assets/shaders/materials.
- Обычные 24 предмета пока не выдаются игрокам продуктово (нет Набора индивидуальности); для браузерной проверки использовать локальный additive seed script `scripts/winter-capital/seed-stage02-personalization.mjs` (без секретов в git).
