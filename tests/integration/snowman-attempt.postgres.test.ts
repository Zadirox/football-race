import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import { beginSnowmanTrialAction, playSnowmanTrialAction } from '@/lib/actions/winter-trials';
import type { SnowmanAction } from '@/lib/repo/trials/snowman';

const login = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: login.profileId, nickname: 'Winter tester', role: 'player' }),
}));

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('Snowman shootout validates timing, idempotency, full match and independent cooldown', async () => {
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

    // action during countdown is accepted as no-op/tick
    expect(await act({ type: 'hit', id: 0 })).toMatchObject({ ok: true, data: { trial: { phase: 'countdown' } } });

    login.profileId = second;
    expect(await act()).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    login.profileId = first;

    const [stored] = await sql<{ game_state: any }[]>`select game_state from winter_trial_attempts where id = ${attemptId}`;
    const state = stored!.game_state;

    async function setElapsed(id: string, elapsed: number) {
      await sql`update winter_trial_attempts
        set started_at = now() - (${elapsed + 3000} * interval '1 millisecond'),
            play_at = now() - (${elapsed} * interval '1 millisecond'),
            expires_at = now() + (${Math.max(1, 40000 - elapsed)} * interval '1 millisecond')
        where id = ${id}`;
    }

    // Play chronologically: intercept every attack during flight, hit targets when safe.
    const actions: Array<{ t: number; action: SnowmanAction; replay?: boolean }> = [];
    for (const attack of state.attacks) actions.push({ t: attack.throwAt + 120, action: { type: 'intercept', id: attack.id } });
    let picked = 0;
    for (const target of state.targets) {
      if (picked >= 20) break;
      const t = target.spawnAt + 120;
      if (t >= target.expiresAt - 50) continue;
      actions.push({ t, action: { type: 'hit', id: target.id }, replay: picked === 0 });
      picked++;
    }
    actions.sort((a, b) => a.t - b.t);
    for (const item of actions) {
      await setElapsed(attemptId, item.t);
      const res = await act(item.action);
      expect(res).toMatchObject({ ok: true });
      if (item.replay) {
        const replay = await act(item.action); // idempotent replay
        expect(replay).toMatchObject({ ok: true });
      }
    }

    const resumed = await beginSnowmanTrialAction();
    expect(resumed).toMatchObject({ ok: true, data: { attemptId, trial: { phase: 'arena' } } });

    await setElapsed(attemptId, 40000);
    expect(await act()).toMatchObject({ ok: true, data: { trial: {
      phase: 'done', result: { won: true }, review: { game: 'snowman' },
    } } });
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });

    login.profileId = second;
    const loser = await beginSnowmanTrialAction();
    if (!loser.ok || !('attemptId' in loser.data)) throw new Error('Expected second Snowman attempt');
    await setElapsed(loser.data.attemptId, 40000);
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
