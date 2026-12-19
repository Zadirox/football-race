# Promotion and tactical visual handoff

The newer Tactical Set receiving scene, all six confirmed-result adapters,
and current acceptance instructions are in [FRONTEND-RECEIPTS.md](./FRONTEND-RECEIPTS.md).
Historical development notes below describe what was available before
the final-art and frontend-completion passes, not absent features today.

The live chooser still submits only the existing racer_pack claim. No
promotion contents, rarity, eligibility or idempotency are calculated by
the client. The received scene is presentation only, after the server
returns a fresh claim. An already claimed result refreshes the map
without replaying the reward scene. The native result dialog is deliberately
independent of the React promotion offer so Next revalidation can remove
the claimed offer before or while the player sees the result.

The frozen Master contains the authored racer cinematic cue
public/soundscape/gameplay/pack-new.racer.ogg, but no verified dedicated
Racer visual model, scene source, or texture. The scoped cue public copy
retains source bytes (SHA-256
8701ad90d880d4dd43f3ee69cb2e94a5b66d2edfa66e7234022b3269481d01d7)
and gain 0.81 from the Master registry. The result uses the current
FootballRace dice treatment, not a purported copy of a missing scene. The
four verified division pack models must not be used to represent the
Racer award: they belong to the separate Promotion Pack choice, whose
server action is not available. Tactical Set, Draft, Mystery Case and
Individuality Set are also not exposed as live choices.

The pre-existing tactical inventory renders exact V2 models from
public/assets/items/3d/, matching the integration asset registry:

- shield: b2f1ab89ed7fce20e4f04bb2dcd3afb4fa819d3fec390ed2a6535c897c668deb
- second-chance: 82a823ab4d3b7f609797a3c5939879959c789cc88d89f0b89d3e683ccbbf82a1
- cleanse: 020feb3b6a90822f10d53e7c030914fdf28eccc4b98fcf7ebc4b679de1e5f875
- trip: e22d0a98c3ddc5251b003ec1d68901623d672bb8a36eaaf75b7e6b66bc9c4d38

Keep that read-only presentation. Item issuance and use, overflow, the
automatic shield boundaries and permitted targets are an open product and
server gate. Do not bind a visualization to local-only use or grants.
Ordinary football packs remain unchanged.

## Verification

- PostgreSQL 18.6: winter roll/promotion regression and promotion rules
  test, 2/2 passed. The integration test checks the actual claim and its
  duplicate under concurrency.
- Chromium component harness at 390 × 600, reduced motion: fresh receipt
  outlives removal of the React offer; exact cue is requested; already
  claimed and rejected responses do not render a new receipt; Escape
  clears cinematic state and returns focus to the map. This harness
  supplies controlled server responses. It is not a full Next/Auth E2E.

## Exclusive aura ceremony

The existing server-owned achievement route and equip action are unchanged.
The host now enables the frozen Master creative option on the existing
CinematicLayer; PrizeEngraving is identical to the frozen source, and
reveal.mp3 still matches SHA-256
68cad07cea3d71f63c719ea1c4b8e98fb4007ef9f99ac5b593600c8dd42887b3.
Real Chromium component QA: WebGL opened on the introductory phase (did
not asynchronously skip on supported browsers), final creative art rendered
after Skip, and the equip callback ran only after user chose Equip.
With WebGL intentionally unavailable, the final controls opened without
calling the equip callback. Both modes cleared cinematic state on Continue.
The component harness used a controlled equip callback and did not verify
the end-to-end eight-victory grant. No device performance results implied.

## Reward asset rehearsal (local visual QA only)

Run the isolated project with FOOTBALLRACE_VISUAL_QA=1 in development and
open /winter-master-qa/rewards. This route returns 404 in production even
with the flag. No action, store, reward RNG, inventory, bridge or game
session participates. The controls say preview/clip/cue, not claim or
acquire. A missing model is reported rather than replaced with fake art.

| Reward | Verified components in the handoff | What is still absent or unapproved |
| --- | --- | --- |
| Promotion Pack | Four exact final-registered division GLBs; exact Master cue | The final GLBs have no clips. All four historical author v1 GLBs contain idle/anticipation/open/reveal, but their hashes differ from the final registered assets. They are references, not shipped replacements. Confirm compatible animation sources or provide the approved final opening. No active grant contract. |
| Tactical Set | Four exact integrated V2 item models; exact Master cue | No dedicated opening scene. Issuance, overflow and application targets are still undecided; no live claim. |
| Scouting Draft | Exact Master cue | No approved dedicated board/offer scene or authoritative player options. Rendering the existing football pack or an invented player draw would be misleading. |
| Mystery Case | Four exact final GLBs, each with original unlock/open/close; exact Master cue | Preview runs the baked animations, not a reconstruction. Settlement/contents and available starter model are still server/decision work. |
| Individuality Set | Exact Master cue; ordinary cosmetics are independently inspectable in the existing cosmetics gallery | No dedicated set scene or approved reward selection contract; does not equip or grant. |
| Racer Pack | Exact Master cue and current server-confirmed dice presentation | No verified standalone Master visual asset or opening scene was found. The live receipt remains intact. |
| Exclusive Christmas Thief | Exact authored scene and protected score already bound to the existing achievement flow | It is separate from the six promotion choices. No change in this rehearsal block. |

The approved models are referenced from their existing public paths, not
duplicated or re-encoded. A case clip preview is a single direct playback
of that embedded clip with independent per-preview animation state.
Reduced motion applies the final baked pose immediately.
The five new OGG copies are byte-for-byte from the frozen Master
gameplay registry, volume 0.81. Racer's previous exact copy is reused.
No ordinary football pack assets or opening logic are changed.

Verification of this block: 19/19 provenance tests passed (12 model
hashes and clip lists, six exact audio hashes, no invented fallback
for missing visuals). An isolated Chromium run rendered the component
with WebGL, compared prepared, intermediate and final Professional
case frames, fetched all 12 approved GLBs and all six cue files, and
checked that the controls fit a 390-pixel viewport. This component
harness does not authenticate, settle rewards or demonstrate measured
performance. The QA route is separate from the live game by design.

## Full local playbacks

The existing local QA route now offers the complete asset playback for all
four Promotion Pack models and all four Mystery Cases, in addition to the
standalone case clip controls. At reveal, a separate receipt view appears;
in this route it is an inert, marked example with no sample grants. A future
authorized host can use WinterRewardCinematicBridge and render only the
rows from an already-confirmed server receipt. The sequence accepts no game
writes or pending loot, and replay cannot grant anything. See
REWARD-SCENE-SOURCE-AUDIT.md for source verification, the V1→V3 decision,
and technical proposals for the three missing original scenes.
