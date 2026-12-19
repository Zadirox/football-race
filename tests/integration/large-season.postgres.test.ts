import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres, { type TransactionSql } from 'postgres';
import { settleLargeSeasonRoll } from '@/lib/repo/season-progression';
import { loadVisibleWinterBoard } from '@/lib/repo/winter-board';

const connection = process.env.WINTER_CAPITAL_TEST_DB;
test.skipIf(!connection)('large-season movement, concurrent retry, rollback and player privacy', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 4 });
  const player = randomUUID();
  const other = randomUUID();
  const legacy = randomUUID();
  const winter = randomUUID();
  const owner = { seasonId: winter, profileId: player };

  async function createRoll(from: number, steps: number): Promise<string> {
    return sql.begin(async (tx) => {
      const diceId = randomUUID();
      const rollId = randomUUID();
      await tx`
        insert into dice (id, season_id, profile_id, tier, sides, source, consumed_at)
        values (${diceId}, ${winter}, ${player}, 'gold', 6, 'admin', now())
      `;
      await tx`
        insert into rolls (id, season_id, profile_id, dice_id, base_value, value, from_position, idempotency_key)
        values (${rollId}, ${winter}, ${player}, ${diceId}, ${steps}, ${steps}, ${from}, ${randomUUID()})
      `;
      return rollId;
    });
  }

  async function asPlayer<T>(profileId: string, operation: (tx: TransactionSql) => Promise<T>): Promise<T> {
    return sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${profileId}, true)`;
      return operation(tx);
    }) as Promise<T>;
  }

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${player}), (${other})`;
      await tx`
        insert into profiles (id, nickname) values
          (${player}, ${'WC-' + player.slice(0, 8)}),
          (${other}, ${'WC-' + other.slice(0, 8)})
      `;
      await tx`
        insert into seasons (id, slug, title, starts_on, ends_on, board_seed)
        values (${legacy}, ${legacy}, 'Synthetic legacy season', current_date, current_date, 1)
      `;
      await tx`
        insert into seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
        values (${winter}, ${winter}, 'Synthetic large season', current_date, current_date, 1, 'large-season-v1', 'active')
      `;
      await tx`
        insert into season_players (season_id, profile_id, position)
        values (${legacy}, ${player}, 80), (${winter}, ${player}, 79), (${winter}, ${other}, 81)
      `;
      await tx`
        insert into active_effects (season_id, profile_id, code, charges)
        values (${winter}, ${player}, 'tribuny', 2)
      `;
    });

    await assert.rejects(sql`update season_players set position = 81 where season_id = ${legacy}`, { code: '23514' });
    await assert.rejects(sql`update seasons set route_version = 'large-season-v1' where id = ${legacy}`, { code: '23514' });

    assert.equal(await loadVisibleWinterBoard(sql, legacy), undefined);
    assert.equal(await loadVisibleWinterBoard(sql, winter), undefined);
    const first = await createRoll(79, 1);
    const atChapterOneEnd = await sql.begin((tx) => settleLargeSeasonRoll(tx, owner, first));
    assert.equal(atChapterOneEnd?.position, 80);
    assert.equal(atChapterOneEnd.finished, false);

    const second = await createRoll(80, 1);
    await assert.rejects(sql.begin((tx) => settleLargeSeasonRoll(tx, { seasonId: winter, profileId: other }, second)), {
      code: 'NOT_FOUND',
    });
    const concurrent = await Promise.all([
      sql.begin((tx) => settleLargeSeasonRoll(tx, owner, second)),
      sql.begin((tx) => settleLargeSeasonRoll(tx, owner, second)),
    ]);
    assert.equal(concurrent.filter(Boolean).length, 1);
    assert.equal(concurrent.find(Boolean)?.position, 81);
    const visibleBoard = await loadVisibleWinterBoard(sql, winter);
    assert(visibleBoard);
    assert.equal(visibleBoard.chapter, 2);
    assert.equal(visibleBoard.cells.length, 80);
    assert.equal(visibleBoard.cells.filter(({ mechanicCode }) => mechanicCode === 'secret').length, 8);
    assert.equal(await loadVisibleWinterBoard(sql, legacy), undefined);

    const entries = await asPlayer(player, async (tx) =>
      tx`select chapter from season_chapter_entries where season_id = ${winter}`,
    );
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.chapter, 2);
    assert.equal((await asPlayer(other, async (tx) =>
      tx`select chapter from season_chapter_entries where season_id = ${winter}`,
    )).length, 0);

    const [effect] = await sql`select charges from active_effects where season_id = ${winter} and profile_id = ${player}`;
    assert.equal(effect?.charges, 2);
    await sql`update season_players set position = 159 where season_id = ${winter} and profile_id = ${player}`;
    const boundary = await createRoll(159, 5);
    await assert.rejects(sql.begin(async (tx) => {
      await settleLargeSeasonRoll(tx, owner, boundary);
      throw new Error('forced rollback');
    }), /forced rollback/);
    const [afterRollback] = await sql`select position from season_players where season_id = ${winter} and profile_id = ${player}`;
    assert.equal(afterRollback?.position, 159);

    const waiting = await sql.begin((tx) => settleLargeSeasonRoll(tx, owner, boundary));
    assert.equal(waiting?.position, 160);
    assert.equal(waiting.unusedSteps, 4);
    assert.equal(waiting.finished, false);
    const [hold] = await asPlayer(player, async (tx) =>
      tx`select next_chapter, retained_steps from season_route_holds where season_id = ${winter}`,
    );
    assert.equal(hold?.retained_steps, 4);
    assert.equal(hold.next_chapter, 3);
    assert.equal((await asPlayer(other, async (tx) =>
      tx`select retained_steps from season_route_holds where season_id = ${winter}`,
    )).length, 0);
    await assert.rejects(asPlayer(player, async (tx) =>
      tx`update season_route_holds set retained_steps = 99 where season_id = ${winter}`,
    ), { code: '42501' });

    const third = await createRoll(160, 1);
    await assert.rejects(sql.begin((tx) => settleLargeSeasonRoll(tx, owner, third)), { code: 'CHAPTER_NOT_OPEN' });
    const [atBoundary] = await sql`select position, finished_at from season_players where season_id = ${winter} and profile_id = ${player}`;
    assert.equal(atBoundary?.position, 160);
    assert.equal(atBoundary.finished_at, null);
  } finally {
    try {
      await sql.begin(async (tx) => {
        await tx`delete from rolls where season_id in (${winter}, ${legacy})`;
        await tx`delete from seasons where id in (${winter}, ${legacy})`;
        await tx`delete from auth.users where id in (${player}, ${other})`;
      });
    } finally {
      await sql.end();
    }
  }
});
