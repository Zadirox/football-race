# Cloud visual integration: return path

Work on a separate local worktree or copy. The input was the files-only Codex/OpenCode integrated snapshot, reported HEAD `e0fa36f94d1fef04876a72950519eaeadac9d2bd`. The cloud baseline commit identifies the verified restored bytes, not a reconstruction of the hidden Git history. Do not copy a fresh directory over an existing production working tree.

1. Save your uncommitted changes separately. Create a test worktree from the specified local checkpoint, or restore the same verified 02 shards into a new directory.
2. Check the source patch with `git apply --check SOURCE_DIFF.patch`. If it fails, do not force or blanket-ignore it. Diff the exact paths against the manifest and resolve any divergence intentionally.
3. Apply the source patch. Verify the SHA-256 of every package shard, then apply its listed asset paths only after checking for conflicts. Omitted media for ordinary packs and original custom assets must remain untouched. Asset shards are additive unless listed otherwise.
4. Use Node.js 24 and `npm ci`. `npm run build:winter-master` reproduces the checked-in authored visual vendor JS and declarations. The vendor keeps the exact Master TypeScript settings in its own project; the application retains its original strict settings and the two checks run together.
5. Run `npm run typecheck`, `npm run build`, and `npm run test:run`. To include the PostgreSQL tests, provide the dedicated regression database as documented in the handoff `LINUX_TEST_SETUP.md`. Run the app with synthetic accounts in a fresh loopback Supabase/Auth wherever possible.
6. Keep `FOOTBALLRACE_VISUAL_QA` unset for all normal runs. Setting it to `1` exposes the disconnected practice/gallery page `/winter-master-qa` for local verification. This route cannot award anything on an account. Do not enable this switch on a deployed service.
7. Test a normal football pack with the owner-retained licensed local media, forecasts, collections, both chapters, and each server-owned trial before considering a rollout. No deployment or migration using production credentials is implied by any command above.

### Source boundaries

- `vendor/winter-master/`: upstream World/VFX/Residents artwork and timeline source from the frozen December 12 Master. Changes needed for host compatibility: Next client directive order, local asset URLs in place of Vite's runtime prefix, disabled Workbench-only animation probe. The generated bridge is in `components/winter-master/`.
- `components/winter-eggs/world-projection.ts`: one orthographic projection from the existing pan/zoom transform. The renderer is viewport-sized but retains the DOM map's stacking order. The server still owns positions and the roadmap flags.
- Exact approved map JPG, tiled art, GLBs and externally licensed existing playback are retained; no host file migration replaces them wholesale.
- See `BACKEND_COMPLETION_HANDOFF.md` before exposing new reward/inventory paths. The current pack media intentionally excluded by the owner are not regenerated, removed, or copied from elsewhere.
