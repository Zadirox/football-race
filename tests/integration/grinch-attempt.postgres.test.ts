import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import { WINTER_TRIAL_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { actOnGrinchAttempt, beginGrinchAttempt } from '@/lib/repo/trials/grinch-attempt';
import type { GrinchState } from '@/lib/repo/trials/grinch-master.mjs';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('Grinch sessions resume, reject forged access, enforce deadlines and credit a validated win', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 4 });
  const player = randomUUID();
  const other = randomUUID();

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${player}), (${other})`;
      await tx`
        insert into profiles (id, nickname) values
          (${player}, ${'GR-' + player.slice(0, 8)}),
          (${other}, ${'GR-' + other.slice(0, 8)})
      `;
      await tx`insert into winter_trial_discoveries (profile_id, trial_id) values (${player}, 'grinch')`;
    });

    await assert.rejects(sql.begin((tx) => beginGrinchAttempt(tx, other)), { code: 'FORBIDDEN' });
    const [first, resume] = await Promise.all([
      sql.begin((tx) => beginGrinchAttempt(tx, player)),
      sql.begin((tx) => beginGrinchAttempt(tx, player)),
    ]);
    assert('attemptId' in first);
    assert('attemptId' in resume);
    assert.equal(first.attemptId, resume.attemptId);
    assert.equal(first.trial.phase, 'countdown');

    await sql`insert into winter_trial_discoveries (profile_id, trial_id) values (${other}, 'grinch')`;
    const incorrectOwner = sql.begin((tx) => actOnGrinchAttempt(tx, other, first.attemptId));
    await assert.rejects(incorrectOwner, { code: 'NOT_FOUND' });
    await sql`
      update winter_trial_attempts
         set started_at = now() - interval '100 sec',
             play_at = now() - interval '97 sec',
             expires_at = now() - interval '34 sec'
       where id = ${first.attemptId}
    `;
    const cooldown = await sql.begin((tx) => beginGrinchAttempt(tx, player));
    assert.equal(cooldown.trial.phase, 'cooldown');
    assert(cooldown.trial.availableAt <= cooldown.serverTime + WINTER_TRIAL_COOLDOWN_MS);
    assert(cooldown.trial.availableAt > cooldown.serverTime);

    await sql`
      update winter_trial_attempts
         set started_at = started_at - interval '5 hours',
             play_at = play_at - interval '5 hours',
             expires_at = expires_at - interval '5 hours',
             finished_at = finished_at - interval '5 hours'
       where id = ${first.attemptId}
    `;
    const second = await sql.begin((tx) => beginGrinchAttempt(tx, player));
    assert('attemptId' in second);
    const secondId: string = second.attemptId;
    assert.notEqual(secondId, first.attemptId);
    await sql`
      update winter_trial_attempts
         set started_at = now() - interval '22 sec',
             play_at = now() - interval '19 sec',
             expires_at = now() + interval '44 sec'
       where id = ${secondId}
    `;
    const [stored] = await sql<{ game_state: GrinchState }[]>`
      select game_state from winter_trial_attempts where id = ${secondId}
    `;
    assert(stored);
    for (const [index, question] of stored.game_state.questions.entries()) {
      const result = await sql.begin((tx) =>
        actOnGrinchAttempt(tx, player, secondId, { type: 'answer', index, value: question.answer }),
      );
      assert(!JSON.stringify(result).includes('"answer":'));
      if (index === 2) {
        assert.equal(result.trial.phase, 'done');
        assert.equal(result.trial.result.won, true);
      }
    }
    const wins = await sql`select trial_id from winter_trial_wins where profile_id = ${player}`;
    assert.equal(wins.length, 1);
    assert.equal(wins[0]?.trial_id, 'grinch');
  } finally {
    try {
      await sql`delete from auth.users where id in (${player}, ${other})`;
    } finally {
      await sql.end();
    }
  }
});
