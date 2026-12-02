# Working State

## Current goal
2026-12-01: Stabilize production after Vercel migration. User chose **Option C**: first audit env/settings and confirm Supabase connection method/keys are correct; if cold CONNECTION_DESTROYED/pooler instability remains after that, make a separate explicit decision between reading-path optimization on Vercel vs moving to a long-lived host.

## Latest (2026-12-01)
- **Vercel migration complete:** Hobby project `zadira/football-race` (`prj_75JXMOdzIFRri0sXNwbandZMo3G2`), repo/branch `frontend-finish`, env imported, domain `football-race-delta.vercel.app` kept/assigned Production, function region `dub1`.
- **Site currently in maintenance mode (intentional).** `684f7fc` (`chore: temporary maintenance mode`) deployed; root URL returns 503 maintenance page. `api/cron` excluded by middleware matcher.
- **Known symptom before maintenance:** intermittent `Application error` / `Данные сезона не загрузились`, code `2927156894`, Vercel `[onRequestError] Error: write CONNECTION_DESTROYED aws-1-eu-west-1.pooler.supabase.com:6543`. Cold loads sometimes 10-12s after resilience patches.
- **DB connection in code:** `lib/db.ts` forces Supabase tx pooler 6543 for `pooler.supabase.com`, `prepare:false`, `max:1`, `ssl:'require'`, short idle/connect/lifetime timeouts. This matches D2 / tx-pooler intent.
- **Resilience patches already deployed before maintenance:** snapshot retries/timeouts/stale-file/unstable_cache/safe fallback; non-blocking layout; cron snapshot warmup; query fallbacks in matchday/reference/collection paths. These reduce user-visible crashes but do not remove pooler instability root cause.

## Checks run (2026-12-01, actual results)
- `npx tsc --noEmit --pretty false` — PASS after maintenance middleware change.
- `git status --short` — shows modified `docs/WORKING_STATE.md` and unrelated pre-existing dirty/untracked files (must not touch): `docs/superpowers/specs/2026-11-22-board-phase1-pack-choice-and-new-mechanics-design.md`, `lib/data/team-names.ts`, `lib/game/board.ts`, `tests/unit/board.test.ts`, `.playwright-mcp/`, `tmp/`, `клубы/`, `сборные/`, `public/packs/club-pack.orig.png`, `public/packs/national-pack.orig.png`.
- Repo/env audit (read-only, no secret values exposed): verified env names used by code (`lib/env.ts`), `.env.example`, and names present in `tmp/vercel-env-import.env`; verified DB host/port shape is pooler 6543; verified `.env.local` is gitignored, `tmp/vercel-env-import.env` is currently untracked inside untracked `tmp/`.
- Not verified this turn: Vercel dashboard/logs (browser session expired), Supabase dashboard settings, live cron-job.org status after maintenance.

## Decisions / explicit approvals used
- User explicitly approved earlier: Vercel access/migration, env import, keep `football-race-delta.vercel.app`, fix/deploy end-to-end, commit+push+auto-deploy.
- User chose **Option A** earlier for temporary shutdown: maintenance page deployed (`684f7fc`).
- User chose **Option C** (2026-12-01, this conversation): audit env/settings and confirm connection/keys first; only after that make a separate explicit decision between Vercel read-path optimization vs moving to long-lived host. **No code migration/host move implemented.**

## Not done / residual risks
- Cannot confirm from repo alone that Vercel Production env values are current/correct (values are secret; dashboard access unavailable).
- `tmp/vercel-env-import.env` contains secrets and is untracked; `.env.local` contains local secret DB URL. Cleanup/handling needs care and must not leak secrets.
- ADMIN_EMAILS appears in env example/import but is not read by app code; may be stale.
- Snapshot architecture remains heavy and serverless-unfriendly; even with correct tx pooler settings, cold/contended loads may remain slow or flaky.
- Maintenance mode is active; user-facing site is intentionally down until reverted.

## Next step
- Provide user with exact env/settings audit checklist for Vercel + Supabase + cron-job.org (no secrets). User confirms/corrects dashboard values.
- After confirmation, if instability remains, present explicit decision: optimize read path/caching on Vercel vs move to long-lived host. Do not implement either without user choice.