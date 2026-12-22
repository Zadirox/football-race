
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
const canRun = Boolean(connection);
const local = connection ? new URL(connection) : null;
const safeDb = canRun && local!.hostname === '127.0.0.1' && local!.pathname.startsWith('/footballrace_regression');

test.skipIf(!safeDb)('forced error after win record path but before credit completion rolls back transaction (no orphan)', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  const triggerName = 'hotfix0476_force_fail_' + profileId.replace(/-/g, '').slice(0, 8);
  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
      await tx`insert into profiles (id, nickname) values (${profileId}, ${'SN-RB-' + profileId.slice(0, 6)}) on conflict (id) do nothing`;
      await tx`insert into winter_trial_discoveries (profile_id, trial_id) values (${profileId}, 'snowman') on conflict do nothing`;
    });

    login.profileId = profileId;
    const begin = await beginSnowmanTrialAction();
    if (!begin.ok || !('attemptId' in begin.data)) throw new Error('Expected new Snowman attempt');
    const attemptId = begin.data.attemptId as string;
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
    for (const item of actions.slice(0, -1)) { await setElapsed(attemptId, item.t); const r = await act(item.action); expect(r).toMatchObject({ ok: true }); }
    await setElapsed(attemptId, actions[actions.length - 1]!.t);
    await act(actions[actions.length - 1]!.action);

    // Force failure during credit/progress reconciliation phase (before tx commit completes).
    await sql.unsafe(`
      create or replace function ${triggerName}_fn() returns trigger language plpgsql as $$
      begin
        raise exception 'forced hotfix0476 rollback test';
      end; $$;
      create trigger ${triggerName}
      before insert or update on public.achievement_user_state
      for each row execute function ${triggerName}_fn();
    `);

    await setElapsed(attemptId, 40000);
    const failed = await act();
    // Action catches error and returns CONFLICT_RETRY envelope (or throws) - either way no commit.
    expect(failed.ok).toBe(false);

    // Drop trigger before assertions that read achievement tables.
    await sql.unsafe(`drop trigger if exists ${triggerName} on public.achievement_user_state; drop function if exists ${triggerName}_fn();`);

    // Real rollback proof: attempt is NOT won and no win row was committed.
    const attempt = await sql<{ status: string }[]>`select status from winter_trial_attempts where id = ${attemptId}`;
    const wins = await sql<{ count: number }[]>`select count(*)::int as count from winter_trial_wins where profile_id=${profileId} and trial_id='snowman'`;
    expect(attempt[0]!.status).not.toBe('won');
    expect(wins[0]!.count).toBe(0);

    // And after removing forced error, player can continue/retry (idempotent recovery path remains functional).
    // Attempt is still active/unfinished state in DB; calling act() with elapsed=40000 finalizes it normally.
    await setElapsed(attemptId, 40000);
    const recovered = await act();
    expect(recovered).toMatchObject({ ok: true });
    // It may be won or lost depending on state; but importantly no orphan partial commit occurred.
    const winsAfter = await sql<{ count: number }[]>`select count(*)::int as count from winter_trial_wins where profile_id=${profileId} and trial_id='snowman'`;
    const attemptAfter = await sql<{ status: string }[]>`select status from winter_trial_attempts where id = ${attemptId}`;
    if (attemptAfter[0]!.status === 'won') {
      expect(winsAfter[0]!.count).toBe(1);
    } else {
      expect(winsAfter[0]!.count).toBe(0);
    }
  } finally {
    try { await sql.unsafe(`drop trigger if exists ${triggerName} on public.achievement_user_state; drop function if exists ${triggerName}_fn();`); } catch {}
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});
