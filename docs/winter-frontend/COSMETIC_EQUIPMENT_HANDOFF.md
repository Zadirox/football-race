# Cosmetics and tactical frontend handoff

The approved models, effects, poster files, sounds, standard pack sequence, gameplay rules and server handlers are unchanged by this work.

## Authoritative collection / equipment

- `lib/game/winter-equipment-contract.ts`: exactly 25 approved frontend IDs, one exclusive aura; `WinterEquipmentSnapshot = { revision, ownedIds, active }` is a complete **own** inventory projection. If the read model is missing, display is unknown, not empty/missing. The active projection is validated against known IDs, slot families and confirmed ownership.
- `components/winter-identity/WinterEquipmentCollection.tsx`: 25-item browser, obtained/missing states, preview and four slots. An eventual server caller supplies `snapshot`, `source:'server'` and `submit(intent)`. In ordinary play only the read model is used. Current authority for the already equipped special aura still comes from existing `equippedWinterAuraIds`.
- `WinterEquipmentIntent` contains an opaque revision, an approved display item ID, its slot, and equip/unequip. An eventual backend must authenticate the profile; verify season, ownership, revision, applicable eligibility including the exclusive-aura rules; update the one slot in a transaction; and handle concurrent or retried requests without duplicate effects. Return a rejection or an authoritative complete updated snapshot with a new revision. The client does not optimistically write ownership or slots and accepts only the matching result source.
- `projectWinterEquipment` maps confirmed slots to the existing public `PlayerView.winterCosmetics` renderer keys and a separate exclusive flag. Use the existing server-verified exclusive equipment projection for `equippedWinterAuraIds`; never replace it with a query flag or local preview state. Public opponents receive only active render keys, never their complete item ownership list.
- `components/winter-cosmetics/WinterCollectionEntry.tsx` retains the approved showroom as default and offers a sibling read-only collection tab in the winter map. No endpoint is added.
- `/winter-master-qa/equipment` provides a labelled local scenario (including rejection). Test state lives in that mounted lab only. It never writes to the actual profile, map, database, or browser storage, nor grants the exclusive aura.

## Tactical inventory and applying an item

- `components/map/TacticalInventory.tsx` retains read-only inventory and original 3D models. Its optional `usePresentation` is an explicit integration prop: the current live map does not pass it. The entry is available only for the viewer's held item, not another player's inventory or an unowned catalogue sample.
- `lib/game/tactical-presentation.ts`, `components/winter-tactics/TacticalUseStage.tsx`: the server supplies available item actions; for targeted actions it supplies a list of eligible target choices identified by opaque tokens. The UI displays only those choices, preserves the confirmation step, and displays the authoritative receipt or rejection only after the transport returns. The server independently validates recipient eligibility, item availability/copy choice, current turn/season and all combat rules, consumes the item atomically if applicable, and handles retried requests; the client's position in the visible tray is not a storage slot identifier.
- The receipt binds `source`, `eventId`, and `item`; its optional notice is intended only for the verified viewer. A refreshed inventory consuming the last copy does not swallow an in-progress receipt, but it disables the next selection.
- `/winter-master-qa/tactics/inventory` links the existing target/confirm/effect/result presenter to a labelled QA inventory; no fixture spends real items or modifies a game result. Existing standalone tactical lab remains intact.

## Remaining backend/acceptance

- Production issuance and equipment of the ordinary cosmetics, authoritative transport and projections, and tactical combat are not implemented here.
- Actual equipped-roll and both moving-player trajectories require a separate fresh live/browser verification with the authoritative data or scoped QA projections; a showroom clip or local slot simulation is not proof of the real winter map trajectory. DirectX/Windows hardware and production are outside this test pass.
