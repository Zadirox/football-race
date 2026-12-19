import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import { beginSnowmanTrialAction, playSnowmanTrialAction } from '@/lib/actions/winter-trials';
import type { SnowmanAction } from '@/lib/repo/trials/snowman';
import type { SnowmanInput, SnowmanState } from '@/lib/repo/trials/snowman-master.mjs';

const login = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: login.profileId, nickname: 'Winter tester', role: 'player' }),
}));

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('Snowman validates timing, repeat input, a full match and the independent cooldown', async () => {
  const local = new URL(connection!);
  expect(local.hostname).toBe('127.0.0.1');
  expect(local.pathname.startsWith('/footballrace_regression')).toBe(true);
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const first = randomUUID();
  const second = randomUUID();
  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${first}), (${second})`;
      await tx`insert into profiles (id, nickname) values
        (${first}, ${'SN-A-' + first.slice(0, 8)}), (${second}, ${'SN-B-' + second.slice(0, 8)})`;
      await tx`insert into winter_trial_discoveries (profile_id, trial_id)
        values (${first}, 'snowman'), (${second}, 'snowman')`;
    });

    login.profileId = first;
    const begin = await beginSnowmanTrialAction();
    if (!begin.ok || !('attemptId' in begin.data)) throw new Error('Expected new Snowman attempt');
    const attemptId = begin.data.attemptId;
    expect(begin.data.trial.phase).toBe('countdown');
    const act = (action?: SnowmanAction) => playSnowmanTrialAction({ attemptId, action });
    expect(await act({ sequence: 0, type: 'move', lane: 0 })).toMatchObject({ ok: true, data: { trial: { phase: 'countdown' } } });

    login.profileId = second;
    expect(await act()).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    login.profileId = first;
    const [stored] = await sql<{ game_state: SnowmanState }[]>`select game_state from winter_trial_attempts where id = ${attemptId}`;
    const state = stored!.game_state;

    async function setElapsed(id: string, elapsed: number) {
      await sql`update winter_trial_attempts
        set started_at = now() - (${elapsed + 3000} * interval '1 millisecond'),
            play_at = now() - (${elapsed} * interval '1 millisecond'),
            expires_at = now() + (${Math.max(1, 35_000 - elapsed)} * interval '1 millisecond')
        where id = ${id}`;
    }

    const schedule: { elapsed: number; action: SnowmanInput }[] = [];
    for (let wave = 0; wave < 9; wave++) {
      const group = state.targets.slice(wave * 4, wave * 4 + 3);
      const start = Math.max(...group.map(({ begins }) => begins)) + 40;
      for (const [index, target] of group.entries()) {
        schedule.push({ elapsed: start + index * 260, action: { type: 'throw', id: target.id } });
      }
    }
    for (const [index, attack] of state.attacks.entries()) {
      schedule.push({ elapsed: attack.warn + 60, action: { type: 'move', lane: index % 2 ? 1 : 0 } });
    }
    schedule.sort((a, b) => a.elapsed - b.elapsed);
    for (const [sequence, { elapsed, action }] of schedule.entries()) {
      await setElapsed(attemptId, elapsed);
      const input = { ...action, sequence };
      const requests = sequence === 0 ? [act(input), act(input)] : [act(input)];
      for (const result of await Promise.all(requests)) {
        expect(result).toMatchObject({ ok: true, data: { trial: { phase: 'arena', nextAction: sequence + 1 } } });
      }
    }

    const resumed = await beginSnowmanTrialAction();
    expect(resumed).toMatchObject({ ok: true, data: { attemptId, trial: { phase: 'arena', strikes: 0 } } });
    expect(JSON.stringify(resumed)).not.toMatch(/"(attacks|seed|hitIds)"/);
    await setElapsed(attemptId, 35_000);
    expect(await act()).toMatchObject({ ok: true, data: { trial: {
      phase: 'done', result: { won: true, at: 35_000 }, review: { game: 'snowman' },
    } } });
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });

    login.profileId = second;
    const loser = await beginSnowmanTrialAction();
    if (!loser.ok || !('attemptId' in loser.data)) throw new Error('Expected second Snowman attempt');
    await setElapsed(loser.data.attemptId, 35_000);
    expect(await playSnowmanTrialAction({ attemptId: loser.data.attemptId }))
      .toMatchObject({ ok: true, data: { trial: { phase: 'done', result: { won: false } } } });
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'cooldown' } } });
    expect(await sql`select profile_id, trial_id from winter_trial_wins where profile_id in (${first}, ${second})`)
      .toEqual([{ profile_id: first, trial_id: 'snowman' }]);
  } finally {
    try {
      await sql`delete from auth.users where id in (${first}, ${second})`;
    } finally {
      await closeDb();
      vi.unstubAllEnvs();
    }
  }
});
