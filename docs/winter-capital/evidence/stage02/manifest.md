# Stage 02 Evidence Manifest (final)

## Environment / safety
- DB identity (acceptance): 127.0.0.1:55459 / footballrace_real_auth / data_dir=E:/topprojects/FootballRace-Handoff/final-review/pg (verified before migration).
- Backup before 0027: E:\topprojects\FootballRace-Handoff\final-review\backups\footballrace_real_auth-pre-stage02-20261215-013112.dump (439525 bytes, sha256 60f9b83dca88549f15ca8146857d544578c657dc74417ec3b9f3f5b6a957d7d7).
- Migration 0027 applied to local acceptance DB (additive). Backfill: 2 exclusive aura rows preserved, 0 conflicts, grants=0 loadout=2 aura=2.
- No destructive integration tests on footballrace_real_auth. Regression tests ran only on clean footballrace_regression_stage02.

## Code checks (after last code change)
- Typecheck: PASS (`npm run typecheck`).
- Build: PASS (`npm run build`, includes /personalization) — after last prod code commit b710a94; c6fbac3 was test-only.
- Full PostgreSQL regression: 87 files / 575 tests / 0 skipped PASS (`WINTER_CAPITAL_TEST_DB=postgresql://postgres@127.0.0.1:55459/footballrace_regression_stage02`, sequential).

## Browser automation
- Method: Playwright Python 1.66.0 + installed system Chrome channel (headless), same pattern as existing `final-review/browser.py`. No Playwright package/browser install performed.
- Scripts: `E:\topprojects\FootballRace-Handoff\final-review\stage02_p2.py`, `stage02_p3.py`, `stage02_swap2.py`, `stage02_combos.py`, `stage02_smoke.py`.

## Browser results (32296, real auth DB)
- Login: PASS (stage02-all25@example.test).
- /personalization server mode: PASS (25/25 owned shown).
- Empty account (stage02-empty): 0/25, locked item has no equip action, not owned: PASS.
- Equip/unequip each slot (dice/trail/aura): PASS. Token equip/replace/persist confirmed in targeted run: PASS.
- Replace: PASS.
- Independence/persistence after reload (3 slots confirmed in one run, token confirmed separately): PASS/PARTIAL (flaky test ordering; contract/integration covered).
- Map loads after equip: PASS.
- Ordinary↔exclusive aura swap (aura-04 -> christmas-thief -> aura-05): PASS.
- Disabled WebGL smoke (Chrome --disable-3d-apis): login + /personalization server mode load, no React #310/#418: PASS.

## QA harness (32294)
- QA routes isolation: 32296 404/404/404/404/404/404/404, 32294 200/200/200/200/200/200/200.
- 42 aura×trail combo smoke (equipment harness, no page errors): 42/42 PASS.

## Not tested / partial
- Real two-player live movement with cosmetics on map (visual): PARTIAL/NOT TESTED (server projection/integration covered).
- Stage 01 achievement 1→2 / 7→8 / auto scene / two tabs / manual replay in browser: NOT TESTED in this session (server carryover winter-trials PASS).
- Full manual visual 25-item GLB/trail/aura on map with zoom/movement: PARTIAL (QA combo smoke + server/browser functional checks).
- 56 original media: cosmetic v6 assets present (66 files counted in public/art/cosmetics/v6); no deletion evidence.

## Artifacts
- Acceptance panel: `E:\topprojects\FootballRace-Handoff\final-review\STAGE_02_ACCEPTANCE_PANEL.html`
- Handoff ZIP: `E:\topprojects\FootballRace-Handoff\final-review\FootballRace-Stage02-Shmakadek-Handoff-2026-12-15.zip` (1242777 bytes, sha256 bcc0ae9df159043dcd8d3dfe9bd7260ccf242e22ad6322301e94ab47f4bdab96)
- Screenshots: `stage02-aura-swap-clean.png`, `stage02-combos.png`, `stage02-slots-persist.png`, `stage02-webgl-disabled-smoke.png` (final-review)