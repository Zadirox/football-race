import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import { discoverWinterTrial, loadTrialDiscoveries } from '@/lib/repo/trials/discovery';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('Map discovery is unique, idempotent and available to active season players regardless of chapter (no route/position bypass)', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 4 });
  const chapter2 = randomUUID();
  const chapter1 = randomUUID();
  const spectator = randomUUID();
  const season = randomUUID();

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${chapter2}), (${chapter1}), (${spectator})`;
      await tx`
        insert into profiles (id, nickname, role) values
          (${chapter2}, ${'DR-' + chapter2.slice(0, 8)}, 'player'),
          (${chapter1}, ${'DR-' + chapter1.slice(0, 8)}, 'player'),
          (${spectator}, ${'DR-' + spectator.slice(0, 8)}, 'spectator')
      `;
      await tx`
        insert into seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version)
        values (${season}, ${'discovery-' + season.slice(0, 8)}, 'Discovery test', 'active', current_date, current_date + 30, 7, 'large-season-v1')
      `;
      await tx`
        insert into season_players (season_id, profile_id, position) values
          (${season}, ${chapter2}, 81),
          (${season}, ${chapter1}, 10),
          (${season}, ${spectator}, 120)
      `;
    });

    // Chapter 1 player (excursion mode): discovery is allowed, but real position must not change.
    const before = await sql<{ position: number }[]>`
      select position from season_players where season_id = ${season} and profile_id = ${chapter1}
    `;
    assert.equal(before[0]?.position, 10);
    const ch1First = await sql.begin((tx) => discoverWinterTrial(tx, chapter1, 'grinch'));
    const ch1Second = await sql.begin((tx) => discoverWinterTrial(tx, chapter1, 'grinch'));
    assert.equal(ch1First.trial_id, 'grinch');
    assert.equal(ch1First.discovered_at.getTime(), ch1Second.discovered_at.getTime());
    const after = await sql<{ position: number }[]>`
      select position from season_players where season_id = ${season} and profile_id = ${chapter1}
    `;
    assert.equal(after[0]?.position, 10, 'discovery must not move player position');

    // Spectator is still forbidden.
    await assert.rejects(sql.begin((tx) => discoverWinterTrial(tx, spectator, 'grinch')), { code: 'FORBIDDEN' });

    // Inactive player is still forbidden (not an active season participant).
    await sql`update season_players set is_active = false where season_id = ${season} and profile_id = ${chapter1}`;
    await assert.rejects(sql.begin((tx) => discoverWinterTrial(tx, chapter1, 'snowman')), { code: 'FORBIDDEN' });
    await sql`update season_players set is_active = true where season_id = ${season} and profile_id = ${chapter1}`;

    // Chapter 2 player: discovery works and is idempotent.
    const first = await sql.begin((tx) => discoverWinterTrial(tx, chapter2, 'grinch'));
    const second = await sql.begin((tx) => discoverWinterTrial(tx, chapter2, 'grinch'));
    assert.equal(first.trial_id, 'grinch');
    assert.equal(first.discovered_at.getTime(), second.discovered_at.getTime());
    const rows = await sql`
      select trial_id from winter_trial_discoveries where profile_id = ${chapter2} order by trial_id
    `;
    assert.deepEqual(rows.map((row) => row.trial_id), ['grinch']);
    assert.deepEqual(await loadTrialDiscoveries(sql, chapter2), ['grinch']);

    // Both players can discover all 8; no duplicates.
    const all = ['grinch', 'snowman', 'gift', 'fan', 'passenger', 'magic', 'chimneySanta', 'manholeUltra'] as const;
    for (const id of all) {
      const a = await sql.begin((tx) => discoverWinterTrial(tx, chapter2, id));
      const b = await sql.begin((tx) => discoverWinterTrial(tx, chapter2, id));
      assert.equal(a.trial_id, id);
      assert.equal(a.discovered_at.getTime(), b.discovered_at.getTime());

      const c = await sql.begin((tx) => discoverWinterTrial(tx, chapter1, id));
      const d = await sql.begin((tx) => discoverWinterTrial(tx, chapter1, id));
      assert.equal(c.trial_id, id);
      assert.equal(c.discovered_at.getTime(), d.discovered_at.getTime());
    }
    assert.deepEqual((await loadTrialDiscoveries(sql, chapter2)).sort(), [...all].sort());
    assert.deepEqual((await loadTrialDiscoveries(sql, chapter1)).sort(), [...all].sort());

  } finally {
    try {
      await sql`delete from auth.users where id in (${chapter2}, ${chapter1}, ${spectator})`;
    } finally {
      await sql`delete from seasons where id = ${season}`;
      await sql.end();
    }
  }
});
