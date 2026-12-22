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

test.skipIf(!connection)('orphaned won attempt is repaired (no duplicate reward, completion restored)', async () => {
  const local = new URL(connection!);
  expect(local.hostname).toBe('127.0.0.1');
  expect(local.pathname.startsWith('/footballrace_regression')).toBe(true);
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${profileId})`;
      await tx`insert into profiles (id, nickname) values (${profileId}, ${'SN-R-' + profileId.slice(0, 8)})`;
      await tx`insert into winter_trial_discoveries (profile_id, trial_id) values (${profileId}, 'snowman')`;
    });

    login.profileId = profileId;
    const begin = await beginSnowmanTrialAction();
    if (!begin.ok || !('attemptId' in begin.data)) throw new Error('Expected new Snowman attempt');
    const attemptId = begin.data.attemptId;
    const act = (action?: SnowmanAction) => playSnowmanTrialAction({ attemptId, action });

    const [stored] = await sql<{ game_state: any }[]>`select game_state from winter_trial_attempts where id = ${attemptId}`;
    const state = stored!.game_state;
    async function setElapsed(id: string, elapsed: number) {
      await sql`update winter_trial_attempts
        set started_at = now() - (${elapsed + 3000} * interval '1 millisecond'),
            play_at = now() - (${elapsed} * interval '1 millisecond'),
            expires_at = now() + (${Math.max(1, 40000 - elapsed)} * interval '1 millisecond')
        where id = ${id}`;
    }

    const actions: Array<{ t: number; action: SnowmanAction }> = [];
    for (const attack of state.attacks) actions.push({ t: attack.throwAt + 120, action: { type: 'intercept', id: attack.id } });
    let picked = 0;
    for (const target of state.targets) {
      if (picked >= 20) break;
      const t = target.spawnAt + 120;
      if (t >= target.expiresAt - 50) continue;
      actions.push({ t, action: { type: 'hit', id: target.id } });
      picked++;
    }
    actions.sort((a, b) => a.t - b.t);
    for (const item of actions) {
      await setElapsed(attemptId, item.t);
      const res = await act(item.action);
      expect(res).toMatchObject({ ok: true });
    }
    await setElapsed(attemptId, 40000);
    expect(await act()).toMatchObject({ ok: true, data: { trial: { phase: 'done', result: { won: true } } } });

    // Simulate orphaned won attempt: attempt is won but win credit row is missing.
    await sql`delete from winter_trial_wins where profile_id = ${profileId} and trial_id = 'snowman'`;
    expect(await sql`select status from winter_trial_attempts where id = ${attemptId}`).toEqual([{ status: 'won' }]);
    expect(await sql`select count(*)::int as count from winter_trial_wins where profile_id = ${profileId}`).toEqual([{ count: 0 }]);

    // Next open should repair and report completed, not create a new attempt.
    const repaired = await beginSnowmanTrialAction();
    expect(repaired).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });

    const wins = await sql<{ trial_id: string }[]>`select trial_id from winter_trial_wins where profile_id = ${profileId}`;
    expect(wins).toEqual([{ trial_id: 'snowman' }]);
    const attempts = await sql<{ status: string }[]>`select status from winter_trial_attempts where profile_id = ${profileId} and trial_id = 'snowman'`;
    expect(attempts).toHaveLength(1);
    expect(attempts[0]!.status).toBe('won');

    // Idempotent: no duplicates after repeated opens.
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });
    const wins2 = await sql<{ trial_id: string }[]>`select trial_id from winter_trial_wins where profile_id = ${profileId}`;
    expect(wins2).toHaveLength(1);
  } finally {
    try {
      await sql`delete from auth.users where id = ${profileId}`;
    } finally {
      await closeDb();
      vi.unstubAllEnvs();
    }
  }
});
