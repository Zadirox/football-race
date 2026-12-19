import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import { advanceEarnedTriumphQueueForProfile } from '@/lib/repo/triumph-chests';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('triumph chest queue: transactional advancement, 7/30/38, upgrade once, no double worker grant', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 6 });
  const profileId = randomUUID();
  const seasonId = randomUUID();
  const base = new Date('2026-01-01T00:00:00.000Z');
  const day = (n: number) => new Date(base.getTime() + n * 24 * 60 * 60 * 1000);

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${profileId}, ${'Q-' + profileId.slice(0, 8)})`;
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${seasonId}, ${seasonId}, 'Q season', current_date, current_date, 1, 'large-season-v1', 'active')`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${profileId}, 10, true)`;
    });

    // 5 earned rights every 7 days in different directions to isolate global window rule.
    // Global: min 7d gap, max 4 per 30d window, (now-30d,now].
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const id = randomUUID();
      ids.push(id);
      await sql`
        insert into public.triumph_chests (
          id, profile_id, season_id, source_kind, source_event_id, direction, chapter,
          level_earned, level_final, rules_version, status, earned_at, available_at, updated_at
        ) values (
          ${id}, ${profileId}, ${seasonId}, 'achievement_threshold', ${'ev-' + i}, ${'dir-' + i}, null,
          1, null, 'triumph-chests-v1', 'earned', ${day(i * 7).toISOString()}, null, ${day(i * 7).toISOString()}
        )
      `;
    }

    // At day 28, only 4 should be available (4 per 30 days window). 5th must wait.
    const r1 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId, now: day(28), random: () => 0 })); // roll 0 => stays level 1
    assert.equal(r1.madeAvailable.length, 4);

    const rowsAfter28 = await sql<{ id: string; status: string; level_final: number | null; available_at: Date | null }[]>`
      select id, status, level_final, available_at from public.triumph_chests where profile_id = ${profileId} order by earned_at asc
    `;
    assert.deepEqual(rowsAfter28.map(r => r.status), ['available','available','available','available','earned']);
    // upgrade fixed once at available (roll 0 with level 1 weights keeps I)
    for (const r of rowsAfter28.slice(0,4)) assert.equal(r.level_final, 1);

    // At day 30 (boundary semantics: (now-30d, now]) the day-0 item is outside window => 5th can become available.
    const r2 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId, now: day(30), random: () => 0 }));
    assert.equal(r2.madeAvailable.length, 1);
    const fifthId = ids[4];
    assert.ok(fifthId);
    const fifth = await sql<{ status: string }[]>`select status from public.triumph_chests where id=${fifthId}`;
    assert.equal(fifth[0]?.status, 'available');

    // Idempotent rerun: no duplicates.
    const r3 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId, now: day(31), random: () => 0 }));
    assert.equal(r3.madeAvailable.length, 0);

    // Direction cooldown 38 days: same direction cannot become available before +38d even if global window allows.
    const p2 = randomUUID();
    const s2 = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${p2}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${p2}, ${'Q2-' + p2.slice(0,8)})`;
      await tx`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
               values (${s2}, ${s2}, 'Q2', current_date, current_date, 1, 'large-season-v1', 'active')`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${s2}, ${p2}, 10, true)`;
    });
    for (let i=0;i<2;i++) {
      await sql`insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, direction, level_earned, rules_version, status, earned_at, updated_at)
        values (${randomUUID()}, ${p2}, ${s2}, 'achievement_threshold', ${'same-'+i}, 'same-dir', 1, 'triumph-chests-v1', 'earned', ${day(i).toISOString()}, ${day(i).toISOString()})`;
    }
    const same1 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p2, now: day(1), random: () => 0 }));
    assert.equal(same1.madeAvailable.length, 1);
    const same2 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p2, now: day(20), random: () => 0 }));
    assert.equal(same2.madeAvailable.length, 0); // 38d cooldown
    const same3 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p2, now: day(39), random: () => 0 }));
    assert.equal(same3.madeAvailable.length, 1);

    // Two workers race: only one makes it available.
    const p3 = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${p3}) on conflict do nothing`;
      await tx`insert into public.profiles (id, nickname) values (${p3}, ${'Q3-' + p3.slice(0,8)})`;
      await tx`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${p3}, 11, true)`;
    });
    const chestId = randomUUID();
    await sql`insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, direction, level_earned, rules_version, status, earned_at, updated_at)
      values (${chestId}, ${p3}, ${seasonId}, 'achievement_threshold', 'race', 'race-dir', 1, 'triumph-chests-v1', 'earned', ${day(0).toISOString()}, ${day(0).toISOString()})`;
    const race = await Promise.all([
      sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p3, now: day(1), random: () => 0 })),
      sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p3, now: day(1), random: () => 0 })),
    ]);
    const totalMade = race.reduce((n, r) => n + r.madeAvailable.length, 0);
    assert.equal(totalMade, 1);
    const row = await sql<{ status: string }[]>`select status from public.triumph_chests where id=${chestId}`;
    assert.equal(row[0]?.status, 'available');

  } finally {
    await sql`delete from public.triumph_chest_transitions where profile_id in (select id from public.profiles where nickname like 'Q-%' or nickname like 'Q2-%' or nickname like 'Q3-%')`;
    await sql`delete from public.triumph_chests where profile_id in (select id from public.profiles where nickname like 'Q-%' or nickname like 'Q2-%' or nickname like 'Q3-%')`;
    await sql.end();
  }
});
