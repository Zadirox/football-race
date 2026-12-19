# Winter cosmetics: approved 3D preview only

`WinterCosmeticGallery` can be mounted in an explicitly visual QA or read-only showcase. The optional initial category is `tokens` or `dice`; a host may pass its live `muted` preference. The six click-to-play dice sounds are exact original Master preview samples (not used by existing roll or pack flows). It copies the Final Master studio camera, lighting, room environment, plinth and material finish, not a new artwork substitute. It uses one demand-rendered Canvas, loads only the current model, and reuses the already restored files under `public/art/cosmetics/v6`. The original relative texture paths are preserved. Nothing is written to browser storage. The component does not imply ownership, a loot rarity, or equipment.

`node components/winter-cosmetics/verify-models.mjs` compares the 12 GLB and 46 textures to byte hashes of the corresponding frozen Final Master sources, and additionally checks Meshopt, completeness of the relative references, and the six original dice preview sounds.

## Contract boundary

- The integration backend exposes `equippedWinterAuraIds`, `loadChristmasThiefAura`, and `equipChristmasThiefAuraAction`; those are for the exclusive aura only. No replacement is introduced.
- The six ordinary auras, six trails, six dice skins, and six token skins do not yet have a general ownership, inventory, loadout/equip, nor duplication-resistant grant contract in the integrated snapshot. The final per-item reward rarity table is an unresolved product decision. The frozen showroom's art accents and static labels are not loot authority.
- Before a normal collection may offer an equip control, the server needs immutable item IDs and category, persisted grant and current loadout for the authenticated viewer, validated ownership plus category on equip, public equipped IDs for rendering on the map, and authoritative promotion reward handling. Reward option seed, rarity, previous grants and claim idempotency must stay on the server. No local mirror scaffolding is added.
- The 12 model slots and 13 effect slots make 25 items. They do not prove 25 static PNG files. There is no model/card placeholder substituted for missing show art.

## Frozen effect lookup for the later renderer hookup

The effect keys below are Master renderer keys, **not** persisted item IDs. Do not merge the two numeric namespaces or let an arbitrary client key select an equip operation.

| Key | Aura artwork | Trail artwork |
| --- | --- | --- |
| `01` | Полярное сияние | Метель |
| `02` | Снежный барьер | Огненный рывок |
| `03` | Аура чемпиона | Неоновая трасса |
| `04` | Грозовой фронт | Золотая лихорадка |
| `05` | Тёмная материя | Призрачный шаг |
| `06` | Божественное превосходство | Разлом пространства |
| `christmas-thief` | Похититель Рождества (exclusive) | — |

The reference dispatch is Final Master `src/demo/scene.tsx` (`TestToken`): ordinary aura `Aura61` for `01`–`06`, with its existing visual fallback during initial load; `TokenTrail62` with `reborn` for all six and the Elite V6.3 branch for `04`–`06` only. The exclusive aura keeps the existing separate server ownership and Master effect. Do not infer the final fallbacks from old Workbench screenshots; preserve the frozen release settings. The real map renderer consumes this table via the separate read-only loadout contract below.

## Aura and trail audition

The QA-only gallery also previews ordinary auras and trails. It renders from the frozen `Aura61` and `TokenTrail62` implementations (Elite where the release dispatch has it), not re-created shaders or static images. The audition route moves exactly one neutral Master test token in a local viewport. It has no connection to real position, achievements, reward issuance, equipped state, or database. It never portrays the special aura as owned by the viewer.

The checked-in JS/declaration renderer closure is generated from the exact Master artwork; the only source substitution is the scoped URL prefix for the two byte-exact Elite optics. Rebuild from the verified frozen Master Source Assets if needed:

```sh
node components/winter-cosmetics/build-master-vfx.mjs /path/to/verified/master/source
```

## Other game GLBs

`Модели игры` is a separate read-only group: 2 standard football packs, 4 promotion packs, 4 cases and 4 approved tactical V2 items. All 14 files already exist under `public/assets`; no copies or generated replacements are added. Their hashes were checked against both `docs/winter-capital/asset-registry.csv` and the corresponding canonical bytes: the Original baseline (standard packs), Master approved-originals (promotion packs/cases), and the approved V2 runtime ZIP's `items/*.glb` (tactical). The manifest `game-model-integrity.json` records the origin, SHA, size and native clips for each. The same verifier checks all 14 files and native clip inventories.

Only the four case GLBs have embedded clips: `unlock`, `open`, `close`. Their preview buttons play the exact native clips once in an AnimationMixer, without granting anything. The other ten GLBs are inspectable/orbitable, not given synthetic clips. The baseline uses its own opening theater and PNG art for ordinary packs; it does not use either standard pack GLB as its opener. The four approved tactical models were already connected to the genuine tactical inventory preview. Nothing here changes the standard-pack code, route, rules, charges, rewards or server permissions, or claims that the promotional pack/case award flows have a server implementation.

## Winter map entry

The real winter map now opens the read-only showroom in a native modal; a preview Canvas is mounted only while it is open. It includes the exclusive Christmas Thief artwork and its manual authored rare effect alongside the six ordinary auras, six trails, token/dice samples and the verified game models. It displays no ownership controls. The real map equipped aura still uses the existing confirmed-server path.

The tactical inventory has a separate preview for the exact four V2 models using the same Master studio, without modifying original materials. Occupied capacity and item copies come from the supplied server snapshot. The display is ordered by the returned items and does not infer a persisted slot number. Catalog samples are explicitly distinguished from owned copies and never grant, use, equip or remove a tactical item. Closing a modal restores launcher focus and clears the preview Canvas.

## Rendering equipped cosmetics on actual map objects

The winter actor adapter projects each existing interactive DOM token onto the shared winter world Canvas. The button, profile popover, route transform and accessible label remain the game UI; its fallback avatar hides only after the actual GLB is ready and remains available if model loading fails. Actor identity is stable across cells. Auras use the authored continuous rig; trails consume the same projected route motion as the corresponding player in `usePlayerWalk`, and do not emit at rest, while merely panning, or under reduced motion. The existing server-issued Christmas Thief aura takes precedence over an ordinary aura; the preview/ordinary catalog cannot equip the exclusive. Server roll, tier, odds, pips text and routing remain unchanged: the GLB is a visual skin, not the physical representation of the authoritative face. Its authored pips do not determine the result; a large foreground badge and the existing result label display the accepted outcome. An unconfirmed roll displays no result badge.

A backend can return optional `PlayerView.winterCosmetics` using the `WinterMapCosmeticLoadout` projection in `lib/game/winter-cosmetics-map.ts`. Populate it only after resolving persisted owned-and-equipped IDs to the approved renderer keys. There is deliberately no production grant, equip/un-equip UI, API mutation, persistence, inferred ownership, or ordinary inventory fallback. No loadout means the existing token, standard roll art and no ordinary aura/trail. Existing `equippedWinterAuraIds` is unmodified. Keep both projections separate.

To review multiplayer combinations in a dedicated local test stack, enable the existing server-enforced `FOOTBALLRACE_VISUAL_QA=1` loopback gate and open the winter map with `?winter-cosmetics-qa=01` through `06`. Different test players get different visual combinations. These values never enter a request payload or persist, and are ignored if the existing local QA gate is off. Remove the query to restore only server-provided state.
