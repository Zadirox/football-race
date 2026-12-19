import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import { discoverWinterTrial, loadTrialDiscoveries } from '@/lib/repo/trials/discovery';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('Map discovery is unique, idempotent and gated on winter-chapter progress', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 4 });
  const player = randomUUID();
  const late = randomUUID();
  const spectator = randomUUID();
  const season = randomUUID();

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${player}), (${late}), (${spectator})`;
      await tx`
        insert into profiles (id, nickname, role) values
          (${player}, ${'DR-' + player.slice(0, 8)}, 'player'),
          (${late}, ${'DR-' + late.slice(0, 8)}, 'player'),
          (${spectator}, ${'DR-' + spectator.slice(0, 8)}, 'spectator')
      `;
      await tx`
        insert into seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version)
        values (${season}, ${'discovery-' + season.slice(0, 8)}, 'Discovery test', 'active', current_date, current_date + 30, 7, 'large-season-v1')
      `;
      await tx`
        insert into season_players (season_id, profile_id, position) values
          (${season}, ${player}, 81),
          (${season}, ${late}, 80),
          (${season}, ${spectator}, 120)
      `;
    });

    await assert.rejects(sql.begin((tx) => discoverWinterTrial(tx, late, 'grinch')), {
      code: 'CHAPTER_NOT_OPEN', message: 'Эта находка пока недоступна на твоём маршруте.',
    });
    await sql`update season_players set position=120, is_active=false where season_id=${season} and profile_id=${late}`;
    await assert.rejects(sql.begin((tx) => discoverWinterTrial(tx, late, 'grinch')), { code: 'FORBIDDEN' });
    await assert.rejects(sql.begin((tx) => discoverWinterTrial(tx, spectator, 'grinch')), { code: 'FORBIDDEN' });

    const first = await sql.begin((tx) => discoverWinterTrial(tx, player, 'grinch'));
    const second = await sql.begin((tx) => discoverWinterTrial(tx, player, 'grinch'));
    assert.equal(first.trial_id, 'grinch');
    assert.equal(first.discovered_at.getTime(), second.discovered_at.getTime());
    const rows = await sql`
      select trial_id from winter_trial_discoveries where profile_id = ${player} order by trial_id
    `;
    assert.deepEqual(rows.map((row) => row.trial_id), ['grinch']);
    assert.deepEqual(await loadTrialDiscoveries(sql, player), ['grinch']);
    assert.deepEqual(await loadTrialDiscoveries(sql, late), []);
    const all = ['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'] as const;
    for (const id of all) {
      const firstOpen = await sql.begin((tx) => discoverWinterTrial(tx, player, id));
      const secondOpen = await sql.begin((tx) => discoverWinterTrial(tx, player, id));
      assert.equal(firstOpen.trial_id, id);
      assert.equal(firstOpen.discovered_at.getTime(), secondOpen.discovered_at.getTime());
    }
    assert.deepEqual((await loadTrialDiscoveries(sql, player)).sort(), [...all].sort());

  } finally {
    try {
      await sql`delete from auth.users where id in (${player}, ${late}, ${spectator})`;
    } finally {
      await sql`delete from seasons where id = ${season}`;
      await sql.end();
    }
  }
});
