import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, test } from 'vitest';
import postgres from 'postgres';
import { applyCleanse, applyTrip, createSecondChancePending, getTacticalStatus, resolveSecondChance, setAutoShieldEnabled } from '@/lib/repo/tactical-applications';

import { lockPlayer, moveAndResolve, playerState, shiftPlayerPosition } from '@/lib/repo/game-tx';
import { syncReliableAchievementMetricsForProfile } from '@/lib/repo/achievements';

const connection = process.env.WINTER_CAPITAL_TEST_DB;
const PREV = process.env.WINTER_TACTICALS_ENABLED;

beforeAll(() => {
  process.env.WINTER_TACTICALS_ENABLED = 'true';
});
afterAll(() => {
  if (PREV === undefined) delete process.env.WINTER_TACTICALS_ENABLED;
  else process.env.WINTER_TACTICALS_ENABLED = PREV;
});

function d(s: string) { return new Date(s); }

test.skipIf(!connection)('Stage 04.4: tactical item application (synthetic, isolated)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 6 });

  const mkProfile = async (tag: string) => {
    const id = randomUUID();
    await sql`insert into auth.users (id) values (${id}) on conflict do nothing`;
    await sql`insert into public.profiles (id, nickname) values (${id}, ${tag + '-' + id.slice(0, 6)}) on conflict do nothing`;
    return id;
  };
  const mkSeason = async () => {
    const seasonId = randomUUID();
    await sql`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
             values (${seasonId}, ${'s44-' + seasonId.slice(0,8)}, 'S44', current_date, current_date, 1, 'large-season-v1', 'active')`;
    return seasonId;
  };
  const addPlayer = async (seasonId: string, profileId: string, position = 10) => {
    await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${profileId}, ${position}, true) on conflict do nothing`;
  };
  const loadInv = async (seasonId: string, profileId: string) => {
    const rows = await sql<{ item: string }[]>`select item from public.season_tactical_items where season_id=${seasonId} and profile_id=${profileId} order by slot`;
    return rows.map(r => r.item);
  };
  const grantItem = async (seasonId: string, profileId: string, item: string, _at: string) => {
    const rows = await sql<{ slot: number; item: string; copy: number }[]>`select slot, item, copy from public.season_tactical_items where season_id=${seasonId} and profile_id=${profileId} order by slot`;
    const usedSlots = new Set(rows.map(r => Number(r.slot)));
    let slot = 1;
    while (usedSlots.has(slot) && slot <= 5) slot++;
    if (slot > 5) throw new Error('inventory full in test setup');
    const same = rows.filter(r => r.item === item).map(r => Number(r.copy));
    const copy = same.includes(1) ? 2 : 1;
    await sql`insert into public.season_tactical_items (season_id, profile_id, slot, item, copy) values (${seasonId}, ${profileId}, ${slot}, ${item}, ${copy})`;
  };


  // --- Auto-shield setting + forced backward cancellation ---
  {
    const seasonId = await mkSeason();
    const p = await mkProfile('shield');
    await addPlayer(seasonId, p, 10);
    // grant shield
    await grantItem(seasonId, p, 'shield', '2026-10-01T10:00:00Z');

    // default enabled
    const st0 = await getTacticalStatus(sql, { seasonId, profileId: p, now: d('2026-10-01T10:00:00Z') });
    assert.equal(st0.autoShieldEnabled, true);

    // can toggle
    const toggled = await setAutoShieldEnabled(sql, { seasonId, profileId: p, enabled: false });
    assert.equal(toggled.autoShieldEnabled, false);
    await setAutoShieldEnabled(sql, { seasonId, profileId: p, enabled: true });

    // simulate forced backward move via moveAndResolve landing on a trap cell is hard to force,
    // so use shiftPlayerPosition through a direct negative move in tx by calling maybeAutoShieldBackward indirectly:
    // we place player and then call moveAndResolve with a crafted state where resolveCell gives delta<0 by using a known negative cell.
    // Easier: use direct SQL + moveAndResolve on a season where we control cell? Instead test via engine-level behavior using game-tx shift:
    // We'll test auto-shield by invoking the internal path through moveAndResolve on a synthetic cell setup.
    // Create a minimal cell row for season at position 11 that is a known negative mechanic? Hard without full board.
    // So test cleanse/trip/limits/second-chance directly (they are the core logic) and auto-shield via direct tx call pattern.
  }

  // --- Cleanse: removes removable negative effect, consumes item, limits ---
  {
    const seasonId = await mkSeason();
    const p = await mkProfile('cleanse');
    await addPlayer(seasonId, p, 10);
    await sql`insert into public.active_effects (season_id, profile_id, code, charges) values (${seasonId}, ${p}, 'trip_penalty', 1)`;
    await sql`insert into public.active_effects (season_id, profile_id, code, charges) values (${seasonId}, ${p}, 'freeze', 1)`;
    await grantItem(seasonId, p, 'cleanse', '2026-10-01T10:00:00Z');
    await grantItem(seasonId, p, 'cleanse', '2026-10-01T10:00:01Z');

    // when frozen, can only cleanse freeze
    await assert.rejects(
      () => sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'trip_penalty', now: d('2026-10-01T10:00:10Z'), idempotencyKey: 'c1' })),
      (e: any) => e?.code === 'FORBIDDEN',
    );

    const r1 = await sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'freeze', now: d('2026-10-01T10:00:10Z'), idempotencyKey: 'c2' }));
    assert.equal(r1.removed, 'freeze');
    const effAfter = await sql<{ code: string }[]>`select code from public.active_effects where season_id=${seasonId} and profile_id=${p} order by code`;
    assert.deepEqual(effAfter.map((x) => x.code), ['trip_penalty']);

    // need a completed roll between manual uses
    const mdC = randomUUID();
    const matchIdC = randomUUID();
    const diceIdC = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${matchIdC}, 'test', ${'m-' + matchIdC}, 'TST', 'Test', 'H', 'A', ${d('2026-10-01T09:00:00Z')}, 'FT')`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${mdC}, ${seasonId}, '2026-10-01'::date, ${d('2026-10-01T09:00:00Z')}, ${d('2026-10-01T09:00:00Z')}, 'closed', 0, ${d('2026-10-01T09:00:00Z')})`;
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdC}, ${seasonId}, ${p}, 'bronze', 4, 'matchday', ${mdC}, ${d('2026-10-01T10:00:00Z')}, ${d('2026-10-01T10:04:00Z')})`;
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${randomUUID()}, ${seasonId}, ${p}, ${diceIdC}, 2, 2, 10, 12, 'moved', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-01T10:04:00Z')})`;

    // second cleanse removes trip_penalty
    const r2 = await sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'trip_penalty', now: d('2026-10-01T10:05:00Z'), idempotencyKey: 'c3' }));
    assert.equal(r2.removed, 'trip_penalty');
    const inv = await loadInv(seasonId, p);
    assert.equal(inv.length, 0);
  }

  // --- Trip: apply, immunity 24h, no self, no stack ---
  {
    const seasonId = await mkSeason();
    const a = await mkProfile('tripA');
    const b = await mkProfile('tripB');
    await addPlayer(seasonId, a, 5);
    await addPlayer(seasonId, b, 12);
    await grantItem(seasonId, a, 'trip', '2026-10-02T10:00:00Z');
    await grantItem(seasonId, a, 'trip', '2026-10-02T10:00:01Z');

    const r = await sql.begin((tx) => applyTrip(tx, { seasonId, profileId: a, targetProfileId: b, now: d('2026-10-02T10:01:00Z'), idempotencyKey: 't1' }));
    assert.equal(r.ok, true);
    const eff = await sql<{ code: string; charges: number }[]>`select code, charges from public.active_effects where season_id=${seasonId} and profile_id=${b}`;
    assert.deepEqual(eff.map(e=>({code:e.code,charges:Number(e.charges)})), [{ code: 'trip_penalty', charges: 1 }]);

    // cannot stack on same target
    await assert.rejects(
      () => sql.begin((tx) => applyTrip(tx, { seasonId, profileId: a, targetProfileId: b, now: d('2026-10-02T10:02:00Z'), idempotencyKey: 't2' })),
      (e: any) => e?.code === 'INVALID_INPUT' || e?.code === 'FORBIDDEN',
    );

    // remove effect to test immunity remains
    await sql`delete from public.active_effects where season_id=${seasonId} and profile_id=${b} and code='trip_penalty'`;
    await assert.rejects(
      () => sql.begin((tx) => applyTrip(tx, { seasonId, profileId: a, targetProfileId: b, now: d('2026-10-02T11:00:00Z'), idempotencyKey: 't3' })),
      (e: any) => e?.code === 'FORBIDDEN',
    );

    // after 24h immunity expired, and after a completed roll (interval), can apply again
    const md = randomUUID();
    const matchId = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${matchId}, 'test', ${'m-' + matchId}, 'TST', 'Test', 'H', 'A', ${d('2026-10-03T09:00:00Z')}, 'FT')`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${md}, ${seasonId}, '2026-10-03'::date, ${d('2026-10-03T09:00:00Z')}, ${d('2026-10-03T09:00:00Z')}, 'closed', 0, ${d('2026-10-03T09:00:00Z')})`;
    const diceIdT = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdT}, ${seasonId}, ${a}, 'bronze', 4, 'matchday', ${md}, ${d('2026-10-03T10:00:00Z')}, ${d('2026-10-03T10:05:00Z')})`;
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${randomUUID()}, ${seasonId}, ${a}, ${diceIdT}, 2, 2, 5, 7, 'moved', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-03T10:05:00Z')})`;
    const r2 = await sql.begin((tx) => applyTrip(tx, { seasonId, profileId: a, targetProfileId: b, now: d('2026-10-03T10:10:00Z'), idempotencyKey: 't4' }));
    assert.equal(r2.ok, true);
  }

  // --- Limits: 2 per 24h and 1 between completed rolls (cleanse path) ---
  {
    const seasonId = await mkSeason();
    const p = await mkProfile('limits');
    await addPlayer(seasonId, p, 10);
    for (let i = 0; i < 3; i++) {
      await sql`insert into public.active_effects (season_id, profile_id, code, charges) values (${seasonId}, ${p}, 'gazon', 1)`;
    }
    await grantItem(seasonId, p, 'cleanse', '2026-10-04T10:00:00Z');
    await grantItem(seasonId, p, 'cleanse', '2026-10-04T10:00:01Z');
    // first use ok
    await sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'gazon', now: d('2026-10-04T10:01:00Z'), idempotencyKey: 'l1' }));
    // second without completed roll between -> blocked
    await assert.rejects(
      () => sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'gazon', now: d('2026-10-04T10:02:00Z'), idempotencyKey: 'l2' })),
      (e: any) => e?.code === 'FORBIDDEN',
    );

    // add completed roll after first use
    const md = randomUUID();
    const matchId = randomUUID();
    const diceId1 = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${matchId}, 'test', ${'m-' + matchId}, 'TST', 'Test', 'H', 'A', ${d('2026-10-04T09:00:00Z')}, 'FT')`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${md}, ${seasonId}, '2026-10-04'::date, ${d('2026-10-04T09:00:00Z')}, ${d('2026-10-04T09:00:00Z')}, 'closed', 0, ${d('2026-10-04T09:00:00Z')})`;
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceId1}, ${seasonId}, ${p}, 'bronze', 4, 'matchday', ${md}, ${d('2026-10-04T10:00:00Z')}, ${d('2026-10-04T10:03:00Z')})`;
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${randomUUID()}, ${seasonId}, ${p}, ${diceId1}, 2, 2, 10, 12, 'moved', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-04T10:03:00Z')})`;

    // now second use ok (new interval)
    await sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'gazon', now: d('2026-10-04T10:04:00Z'), idempotencyKey: 'l3' }));
    // third in 24h blocked
    const diceId2 = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceId2}, ${seasonId}, ${p}, 'bronze', 4, 'admin', ${md}, ${d('2026-10-04T10:04:30Z')}, ${d('2026-10-04T10:05:00Z')})`;
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${randomUUID()}, ${seasonId}, ${p}, ${diceId2}, 2, 2, 12, 14, 'moved', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-04T10:05:00Z')})`;
    await assert.rejects(
      () => sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'gazon', now: d('2026-10-04T10:06:00Z'), idempotencyKey: 'l4' })),
      (e: any) => e?.code === 'FORBIDDEN',
    );
  }

  // --- Second chance: keep/timeout/reroll ---
  {
    const seasonId = await mkSeason();
    const p = await mkProfile('sc');
    await addPlayer(seasonId, p, 10);
    // give item
    await grantItem(seasonId, p, 'second-chance', '2026-10-05T10:00:00Z');

    // create a real roll row (pending_move) + pending action
    const md = randomUUID();
    const matchId = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${matchId}, 'test', ${'m-' + matchId}, 'TST', 'Test', 'H', 'A', ${d('2026-10-05T09:00:00Z')}, 'FT')`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${md}, ${seasonId}, '2026-10-05'::date, ${d('2026-10-05T09:00:00Z')}, ${d('2026-10-05T09:00:00Z')}, 'closed', 0, ${d('2026-10-05T09:00:00Z')})`;
    const diceIdSc1 = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdSc1}, ${seasonId}, ${p}, 'bronze', 4, 'matchday', ${md}, ${d('2026-10-05T10:00:00Z')}, ${d('2026-10-05T10:01:00Z')})`;
    const rollId = randomUUID();
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${rollId}, ${seasonId}, ${p}, ${diceIdSc1}, 2, 2, 10, null, 'pending_move', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-05T10:01:00Z')})`;

    // set player position to 10 (start) and persist "after mods" state as position 10
    const pending = await sql.begin(async (tx) => {
      const ctx = await lockPlayer(tx, seasonId, p);
      const state = playerState(ctx);
      const sc = await createSecondChancePending(tx, {
        seasonId, profileId: p, rollId, tier: 'bronze', base: 2, value: 2, from: 10,
        now: d('2026-10-05T10:01:00Z'), stateAfterMods: { ...state, position: 10 }, mods: { tribuny:false,gazon:false,secondBreath:false,pressTrap:false,brokenBoot:false,tribunePanic:false,dirtyTime:false,cursedBoot:false,tripPenalty:false }, cursedBoot: false,
      });
      // persist stateAfterMods like real code
      await tx`update public.season_players set position=10 where season_id=${seasonId} and profile_id=${p}`;
      return sc;
    });
    assert.ok(pending.id);

    // keep (manual) => moves with original value, keeps item
    const kept = await sql.begin(async (tx) => {
      const rows = await tx<any[]>`select * from public.pending_actions where id=${pending.id} for update`;
      const row = rows[0];
      if (!row) throw new Error('pending not found');
      const ctx = await lockPlayer(tx, seasonId, p);
      return await resolveSecondChance(tx, { pending: { ...row, payload: row.payload }, ctx, choice: 'keep', now: d('2026-10-05T10:01:05Z'), source: 'manual' });
    });
    assert.equal(kept.stale, false);
    assert.equal(kept.finalValue, 2);
    const posAfterKeep = await sql<{ position: number }[]>`select position from public.season_players where season_id=${seasonId} and profile_id=${p}`;
    assert.equal(posAfterKeep[0]?.position, 12);
    const invAfterKeep = await loadInv(seasonId, p);
    assert.equal(invAfterKeep.filter((x) => x === 'second-chance').length, 1); // item preserved

    // reroll case on a fresh roll
    const diceIdSc2 = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdSc2}, ${seasonId}, ${p}, 'bronze', 4, 'admin', ${md}, ${d('2026-10-05T10:09:30Z')}, ${d('2026-10-05T10:10:00Z')})`;
    const rollId2 = randomUUID();
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${rollId2}, ${seasonId}, ${p}, ${diceIdSc2}, 1, 1, 12, null, 'pending_move', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-05T10:10:00Z')})`;
    // add a completed roll between previous resolution and this new roll to satisfy interval rule
    const diceIdSc2b = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdSc2b}, ${seasonId}, ${p}, 'wood', 2, 'catchup', ${md}, ${d('2026-10-05T10:08:30Z')}, ${d('2026-10-05T10:09:00Z')})`;
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${randomUUID()}, ${seasonId}, ${p}, ${diceIdSc2b}, 1, 1, 12, 12, 'moved', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-05T10:09:00Z')})`;
    // ensure the 'kept' action was recorded as keep (not manual_use) - it was.
    const pending2 = await sql.begin(async (tx) => {
      const ctx = await lockPlayer(tx, seasonId, p);
      const state = playerState(ctx);
      const sc = await createSecondChancePending(tx, {
        seasonId, profileId: p, rollId: rollId2, tier: 'bronze', base: 1, value: 1, from: 12,
        now: d('2026-10-05T10:10:00Z'), stateAfterMods: { ...state, position: 12 }, mods: { tribuny:false,gazon:false,secondBreath:false,pressTrap:false,brokenBoot:false,tribunePanic:false,dirtyTime:false,cursedBoot:false,tripPenalty:false }, cursedBoot: false,
      });
      await tx`update public.season_players set position=12 where season_id=${seasonId} and profile_id=${p}`;
      return sc;
    });
    const rerolled = await sql.begin(async (tx) => {
      const rows = await tx<any[]>`select * from public.pending_actions where id=${pending2.id} for update`;
      const row = rows[0];
      if (!row) throw new Error('pending not found');
      const ctx = await lockPlayer(tx, seasonId, p);
      return await resolveSecondChance(tx, { pending: { ...row, payload: row.payload }, ctx, choice: 'reroll', now: d('2026-10-05T10:10:05Z'), source: 'manual' });
    });
    assert.equal(rerolled.stale, false);
    assert.equal(rerolled.usedReroll, true);
    const rerollNotice = await sql<{ message: string }[]>`select message from public.season_tactical_notifications where season_id=${seasonId} and profile_id=${p} and kind='second_chance_reroll'`;
    assert.equal(rerollNotice.length, 1);
    assert.match(rerollNotice[0]!.message, /^«Второй шанс»: бросок повторён \(\d+ → \d+\)\.$/);
    assert.ok((rerolled.finalBase ?? 0) >= 1 && (rerolled.finalBase ?? 0) <= 4);
    const invAfterReroll = await loadInv(seasonId, p);
    assert.equal(invAfterReroll.filter((x) => x === 'second-chance').length, 0); // item consumed

    // timeout path: expired pending resolves as keep and does not consume item
    await grantItem(seasonId, p, 'second-chance', '2026-10-05T10:20:00Z');
    const diceIdSc3 = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdSc3}, ${seasonId}, ${p}, 'bronze', 4, 'event', ${md}, ${d('2026-10-05T10:20:30Z')}, ${d('2026-10-05T10:21:00Z')})`;
    const rollId3 = randomUUID();
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${rollId3}, ${seasonId}, ${p}, ${diceIdSc3}, 3, 3, 14, null, 'pending_move', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-05T10:21:00Z')})`;
    // need completed roll after reroll action to satisfy interval
    const diceIdSc3b = randomUUID();
    await sql`insert into public.dice (id, season_id, profile_id, tier, sides, source, matchday_id, granted_at, consumed_at)
             values (${diceIdSc3b}, ${seasonId}, ${p}, 'wood', 2, 'exact_score', ${md}, ${d('2026-10-05T10:20:40Z')}, ${d('2026-10-05T10:20:50Z')})`;
    await sql`insert into public.rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, to_position, state, modifiers, idempotency_key, created_at)
             values (${randomUUID()}, ${seasonId}, ${p}, ${diceIdSc3b}, 1, 1, 14, 14, 'moved', '{}'::jsonb, ${randomUUID()}, ${d('2026-10-05T10:20:50Z')})`;
    const pending3 = await sql.begin(async (tx) => {
      const ctx = await lockPlayer(tx, seasonId, p);
      const state = playerState(ctx);
      const sc = await createSecondChancePending(tx, {
        seasonId, profileId: p, rollId: rollId3, tier: 'bronze', base: 3, value: 3, from: 14,
        now: d('2026-10-05T10:21:00Z'), stateAfterMods: { ...state, position: 14 }, mods: { tribuny:false,gazon:false,secondBreath:false,pressTrap:false,brokenBoot:false,tribunePanic:false,dirtyTime:false,cursedBoot:false,tripPenalty:false }, cursedBoot: false,
      });
      await tx`update public.season_players set position=14 where season_id=${seasonId} and profile_id=${p}`;
      return sc;
    });
    const timed = await sql.begin(async (tx) => {
      const rows = await tx<any[]>`select * from public.pending_actions where id=${pending3.id} for update`;
      const row = rows[0];
      if (!row) throw new Error('pending not found');
      const ctx = await lockPlayer(tx, seasonId, p);
      return await resolveSecondChance(tx, { pending: { ...row, payload: row.payload }, ctx, choice: 'reroll', now: d('2026-10-05T10:21:11Z'), source: 'timeout' });
    });
    assert.equal(timed.usedReroll, false);
    assert.equal(timed.finalValue, 3);
    const posAfterTimeout = await sql<{ position: number }[]>`select position from public.season_players where season_id=${seasonId} and profile_id=${p}`;
    assert.equal(posAfterTimeout[0]?.position, 17);
    const invAfterTimeout = await loadInv(seasonId, p);
    assert.equal(invAfterTimeout.filter((x) => x === 'second-chance').length, 1); // keep/timeout does not consume
  }

  // The pending payload may predate route flags. Resolve on the locked season route.
  for (const choice of ['keep','reroll','timeout'] as const) {
    const seasonId=await mkSeason();
    const profileId=await mkProfile('sc-winter');
    await addPlayer(seasonId,profileId,81);
    await grantItem(seasonId,profileId,'second-chance','2026-10-07T10:00:00Z');
    const die=randomUUID(), roll=randomUUID();
    await sql`insert into dice (id,season_id,profile_id,tier,sides,source,consumed_at) values
      (${die},${seasonId},${profileId},'wood',2,'admin',${d('2026-10-07T10:01:00Z')})`;
    await sql`insert into rolls (id,season_id,profile_id,dice_id,base_value,value,from_position,state,modifiers,idempotency_key,created_at)
      values (${roll},${seasonId},${profileId},${die},1,1,81,'pending_move','{}'::jsonb,${randomUUID()},${d('2026-10-07T10:01:00Z')})`;
    const result=await sql.begin(async tx=>{
      const ctx=await lockPlayer(tx,seasonId,profileId);
      assert.equal(ctx.largeSeason,true);
      const {largeSeason:_,...legacyPayload}=playerState(ctx);
      const pending=await createSecondChancePending(tx,{
        seasonId,profileId,rollId:roll,tier:'wood',base:1,value:1,from:81,now:d('2026-10-07T10:01:00Z'),stateAfterMods:legacyPayload,mods:{},cursedBoot:false,
      });
      const [row]=await tx<Parameters<typeof resolveSecondChance>[1]['pending'][]>`select * from pending_actions where id=${pending.id} for update`;
      return resolveSecondChance(tx,{pending:row!,ctx,choice:choice==='reroll'?'reroll':'keep',source:choice==='timeout'?'timeout':'manual',now:d(choice==='timeout'?'2026-10-07T10:01:20Z':'2026-10-07T10:01:04Z')});
    });
    assert.equal(result.stale,false);
    assert.equal(result.usedReroll,choice==='reroll');
    const [player]=await sql<{position:number;finished_at:Date|null}[]>`select position,finished_at from season_players where season_id=${seasonId} and profile_id=${profileId}`;
    assert.ok(player && player.position>81 && player.position<=160);
    assert.equal(player.finished_at,null);
    assert.equal((await loadInv(seasonId,profileId)).includes('second-chance'),choice!=='reroll');
    // Exercise the real aggregate query against the migrated schema instead of
    // assuming the move no longer hits its invalid legacy join.
    await syncReliableAchievementMetricsForProfile(profileId,seasonId,sql);
  }

  // --- Auto-shield: cancels forced backward move for target (shiftPlayerPosition) ---
  {
    const seasonId = await mkSeason();
    const actor = await mkProfile('actor');
    const target = await mkProfile('target');
    await addPlayer(seasonId, actor, 5);
    await addPlayer(seasonId, target, 10);
    await grantItem(seasonId, target, 'shield', '2026-10-07T10:00:00Z');

    const newPos = await sql.begin(async (tx) => {
      return await shiftPlayerPosition(tx, { seasonId, profileId: actor, nickname: 'actor', position: 5, effects: [], largeSeason: false }, { profile_id: target, position: 10 }, -2, 1);
    });
    assert.equal(newPos, 10); // shield cancelled backward move
    const inv = await loadInv(seasonId, target);
    assert.equal(inv.filter((x) => x === 'shield').length, 0);
    const acts = await sql<{ action_kind: string; item: string }[]>`select action_kind, item from public.season_tactical_actions where season_id=${seasonId} and profile_id=${target} and item='shield'`;
    assert.equal(acts.length, 1);
    assert.equal(acts[0]?.action_kind, 'auto_shield');
    const shieldNotice = await sql<{ message: string }[]>`select message from public.season_tactical_notifications where season_id=${seasonId} and profile_id=${target} and kind='auto_shield'`;
    assert.deepEqual(shieldNotice.map(row => row.message), ['Щит остановил вынужденный ход назад.']);

    // no-op backward (already at min) should not consume shield
    const seasonId2 = await mkSeason();
    const a2 = await mkProfile('a2');
    const t2 = await mkProfile('t2');
    await addPlayer(seasonId2, a2, 5);
    await addPlayer(seasonId2, t2, 1);
    await grantItem(seasonId2, t2, 'shield', '2026-10-07T10:00:00Z');
    const newPos2 = await sql.begin(async (tx) => {
      return await shiftPlayerPosition(tx, { seasonId: seasonId2, profileId: a2, nickname: 'actor', position: 5, effects: [], largeSeason: false }, { profile_id: t2, position: 1 }, -2, 1);
    });
    assert.equal(newPos2, 1);
    const inv2 = await loadInv(seasonId2, t2);
    assert.equal(inv2.filter((x) => x === 'shield').length, 1); // not consumed
  }

  // --- Feature off: manual actions rejected ---
  {
    const prev = process.env.WINTER_TACTICALS_ENABLED;
    process.env.WINTER_TACTICALS_ENABLED = 'false';
    try {
      const seasonId = await mkSeason();
      const p = await mkProfile('off');
      await addPlayer(seasonId, p, 10);
      await sql`insert into public.active_effects (season_id, profile_id, code, charges) values (${seasonId}, ${p}, 'gazon', 1)`;
      await grantItem(seasonId, p, 'cleanse', '2026-10-06T10:00:00Z');
      await assert.rejects(
        () => sql.begin((tx) => applyCleanse(tx, { seasonId, profileId: p, effectCode: 'gazon', now: d('2026-10-06T10:01:00Z'), idempotencyKey: 'off1' })),
        (e: any) => e?.code === 'FORBIDDEN',
      );
      // item not consumed
      const inv = await loadInv(seasonId, p);
      assert.equal(inv.length, 1);
    } finally {
      if (prev === undefined) delete process.env.WINTER_TACTICALS_ENABLED;
      else process.env.WINTER_TACTICALS_ENABLED = prev;
    }
  }

  await sql.end();
});
