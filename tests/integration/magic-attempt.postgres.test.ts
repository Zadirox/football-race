import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import { beginGrinchTrialAction, beginMagicTrialAction, playMagicTrialAction } from '@/lib/actions/winter-trials';
import type { MagicState } from '@/lib/repo/trials/magic-master.mjs';

const login = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: login.profileId, nickname: 'Winter tester', role: 'player' }),
}));

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('City Heart resumes a private attempt and keeps cooldown separate per trial', async () => {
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
      await tx`
        insert into profiles (id, nickname) values
          (${first}, ${'MG-A-' + first.slice(0, 8)}), (${second}, ${'MG-B-' + second.slice(0, 8)})
      `;
      await tx`
        insert into winter_trial_discoveries (profile_id, trial_id)
        values (${first}, 'magic'), (${first}, 'grinch'), (${second}, 'magic')
      `;
    });

    login.profileId = first;
    const begin = await beginMagicTrialAction();
    if (!begin.ok || !('attemptId' in begin.data)) throw new Error('Expected new Magic attempt');
    const attemptId = begin.data.attemptId;
    expect(begin.data.trial.phase).toBe('countdown');
    expect(await beginMagicTrialAction()).toMatchObject({ ok: true, data: { attemptId } });

    login.profileId = second;
    expect(await playMagicTrialAction({ attemptId })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    login.profileId = first;
    await sql`
      update winter_trial_attempts
         set started_at = now() - interval '12 seconds', play_at = now() - interval '9 seconds'
       where id = ${attemptId}
    `;
    const [stored] = await sql<{ game_state: MagicState }[]>`select game_state from winter_trial_attempts where id = ${attemptId}`;
    const rune = stored?.game_state.rings[0]?.[0];
    expect(typeof rune).toBe('number');
    const answer = { attemptId, action: { round: 0, position: 0, rune } };
    const repeated = await Promise.all([playMagicTrialAction(answer), playMagicTrialAction(answer)]);
    for (const result of repeated) expect(result).toMatchObject({ ok: true, data: { trial: { phase: 'input', position: 1 } } });
    const resume = await beginMagicTrialAction();
    expect(resume).toMatchObject({ ok: true, data: { attemptId, trial: { phase: 'input', position: 1 } } });
    expect(JSON.stringify(resume)).not.toContain('"rings"');

    const next = stored?.game_state.rings[0]?.[1];
    if (next === undefined) throw new Error('Expected second rune');
    expect(await playMagicTrialAction({ attemptId, action: { round: 0, position: 1, rune: (next + 1) % 6 } }))
      .toMatchObject({ ok: true, data: { trial: { phase: 'done', result: { won: false } } } });
    expect(await beginMagicTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'cooldown' } } });
    expect(await beginGrinchTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'countdown' } } });

    login.profileId = second;
    const winner = await beginMagicTrialAction();
    if (!winner.ok || !('attemptId' in winner.data)) throw new Error('Expected new Magic attempt for second player');
    const winningId = winner.data.attemptId;
    for (let round = 0; round < 3; round++) {
      const [current] = await sql<{ game_state: MagicState }[]>`
        select game_state from winter_trial_attempts where id = ${winningId}
      `;
      const state = current?.game_state;
      const ring = state?.rings[round];
      if (!ring || state?.deadline == null) throw new Error('Expected Magic ring with deadline');
      const inputAt = state.deadline + ring.length * (state.durations.glyph + state.durations.gap);
      await sql`
        update winter_trial_attempts
           set started_at = now() - (${inputAt + 3000} * interval '1 millisecond'),
               play_at = now() - (${inputAt} * interval '1 millisecond'),
               expires_at = now() + interval '2 minutes'
         where id = ${winningId}
      `;
      for (const [position, rune] of ring.entries()) {
        const result = await playMagicTrialAction({ attemptId: winningId, action: { round, position, rune } });
        expect(result.ok).toBe(true);
        if (round === 2 && position === ring.length - 1) {
          expect(result).toMatchObject({ ok: true, data: { trial: { phase: 'done', result: { won: true } } } });
        }
      }
    }
    const rows = await sql`
      select profile_id, trial_id from winter_trial_wins where profile_id in (${first}, ${second})
    `;
    expect(rows).toEqual([{ profile_id: second, trial_id: 'magic' }]);
  } finally {
    try {
      await sql`delete from auth.users where id in (${first}, ${second})`;
    } finally {
      await closeDb();
      vi.unstubAllEnvs();
    }
  }
});
