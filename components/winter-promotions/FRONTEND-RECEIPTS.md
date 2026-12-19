# Winter promotion receipts · frontend handoff

The existing live Racer action, race receipt ownership, tactical use workflow, ordinary football packs, server rules, assets, and migrations are not replaced. This block adds a dedicated **Tactical Set receiving** scene and a read-only adapter for displaying existing or future results, not a way to receive or equip items.

## Tactical Set scene

- `components/winter-promotions/TacticalSetCinema.tsx` · "Экипировочная": sealed kit, opening plate, the supplied item rows, separate receipt, then optional one-at-a-time 3D inspection. The kit is a newly staged frontend backdrop, not a previously approved physical GLB.
- Reference paths: `public/assets/items/3d/{shield,second-chance,cleanse,trip}.glb`; the approved Variant A PNG path comes from `winterTacticalArt`. Existing `TacticalItemPreview` owns the WebGL canvas and uses the exact original model with its approved image fallback. Assets are not copied or re-encoded.
- Receiving cue `/art/winter-promotions/audio/pack-new.tactical.ogg`, original Master gain .81, distinct from item-use SFX. Original SHA-256 `7fe1f7d91a374b577ac75ebb35060c7c7677cb0a23acbc20ac2a00b358ad14df`. Opening and composing are visual only; no automatic reveal of items absent from the trusted list.
- Button/Escape skip advances to the same receipt, not a claim. Reduced motion takes the same path without plate travel. Replaying only resets the local beat/inspection; it never consumes, rolls, opens or issues on the server. Hiding the tab mid-sequence settles to the receipt and stops the cue.
- Development-only guarded QA: `/winter-master-qa/cinematics?scene=tactical`. Fixture demonstrates the four approved physical items without fictitious counts, awards, targeting, or slot changes. The model QA page links to this receipt separately from the tactical-use lab.

## Adapter by reward type

The contract is **a proposed frontend receipt DTO**, not the shape of the currently deployed actions. Use trusted host authorization and authoritative data before calling the adapter. Keep request/retry and transactional idempotency in the host, never in the movie. `lib/game/winter-reward-receipt.ts` exports `readConfirmedWinterReward(raw, { kind, receiptId })`, `ConfirmedWinterRewardReceipt`, and `WinterRewardViewState`. The ID must be the current authorized record's immutable identity, not an offer generated on the client. A malformed, differently typed or mismatched record returns null; do not recover by inventing contents. Map this to a safe unavailable/error state.

| `kind` | Additional fields after `{source:'server-confirmed',receiptId}` | Reused presentation |
|---|---|---|
| `promotion` | `division: professional\|master\|elite\|legend`, `rows: {key,label,note?}[]` | Existing four exact GLBs and fallback choreography. No replacements. |
| `briefcase` | same division and row fields | Existing case actors/clips, with continuous lock pose. |
| `tactical` | `items: {item,count}[]` with known IDs, positive integral counts, no duplicate IDs | New staged receiving and inspection. Supply aggregate count only after settlement, not while asking someone to choose or resolve overflow. |
| `draft` | `selected: { id,title,subtitle?,imageSrc? }`; optional local-root image the host already approved | Existing dossier scene in confirmed mode; prior options and explicit confirmation are still separate in `ScoutingDraftCinema`. Only actual server completion supplies selected player. |
| `identity` | `cosmeticId` matching the registered locker item | Existing Captain Locker receipt/inspection. Ownership/equipment is a separate host responsibility, not implied by preview. |
| `racer` | `dice: {tier,count}[]` known tiers, positive integral counts and no duplicates | Existing native Racer modal and exact original cue. Deployed action still uses its existing fresh-success guard and typed server offer projection; the new adapter doesn't replace that. |

Mount `<ConfirmedWinterReward view={...} onDone={...} />` after the trusted host publishes a record. `idle` renders nothing; `pending`, `unavailable` and `error` never mount a reward scene. A confirmed receipt remains readable even when its 3D asset cannot load (division scene `К содержимому` bypasses animation). A duplicate claim can reopen the same already-authorized receipt manually, but must not auto-play a fresh-grant cue or submit another request. Unsupported division and malformed model content do not suggest another award.

## Acceptance

- Drive an authenticated authorized result into the view; capture pending → committed → healthy receipt, plus rejected, stale, and duplicate cases. Check that close, skip, replay, mobile/reduced motion, WebGL-off and interrupted tabs never issue another command.
- For Tactical Set, compare server record and read-only inventory before and after the first actual claim: use the server's item IDs/counts only; replay leaves inventory unchanged. Validate overflow/targeting through their authoritative rules once supplied. In QA, verify zero write requests.
- Match the original source audio and GLB/PNG hashes; inspect on a physical GPU/audio device. Software browser checks do not prove physical frame pacing or perceived loudness.
