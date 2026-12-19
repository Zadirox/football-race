import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import postgres from 'postgres';
import { WINTER_TRIAL_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { actOnChimneyAttempt, beginChimneyAttempt } from '@/lib/repo/trials/chimney-santa-attempt';
import { readTrialCooldown } from '@/lib/repo/trials/cooldown';
import { actOnFanAttempt, beginFanAttempt } from '@/lib/repo/trials/fan-attempt';
import { actOnGiftAttempt, beginGiftAttempt } from '@/lib/repo/trials/gift-attempt';
import { actOnGrinchAttempt, beginGrinchAttempt } from '@/lib/repo/trials/grinch-attempt';
import { actOnMagicAttempt, beginMagicAttempt } from '@/lib/repo/trials/magic-attempt';
import { actOnManholeUltraAttempt, beginManholeUltraAttempt } from '@/lib/repo/trials/manhole-ultra-attempt';
import { actOnPassengerAttempt, beginPassengerAttempt } from '@/lib/repo/trials/passenger-attempt';
import { actOnSnowmanAttempt, beginSnowmanAttempt } from '@/lib/repo/trials/snowman-attempt';

const url = process.env.WINTER_CAPITAL_TEST_DB;
const cases = [
  { id: 'grinch', begin: beginGrinchAttempt, tick: actOnGrinchAttempt },
  { id: 'snowman', begin: beginSnowmanAttempt, tick: actOnSnowmanAttempt },
  { id: 'gift', begin: beginGiftAttempt, tick: actOnGiftAttempt },
  { id: 'fan', begin: beginFanAttempt, tick: actOnFanAttempt },
  { id: 'passenger', begin: beginPassengerAttempt, tick: actOnPassengerAttempt },
  { id: 'manholeUltra', begin: beginManholeUltraAttempt, tick: actOnManholeUltraAttempt },
  { id: 'magic', begin: beginMagicAttempt, tick: actOnMagicAttempt },
  { id: 'chimneySanta', begin: beginChimneyAttempt, tick: actOnChimneyAttempt },
] as const;

test.skipIf(!url).each(cases)('$id: real timeout writes one loss, blocks both tabs, grants nothing, reopens after cooldown', async ({ id, begin, tick }) => {
  assert(url);
  const target = new URL(url);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);
  const sql = postgres(url, { max: 4 });
  const player = randomUUID();
  try {
    await sql.begin(async tx => {
      await tx`insert into auth.users (id) values (${player})`;
      await tx`insert into profiles (id, nickname) values (${player}, ${'loss-' + player.slice(0, 8)})`;
      await tx`insert into winter_trial_discoveries (profile_id, trial_id) values (${player}, ${id})`;
    });
    const [opening, reopened] = await Promise.all([sql.begin(tx => begin(tx, player)), sql.begin(tx => begin(tx, player))]);
    assert('attemptId' in opening && typeof opening.attemptId === 'string');
    assert('attemptId' in reopened && reopened.attemptId === opening.attemptId);
    const attemptId = opening.attemptId;
    // Only the disposable fixture's clock is shifted. The official engine, not
    // this test, must derive and persist the loss from the untouched game state.
    await sql`update winter_trial_attempts set started_at=started_at-interval '4 min', play_at=play_at-interval '4 min', expires_at=expires_at-interval '4 min' where id=${attemptId}`;
    const advisory = await readTrialCooldown(sql, player, id);
    assert(advisory);
    const [before] = await sql`select status from winter_trial_attempts where id=${attemptId}`;
    assert.equal(before?.status, 'active');
    await Promise.all([sql.begin(tx => tick(tx, player, attemptId)), sql.begin(tx => tick(tx, player, attemptId))])
      .then(results => results.forEach(({ trial }) => {
        assert(trial && typeof trial === 'object' && 'phase' in trial);
        assert.equal(trial.phase, 'done');
      }));
    const [row] = await sql<{ status: string; finished_at: Date; won: boolean }[]>`
      select status, finished_at, (game_state#>>'{result,won}')::boolean as won
      from winter_trial_attempts where id=${attemptId}`;
    assert(row);
    assert.equal(row.status, 'lost');
    assert.equal(row.won, false);
    assert.equal(advisory.availableAt, row.finished_at.getTime() + WINTER_TRIAL_COOLDOWN_MS);
    const [fromA, fromB] = await Promise.all([sql.begin(tx => begin(tx, player)), sql.begin(tx => begin(tx, player))]);
    for (const result of [fromA, fromB]) {
      assert.deepEqual(result.trial, { phase: 'cooldown', availableAt: advisory.availableAt });
      assert.equal('secretHunterProgress' in result && result.secretHunterProgress, 0);
      if (id === 'fan') {
        assert('lastReview' in result && result.lastReview && typeof result.lastReview === 'object');
        const archive = result.lastReview as { football: { correct: number; total: number; answered: number }; rows: { status: string; correct?: unknown }[] };
        assert.deepEqual(
          [archive.football.correct, archive.football.total, archive.football.answered],
          [0, 5, 0],
        );
        assert(archive.rows.every(r => r.status === 'missed' && !r.correct));
      }
    }
    const [counters] = await sql`
      select (select count(*)::int from winter_trial_attempts where profile_id=${player}) as attempts,
             (select count(*)::int from winter_trial_wins where profile_id=${player}) as wins,
             (select count(*)::int from achievement_grants where profile_id=${player}) as grants`;
    assert.deepEqual(counters, { attempts: 1, wins: 0, grants: 0 });
    await sql`update winter_trial_attempts set started_at=started_at-interval '5 h', play_at=play_at-interval '5 h', expires_at=expires_at-interval '5 h', finished_at=finished_at-interval '5 h' where id=${attemptId}`;
    assert.equal(await readTrialCooldown(sql, player, id), null);
    const next = await sql.begin(tx => begin(tx, player));
    assert('attemptId' in next && next.attemptId && next.attemptId !== attemptId);
    assert(next.trial && typeof next.trial === 'object' && 'phase' in next.trial);
    assert.equal(next.trial.phase, 'countdown');
  } finally {
    try { await sql`delete from auth.users where id=${player}`; } finally { await sql.end(); }
  }
});
