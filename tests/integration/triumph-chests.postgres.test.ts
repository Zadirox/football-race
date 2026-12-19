import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import { claimRacerPack } from '@/lib/repo/promotion-rewards';
import { DICE_SIDES } from '@/lib/game/dice';
import {
  completePromotionRacerPackChest,
  ensurePromotionChestAvailable,
  getOwnTriumphChestResult,
  listOwnTriumphChests,
  registerPromotionChestRight,
} from '@/lib/repo/triumph-chests';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('triumph chest promotion path (synthetic racer_pack) is atomic, idempotent and isolated', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);

  const sql = postgres(connection, { max: 6 });
  const season = randomUUID();
  const season2 = randomUUID();
  const p1 = randomUUID();
  const p2 = randomUUID();
  const legacyPlayer = randomUUID();

  async function diceCount(profileId: string, s = season) {
    const rows = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id = ${s} and profile_id = ${profileId}`;
    return rows[0]?.n ?? 0;
  }
  async function diceSum(profileId: string, s = season) {
    const rows = await sql<{ n: number }[]>`select coalesce(sum(sides),0)::int as n from public.dice where season_id = ${s} and profile_id = ${profileId}`;
    return rows[0]?.n ?? 0;
  }
  async function chestRows(profileId: string) {
    return sql<any[]>`select * from public.triumph_chests where profile_id = ${profileId} order by earned_at, id`;
  }
  async function claimRows(profileId: string, s = season) {
    return sql<any[]>`select * from public.season_promotion_claims where season_id = ${s} and profile_id = ${profileId} order by chapter`;
  }

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${p1}), (${p2}), (${legacyPlayer})`;
      await tx`insert into public.profiles (id, nickname) values (${p1}, ${'TC-' + p1.slice(0, 8)}), (${p2}, ${'TC-' + p2.slice(0, 8)}), (${legacyPlayer}, ${'TC-' + legacyPlayer.slice(0, 8)})`;
      await tx`
        insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
        values
          (${season}, ${season}, 'Triumph test season', current_date, current_date, 1, 'large-season-v1', 'active'),
          (${season2}, ${season2}, 'Triumph test season 2', current_date, current_date, 2, 'large-season-v1', 'active')
      `;
      await tx`
        insert into public.season_players (season_id, profile_id, position, is_active)
        values
          (${season}, ${p1}, 81, true),
          (${season}, ${p2}, 81, true),
          (${season}, ${legacyPlayer}, 81, true),
          (${season2}, ${p1}, 81, true)
      `;
      await tx`
        insert into public.season_chapter_entries (season_id, profile_id, chapter)
        values
          (${season}, ${p1}, 2),
          (${season}, ${p2}, 2),
          (${season}, ${legacyPlayer}, 2),
          (${season2}, ${p1}, 2)
      `;
    });

    // Migration sanity: new tables exist and have no rows for these isolated test users.
    const empty = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id in (${p1}, ${p2}, ${legacyPlayer})`;
    assert.equal(empty[0]?.n, 0);

    // Full path (synthetic racer_pack): register right -> available -> complete (real dice change).
    const right = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season, profileId: p1, chapter: 2, makeAvailable: true, requestKey: 'reg-1' }));
    assert.equal(right.status, 'available');
    assert.equal(right.level_final, 1);

    const beforeDice = await diceCount(p1);
    const completed = await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: right.id, profileId: p1, requestKey: 'open-1' }));
    assert.equal(completed.alreadyCompleted, false);
    assert.equal(completed.chest.status, 'completed');
    assert.equal(completed.receipt.family, 'racer_pack');
    assert.equal(await diceCount(p1), beforeDice + 1); // chapter 2 / I gives 1 gold
    assert.equal(await diceSum(p1), DICE_SIDES.gold);

    // Repeat successful completion returns previous result, no extra dice.
    const repeat = await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: right.id, profileId: p1, requestKey: 'open-2' }));
    assert.equal(repeat.alreadyCompleted, true);
    assert.equal(await diceCount(p1), beforeDice + 1);
    assert.equal((await claimRows(p1)).length, 1);

    // Old path cannot grant after completed new promotion.
    const oldAfterNew = await sql.begin((tx) => claimRacerPack(tx, season, p1, 2));
    assert.equal(oldAfterNew.alreadyClaimed, true);
    assert.equal(await diceCount(p1), beforeDice + 1);

    // New reserve/available chest blocks old action.
    const reserved = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season, profileId: p2, chapter: 2, makeAvailable: true, requestKey: 'reg-p2' }));
    await assert.rejects(
      () => sql.begin((tx) => claimRacerPack(tx, season, p2, 2)),
      (e: any) => e?.code === 'CONFLICT',
    );
    assert.equal(await diceCount(p2), 0);
    // Owner can still complete reserved chest.
    const p2Done = await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: reserved.id, profileId: p2 }));
    assert.equal(p2Done.receipt.family, 'racer_pack');
    assert.equal(await diceCount(p2), 1);

    // Old claim + new source: existing old claim means no new right creation.
    await sql.begin((tx) => claimRacerPack(tx, season, legacyPlayer, 2));
    assert.equal(await diceCount(legacyPlayer), 1);
    await assert.rejects(
      () => sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season, profileId: legacyPlayer, chapter: 2, makeAvailable: true })),
      (e: any) => e?.code === 'CONFLICT',
    );
    assert.equal((await chestRows(legacyPlayer)).length, 0);

    // Two identical registration events -> one right.
    const s2a = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season2, profileId: p1, chapter: 2, makeAvailable: false, requestKey: 'same' }));
    const s2b = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season2, profileId: p1, chapter: 2, makeAvailable: false, requestKey: 'same' }));
    assert.equal(s2a.id, s2b.id);
    const p1Season2 = (await chestRows(p1)).filter((r) => r.season_id === season2);
    assert.equal(p1Season2.length, 1);

    // Close/reopen without choice: opening (read) does not mutate status.
    const available2 = await sql.begin((tx) => ensurePromotionChestAvailable(tx, { seasonId: season2, profileId: p1, chapter: 2 }));
    const before = await chestRows(p1);
    const listed = await listOwnTriumphChests(sql, p1);
    assert.ok(listed.find((c) => c.id === available2.id));
    const detail = await getOwnTriumphChestResult(sql, p1, available2.id);
    assert.equal(detail?.chest.status, 'available');
    const after = await chestRows(p1);
    assert.deepEqual(after.map((r) => [r.id, r.status, String(r.updated_at)]), before.map((r) => [r.id, r.status, String(r.updated_at)]));

    // Concurrent completion race: one real effect.
    const raceSeason = randomUUID();
    const racer = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${racer}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${racer}, ${'RC-' + racer.slice(0, 8)})`;
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${raceSeason}, ${raceSeason}, 'Race season', current_date, current_date, 1, 'large-season-v1', 'active')`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${raceSeason}, ${racer}, 81, true)`;
      await tx`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${raceSeason}, ${racer}, 2)`;
    });
    const raceChest = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: raceSeason, profileId: racer, chapter: 2, makeAvailable: true }));
    const results = await Promise.allSettled([
      sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: raceChest.id, profileId: racer, requestKey: 'r1' })),
      sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: raceChest.id, profileId: racer, requestKey: 'r2' })),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    assert.equal(fulfilled.length, 2); // both idempotent success (second returns alreadyCompleted)
    const raceDice = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id = ${raceSeason} and profile_id = ${racer}`;
    assert.equal(raceDice[0]?.n, 1);
    const raceClaims = await sql<{ n: number }[]>`select count(*)::int as n from public.season_promotion_claims where season_id = ${raceSeason} and profile_id = ${racer}`;
    assert.equal(raceClaims[0]?.n, 1);

    // Old path vs new path race (same promotion, new reserved) => at most one grant.
    const race2Season = randomUUID();
    const racer2 = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${racer2}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${racer2}, ${'RR-' + racer2.slice(0, 8)})`;
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${race2Season}, ${race2Season}, 'Race2 season', current_date, current_date, 1, 'large-season-v1', 'active')`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${race2Season}, ${racer2}, 81, true)`;
      await tx`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${race2Season}, ${racer2}, 2)`;
    });
    const reserved2 = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: race2Season, profileId: racer2, chapter: 2, makeAvailable: true }));
    const race2 = await Promise.allSettled([
      sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: reserved2.id, profileId: racer2 })),
      sql.begin((tx) => claimRacerPack(tx, race2Season, racer2, 2)),
    ]);
    const ok2 = race2.filter((r) => r.status === 'fulfilled');
    const bad2 = race2.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert.equal(ok2.length, 1);
    assert.equal(bad2.length, 1);
    const d2 = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id = ${race2Season} and profile_id = ${racer2}`;
    assert.equal(d2[0]?.n, 1);

    // 79/80/81 and 160/position-based entry rule is enforced by authoritative entry existence; no fake 160 grant.
    const noEntryUser = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${noEntryUser}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${noEntryUser}, ${'NE-' + noEntryUser.slice(0, 8)})`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${season}, ${noEntryUser}, 160, true)`;
      // no season_chapter_entries row
    });
    await assert.rejects(
      () => sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season, profileId: noEntryUser, chapter: 2, makeAvailable: true })),
      (e: any) => e?.code === 'NOT_FOUND',
    );

    // Direct write from authenticated role is denied.
    await assert.rejects(async () => {
      await sql.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claim.sub', ${p1}, true)`;
        await tx`insert into public.triumph_chests (profile_id, season_id, source_kind, source_event_id, chapter, level_earned, rules_version, status)
                 values (${p1}, ${season}, 'manual_test', 'x', null, 1, 'v', 'earned')`;
      });
    }, (e: any) => e?.code === '42501');

    // Season deletion keeps chest ownership record (season_id becomes null), no cascade deletion.
    const delSeason = randomUUID();
    const delUser = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${delUser}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${delUser}, ${'DL-' + delUser.slice(0, 8)})`;
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${delSeason}, ${delSeason}, 'Del season', current_date, current_date, 1, 'large-season-v1', 'active')`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${delSeason}, ${delUser}, 81, true)`;
      await tx`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${delSeason}, ${delUser}, 2)`;
    });
    const delChest = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: delSeason, profileId: delUser, chapter: 2, makeAvailable: true }));
    await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: delChest.id, profileId: delUser }));
    await sql`delete from public.seasons where id = ${delSeason}`;
    const kept = await sql<{ season_id: string | null; status: string }[]>`select season_id, status from public.triumph_chests where id = ${delChest.id}`;
    assert.equal(kept[0]?.status, 'completed');
    assert.equal(kept[0]?.season_id, null);

    // Foreign profile cannot open/complete someone else's chest.
    await assert.rejects(
      () => sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: available2.id, profileId: p2 })),
      (e: any) => e?.code === 'FORBIDDEN',
    );
    // Nonexistent chest.
    await assert.rejects(
      () => sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: randomUUID(), profileId: p1 })),
      (e: any) => e?.code === 'NOT_FOUND',
    );

    // Two different legal events in same level => two rights (different source_event_id).
    const p3 = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${p3}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${p3}, ${'T3-' + p3.slice(0, 8)})`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${season}, ${p3}, 81, true)`;
      await tx`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${season}, ${p3}, 2), (${season}, ${p3}, 3)`;
    });
    const evA = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season, profileId: p3, chapter: 2, makeAvailable: true }));
    const evB = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: season, profileId: p3, chapter: 3, makeAvailable: true }));
    assert.notEqual(evA.id, evB.id);
    await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: evA.id, profileId: p3 }));
    await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: evB.id, profileId: p3 }));
    const p3Dice = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id = ${season} and profile_id = ${p3}`;
    // chapter 2 (level 1) gives 1 gold, chapter 3 (level 2) gives 1 gold + 1 silver = 3 total dice
    assert.equal(p3Dice[0]?.n, 3);

    // Rollback: artificial error after dice change leaves no partial effects.
    const rbSeason = randomUUID();
    const rbUser = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${rbUser}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${rbUser}, ${'RB-' + rbUser.slice(0, 8)})`;
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${rbSeason}, ${rbSeason}, 'RB season', current_date, current_date, 1, 'large-season-v1', 'active')`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${rbSeason}, ${rbUser}, 81, true)`;
      await tx`insert into public.season_chapter_entries (season_id, profile_id, chapter) values (${rbSeason}, ${rbUser}, 2)`;
    });
    const rbChest = await sql.begin((tx) => registerPromotionChestRight(tx, { seasonId: rbSeason, profileId: rbUser, chapter: 2, makeAvailable: true }));
    await assert.rejects(() => sql.begin(async (tx) => {
      // Real effect inside tx, then forced failure => whole tx must roll back.
      await tx`insert into public.dice (season_id, profile_id, tier, sides, source) values (${rbSeason}, ${rbUser}, 'gold', 6, 'event')`;
      await tx`update public.triumph_chests set selected_family = 'racer_pack', status = 'pending_choice' where id = ${rbChest.id}`;
      throw new Error('boom');
    }), /boom/);
    const rbDice = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id = ${rbSeason} and profile_id = ${rbUser}`;
    const rbChestRow = await sql<{ status: string }[]>`select status from public.triumph_chests where id = ${rbChest.id}`;
    assert.equal(rbDice[0]?.n, 0);
    assert.equal(rbChestRow[0]?.status, 'available');
    // Successful retry after rollback.
    const retry = await sql.begin((tx) => completePromotionRacerPackChest(tx, { chestId: rbChest.id, profileId: rbUser }));
    assert.equal(retry.alreadyCompleted, false);
    const rbDice2 = await sql<{ n: number }[]>`select count(*)::int as n from public.dice where season_id = ${rbSeason} and profile_id = ${rbUser}`;
    assert.equal(rbDice2[0]?.n, 1);

  } finally {
    try {
      await sql.begin(async (tx) => {
        await tx`delete from public.triumph_chest_transitions where profile_id in (select id from public.profiles where nickname like 'TC-%' or nickname like 'RC-%' or nickname like 'RR-%' or nickname like 'NE-%' or nickname like 'RB-%' or nickname like 'DL-%' or nickname like 'T3-%')`;
        await tx`delete from public.triumph_chests where profile_id in (select id from public.profiles where nickname like 'TC-%' or nickname like 'RC-%' or nickname like 'RR-%' or nickname like 'NE-%' or nickname like 'RB-%' or nickname like 'DL-%' or nickname like 'T3-%')`;
        // cleanup race fixtures
        await tx`delete from public.dice where season_id in (${season}, ${season2})`;
        await tx`delete from public.season_promotion_claims where season_id in (${season}, ${season2})`;
        await tx`delete from public.activity_log where season_id in (${season}, ${season2})`;
        await tx`delete from public.seasons where id in (${season}, ${season2})`;
        await tx`delete from auth.users where id in (${p1}, ${p2}, ${legacyPlayer})`;
      });
      // best-effort cleanup of extra random ids
      await sql`delete from public.triumph_chests where source_event_id = 'chapter:2' and season_id not in (select id from public.seasons)`;
    } catch {
      // ignore cleanup errors
    } finally {
      await sql.end();
    }
  }
});
