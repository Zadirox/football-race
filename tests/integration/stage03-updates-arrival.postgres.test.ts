import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import postgres from 'postgres';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

async function applySqlFile(sql: postgres.Sql, file: string) {
  const text = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations', file), 'utf8');
  await sql.unsafe(text);
}

test.skipIf(!connection)('stage03 updates+arrival: publication/seen/arrival contracts', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);

  const sql = postgres(connection, { max: 4 });
  const seasonId = randomUUID();
  const playerA = randomUUID();
  const playerB = randomUUID();

  try {
    // Clean deploy/update safety for this branch's new migrations.
    await applySqlFile(sql, '0028_game_update_releases.sql');
    await applySqlFile(sql, '0029_game_update_seen.sql');
    await applySqlFile(sql, '0030_winter_arrival_ack.sql');

    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${playerA}), (${playerB}) on conflict do nothing`;
      await tx`
        insert into profiles (id, nickname) values
          (${playerA}, ${'S3A-' + playerA.slice(0, 8)}),
          (${playerB}, ${'S3B-' + playerB.slice(0, 8)})
        on conflict (id) do nothing
      `;
      await tx`
        insert into seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version)
        values (${seasonId}, ${'s3-' + seasonId.slice(0, 8)}, 'Stage 03', 'active', '2026-01-01', '2026-03-01', 1, 'large-season-v1')
      `;
      await tx`
        insert into season_players (season_id, profile_id, position, finished_at, is_active)
        values (${seasonId}, ${playerA}, 81, null, true), (${seasonId}, ${playerB}, 10, null, true)
      `;
    });

    // Publication state.
    await sql`
      insert into public.game_update_releases (id, status, published_at, sort_order)
      values
        ('winter-capital-2026', 'published', now() - interval '1 hour', 100),
        ('draft-1', 'draft', null, 200),
        ('withdrawn-1', 'withdrawn', now() - interval '2 hour', 300),
        ('future-1', 'published', now() + interval '1 hour', 400)
      on conflict (id) do update set status = excluded.status, published_at = excluded.published_at, sort_order = excluded.sort_order
    `;

    const visible = await sql<{ id: string }[]>`
      select id from public.game_update_releases
       where status = 'published' and published_at is not null and published_at <= now()
       order by published_at desc, sort_order desc, id asc
    `;
    assert.deepEqual(visible.map((r) => r.id), ['winter-capital-2026']);

    // Seen idempotency and per-profile isolation.
    const insA1 = await sql`
      insert into public.game_update_seen (profile_id, release_id)
      values (${playerA}, 'winter-capital-2026')
      on conflict (profile_id, release_id) do nothing
      returning release_id
    `;
    const insA2 = await sql`
      insert into public.game_update_seen (profile_id, release_id)
      values (${playerA}, 'winter-capital-2026')
      on conflict (profile_id, release_id) do nothing
      returning release_id
    `;
    const insB = await sql`
      insert into public.game_update_seen (profile_id, release_id)
      values (${playerB}, 'winter-capital-2026')
      on conflict (profile_id, release_id) do nothing
      returning release_id
    `;
    assert.equal(insA1.length, 1);
    assert.equal(insA2.length, 0);
    assert.equal(insB.length, 1);

    const seenRows = await sql<{ profile_id: string; release_id: string }[]>`
      select profile_id::text, release_id from public.game_update_seen where release_id = 'winter-capital-2026' order by profile_id
    `;
    assert.equal(seenRows.length, 2);

    // Cannot mark unseen draft via visible rule query (server enforces status).
    const draftVisible = await sql<{ id: string }[]>`
      select id from public.game_update_releases where id = 'draft-1' and status = 'published' and published_at <= now()
    `;
    assert.equal(draftVisible.length, 0);

    // Arrival: authoritative entry exists for A only.
    await sql`
      insert into public.season_chapter_entries (season_id, profile_id, chapter)
      values (${seasonId}, ${playerA}, 2)
      on conflict do nothing
    `;

    const arrivalState = await sql<{ entered_a: boolean; entered_b: boolean; ack_a: boolean }[]>`
      select
        exists(select 1 from season_chapter_entries where season_id=${seasonId} and profile_id=${playerA} and chapter=2) as entered_a,
        exists(select 1 from season_chapter_entries where season_id=${seasonId} and profile_id=${playerB} and chapter=2) as entered_b,
        exists(select 1 from season_chapter_arrival_ack where season_id=${seasonId} and profile_id=${playerA} and chapter=2) as ack_a
    `;
    assert.deepEqual(arrivalState[0], { entered_a: true, entered_b: false, ack_a: false });

    // Ack idempotent.
    const ack1 = await sql`
      insert into public.season_chapter_arrival_ack (season_id, profile_id, chapter, result)
      values (${seasonId}, ${playerA}, 2, 'completed')
      on conflict (season_id, profile_id, chapter) do nothing
      returning chapter
    `;
    const ack2 = await sql`
      insert into public.season_chapter_arrival_ack (season_id, profile_id, chapter, result)
      values (${seasonId}, ${playerA}, 2, 'skipped')
      on conflict (season_id, profile_id, chapter) do nothing
      returning chapter
    `;
    assert.equal(ack1.length, 1);
    assert.equal(ack2.length, 0);

    // Cannot ack someone without entry (FK).
    await assert.rejects(() =>
      sql`
        insert into public.season_chapter_arrival_ack (season_id, profile_id, chapter, result)
        values (${seasonId}, ${playerB}, 2, 'completed')
      `,
    );

    // Ensure no game-progress mutation: positions unchanged.
    const positions = await sql<{ profile_id: string; position: number }[]>`
      select profile_id::text, position from season_players where season_id = ${seasonId} order by profile_id
    `;
    const posA = positions.find((p) => p.profile_id === playerA)?.position;
    const posB = positions.find((p) => p.profile_id === playerB)?.position;
    assert.equal(posA, 81);
    assert.equal(posB, 10);
  } finally {
    await sql`delete from public.season_chapter_arrival_ack where season_id = ${seasonId}`;
    await sql`delete from public.game_update_seen where release_id in ('winter-capital-2026','draft-1','withdrawn-1','future-1')`;
    await sql`delete from public.game_update_releases where id in ('winter-capital-2026','draft-1','withdrawn-1','future-1')`;
    await sql`delete from public.season_chapter_entries where season_id = ${seasonId}`;
    await sql`delete from public.season_players where season_id = ${seasonId}`;
    await sql`delete from public.seasons where id = ${seasonId}`;
    await sql`delete from public.profiles where id in (${playerA}, ${playerB})`;
    await sql`delete from auth.users where id in (${playerA}, ${playerB})`;
    await sql.end({ timeout: 5 });
  }
});

test.skipIf(!connection)('stage03.1 updates: no auto-show for old unread when newest is seen', async () => {
  assert(connection);
  const sql = postgres(connection, { max: 1, prepare: false });
  const seasonId = randomUUID();
  const player = randomUUID();
  try {
    await applySqlFile(sql, '0028_game_update_releases.sql');
    await applySqlFile(sql, '0029_game_update_seen.sql');
    await sql`insert into auth.users (id) values (${player}::uuid) on conflict (id) do nothing`;
    await sql`insert into public.profiles (id, nickname) values (${player}::uuid, ${'S3U-' + player.slice(0, 8)}) on conflict (id) do update set nickname=excluded.nickname`;
    await sql`insert into public.seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version) values (${seasonId}::uuid, ${'stage03-auto-' + seasonId.slice(0,8)}, 'auto', 'active', '2026-01-01', '2027-01-01', 1, 'large-season-v1') on conflict (id) do update set status='active', route_version='large-season-v1'`;
    await sql`delete from public.game_update_seen where profile_id=${player}::uuid`;
    await sql`delete from public.game_update_releases where id in ('newest-release','older-release')`;
    await sql`insert into public.game_update_releases (id,status,published_at,sort_order) values ('older-release','published', now() - interval '2 hours', 10), ('newest-release','published', now() - interval '1 hour', 20)`;
    await sql`insert into public.game_update_seen (profile_id, release_id) values (${player}::uuid,'newest-release')`;
    const rows = await sql`
      with visible as (
        select id, status, published_at, sort_order
          from public.game_update_releases
         where status='published' and published_at is not null and published_at <= now()
           and id in ('newest-release','older-release')
         order by published_at desc, sort_order desc, id asc
      )
      select v.id, s.seen_at is not null as seen
        from visible v
        left join public.game_update_seen s on s.release_id = v.id and s.profile_id = ${player}::uuid
        order by v.published_at desc, v.sort_order desc, v.id asc
    `;
    assert.deepEqual(rows.map((r) => ({ id: r.id, seen: r.seen })), [{ id: 'newest-release', seen: true }, { id: 'older-release', seen: false }]);
    const newest = rows[0];
    const autoShowId = newest && !newest.seen ? newest.id : null;
    assert.equal(autoShowId, null);
  } finally {
    await sql`delete from public.game_update_seen where profile_id=${player}::uuid`;
    await sql`delete from public.game_update_releases where id in ('newest-release','older-release')`;
    await sql`delete from public.season_players where season_id=${seasonId}::uuid`;
    await sql`delete from public.seasons where id=${seasonId}::uuid`;
    await sql`delete from public.profiles where id=${player}::uuid`;
    await sql`delete from auth.users where id=${player}::uuid`;
    await sql.end({ timeout: 5 });
  }
});
