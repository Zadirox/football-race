import { randomUUID } from 'node:crypto';
import { strict as assert } from 'node:assert';
import postgres from 'postgres';
import { test } from 'vitest';
import { reservePromotionNotice, markPromotionNoticeShown } from '@/lib/repo/promotion-notice';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('promotion notice has an exclusive renewable lease, persists after showing, and never opens a chest', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 4 });
  const a = randomUUID(), b = randomUUID(), player = randomUUID(), outsider = randomUUID();
  const key = { seasonId: a, profileId: player, chapter: 2, leaseToken: randomUUID() };
  const tab = { ...key, leaseToken: randomUUID() };
  const reserve = (k: typeof key) => sql.begin(tx => reservePromotionNotice(tx, k));
  const ack = (k: typeof key) => sql.begin(tx => markPromotionNoticeShown(tx, k));
  try {
    await sql`insert into auth.users(id) values (${player}), (${outsider})`;
    await sql`insert into profiles (id, nickname) values (${player}, ${'F4-' + player.slice(0,8)}), (${outsider}, ${'F4-' + outsider.slice(0,8)})`;
    for (const id of [a,b]) {
      await sql`insert into seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version)
        values (${id}, ${'f4-' + id}, 'F4 isolated notice', 'active', '2026-01-01', '2026-03-01', 1, 'large-season-v1')`;
      await sql`insert into season_players (season_id,profile_id,position,is_active) values (${id},${player},81,true)`;
      await sql`insert into season_chapter_entries(season_id,profile_id,chapter) values (${id},${player},2)`;
    }
    const race = await Promise.all([reserve(key), reserve(tab)]);
    assert.deepEqual([...race].sort(), ['show','wait']);
    const winner = race[0] === 'show' ? key : tab;
    const loser = race[0] === 'show' ? tab : key;
    assert.equal(await reserve(winner), 'show');
    await assert.rejects(() => ack(loser), /другая вкладка/);
    // Browser dies before displaying the first frame; expire only this test lease.
    await sql`update public.season_promotion_notices set lease_until=now() - interval '1 second' where season_id=${a}`;
    assert.equal(await reserve(loser), 'show');
    await ack(loser);
    await ack(loser);
    assert.equal(await reserve(winner), 'seen');
    assert.equal(await reserve({ ...winner, seasonId: b }), 'show');
    await assert.rejects(() => reserve({ ...winner, profileId: outsider }), /не найдена/);
    const chest = await sql`select status,opened_at,selected_family from triumph_chests where season_id=${a} and profile_id=${player}`;
    assert.deepEqual(chest.map(r=>[r.status,r.opened_at,r.selected_family]), [['available',null,null]]);
    const [separate] = await sql`select count(*)::int as n from season_chapter_arrival_ack where season_id=${a} and profile_id=${player}`;
    assert.equal(separate?.n, 0);
  } finally {
    await sql`delete from triumph_chests where profile_id=${player} and season_id in (${a},${b})`;
    await sql`delete from seasons where id in (${a},${b})`;
    await sql`delete from auth.users where id in (${player},${outsider})`;
    await sql.end();
  }
});
