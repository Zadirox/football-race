import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import { trialCooldownAction, beginChimneyTrialAction, playChimneyTrialAction } from '@/lib/actions/winter-trials';
import { solveSanta, type ChimneyState } from '@/lib/repo/trials/chimney-santa-master.mjs';
import type { ChimneyAction } from '@/lib/repo/trials/chimney-santa';

const login = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: login.profileId, nickname: 'Winter tester', role: 'player' }),
}));

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('Chimney records one verified solution and keeps its shortest replay private until the result', async () => {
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
        (${first}, ${'CS-A-' + first.slice(0, 8)}), (${second}, ${'CS-B-' + second.slice(0, 8)})`;
      await tx`insert into winter_trial_discoveries (profile_id, trial_id)
        values (${first}, 'chimneySanta'), (${second}, 'chimneySanta')`;
    });

    login.profileId = second;
    expect(await trialCooldownAction('chimneySanta')).toEqual({ ok: true, cooldown: null });
    const stale = await beginChimneyTrialAction();
    if (!stale.ok || !('attemptId' in stale.data)) throw Error('Missing test attempt');
    await sql`update winter_trial_attempts set started_at=now()-interval '124 seconds',
      play_at=now()-interval '121 seconds',expires_at=now()-interval '1 second' where id=${stale.data.attemptId}`;
    const projected = await trialCooldownAction('chimneySanta');
    if (!projected.ok || !projected.cooldown) throw Error('Missing projected cooldown');
    expect(Object.keys(projected.cooldown).sort()).toEqual(['availableAt', 'serverTime']);
    const until = projected.cooldown.availableAt;
    expect(until - projected.cooldown.serverTime).toBeGreaterThan(14380000);
    expect(await sql`select status from winter_trial_attempts where profile_id=${second}`).toMatchObject([{status:'active'}]);
    for (let i = 0; i < 2; i++) {
      expect(await beginChimneyTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'cooldown', availableAt: until } } });
      expect(await trialCooldownAction('chimneySanta')).toMatchObject({ ok: true, cooldown: { availableAt: until } });
    }
    login.profileId = first;
    expect(await trialCooldownAction('chimneySanta')).toEqual({ ok: true, cooldown: null });
    const begin = await beginChimneyTrialAction();
    if (!begin.ok || !('attemptId' in begin.data)) throw new Error('Expected new Chimney attempt');
    const attemptId = begin.data.attemptId;
    expect(begin.data.trial.phase).toBe('countdown');

    const act = (action?: ChimneyAction) => playChimneyTrialAction({ attemptId, action });
    login.profileId = second;
    expect(await act()).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    login.profileId = first;

    await sql`
      update winter_trial_attempts
         set started_at = now() - interval '4 seconds', play_at = now() - interval '1 second'
       where id = ${attemptId}
    `;
    const [stored] = await sql<{ game_state: ChimneyState }[]>`select game_state from winter_trial_attempts where id = ${attemptId}`;
    const state = stored!.game_state;
    const solution = solveSanta(state.parts, state.pos);
    if (!solution) throw new Error('Expected an authored solvable layout');
    expect(await act({ sequence: 0, type: 'move', piece: 0, delta: -state.pos[0]! }))
      .toMatchObject({ ok: true, data: { trial: { phase: 'board', nextAction: 0, positions: state.pos } } });

    for (const result of await Promise.all([
      act({ sequence: 0, type: 'move', ...solution.moves[0]! }),
      act({ sequence: 0, type: 'move', ...solution.moves[0]! }),
    ])) {
      expect(result).toMatchObject({ ok: true, data: { trial: { phase: 'board', nextAction: 1, moves: 1 } } });
    }
    const resume = await beginChimneyTrialAction();
    expect(resume).toMatchObject({ ok: true, data: { attemptId, trial: { phase: 'board', canUndo: true } } });
    expect(JSON.stringify(resume)).not.toMatch(/"(initialPos|layout|history|review|moveLog)"/);
    expect(await act({ sequence: 1, type: 'undo' }))
      .toMatchObject({ ok: true, data: { trial: { phase: 'board', canUndo: false, positions: state.pos, undos: 1 } } });

    for (const [index, move] of solution.moves.entries()) {
      const result = await act({ ...move, sequence: index + 2, type: 'move' });
      if (index + 1 < solution.distance) {
        expect(result).toMatchObject({ ok: true, data: { trial: { phase: 'board', nextAction: index + 3 } } });
      } else {
        expect(result).toMatchObject({ ok: true, data: { trial: {
          phase: 'done', result: { won: true },
          review: { game: 'chimneySanta', board: { width: 6, height: 6 } },
        } } });
        if (result.ok && result.data.trial.phase === 'done') {
          expect(result.data.trial.review?.board.steps).toHaveLength(solution.distance + 1);
        }
      }
    }
    expect(await beginChimneyTrialAction())
      .toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });
    expect(await sql`select profile_id, trial_id from winter_trial_wins where profile_id in (${first}, ${second})`)
      .toEqual([{ profile_id: first, trial_id: 'chimneySanta' }]);
  } finally {
    try {
      await sql`delete from auth.users where id in (${first}, ${second})`;
    } finally {
      await closeDb();
      vi.unstubAllEnvs();
    }
  }
});
