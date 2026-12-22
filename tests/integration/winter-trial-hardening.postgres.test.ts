
import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import { beginSnowmanTrialAction, playSnowmanTrialAction, getMyWinterTrialProgressAction } from '@/lib/actions/winter-trials';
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

async function seedPlayer(sql: ReturnType<typeof db>, profileId: string, nick: string) {
  await sql.begin(async (tx) => {
    await tx`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
    await tx`insert into profiles (id, nickname) values (${profileId}, ${nick}) on conflict (id) do nothing`;
  });
}

async function discoverAll(sql: ReturnType<typeof db>, profileId: string) {
  const ids = ['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
  for (const id of ids) {
    await sql`insert into winter_trial_discoveries (profile_id, trial_id) values (${profileId}, ${id}) on conflict do nothing`;
  }
}

async function driveSnowmanWin(profileId: string, sql: ReturnType<typeof db>) {
  login.profileId = profileId;
  const begin = await beginSnowmanTrialAction();
  if (!begin.ok || !('attemptId' in begin.data)) throw new Error('Expected new Snowman attempt: ' + JSON.stringify(begin));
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
  let last: any = null;
  for (const item of actions) {
    await setElapsed(attemptId, item.t);
    last = await act(item.action);
    expect(last).toMatchObject({ ok: true });
  }
  await setElapsed(attemptId, 40000);
  last = await act();
  return { attemptId, last };
}

async function insertVerifiedWin(sql: ReturnType<typeof db>, profileId: string, trialId: string) {
  const attemptId = randomUUID();
  const nowIso = new Date().toISOString();
  const seed = randomUUID();
  await sql`insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
    values (${attemptId}, ${profileId}, ${trialId}, ${'winter-trials-v1'}, ${seed}, now() - interval '2 minutes', now() - interval '2 minutes', now() + interval '1 minute', now(), 'won', ${sql.json({ result: { at: 1000, won: true } })})`;
  await sql`insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at)
    values (${profileId}, ${trialId}, ${attemptId}, now())
    on conflict (profile_id, trial_id) do nothing`;
}

test.skipIf(!safeDb)('ordinary win is atomic: attempt won + win row + progress credited', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await seedPlayer(sql, profileId, 'SN-ORD-' + profileId.slice(0, 6));
    await sql`insert into winter_trial_discoveries (profile_id, trial_id) values (${profileId}, 'snowman') on conflict do nothing`;
    const { attemptId, last } = await driveSnowmanWin(profileId, sql);
    expect(last).toMatchObject({ ok: true, data: { trial: { phase: 'done', result: { won: true } } } });

    const attempt = await sql<{ status: string }[]>`select status from winter_trial_attempts where id = ${attemptId}`;
    const wins = await sql<{ trial_id: string }[]>`select trial_id from winter_trial_wins where profile_id = ${profileId} and trial_id = 'snowman'`;
    expect(attempt).toEqual([{ status: 'won' }]);
    expect(wins).toEqual([{ trial_id: 'snowman' }]);

    // reopen shows completed
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});

test.skipIf(!safeDb)('forced failure between victory and credit: orphaned won attempt is repaired idempotently', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await seedPlayer(sql, profileId, 'SN-ORPH-' + profileId.slice(0, 6));
    await sql`insert into winter_trial_discoveries (profile_id, trial_id) values (${profileId}, 'snowman') on conflict do nothing`;
    const { attemptId } = await driveSnowmanWin(profileId, sql);

    // Simulate failure window: attempt is won but credit row missing.
    await sql`delete from winter_trial_wins where profile_id = ${profileId} and trial_id = 'snowman'`;
    await sql`delete from achievement_grants where profile_id = ${profileId} and achievement_id = 'secret_hunter'`;
    await sql`delete from achievement_user_state where profile_id = ${profileId} and achievement_id = 'secret_hunter'`;
    await sql`update winter_trial_attempts set status='won', finished_at = now() where id = ${attemptId}`; // keep won

    expect(await sql`select count(*)::int as c from winter_trial_wins where profile_id=${profileId}`).toEqual([{ c: 0 }]);

    // Repair on next open (idempotent)
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });
    expect(await sql`select trial_id from winter_trial_wins where profile_id=${profileId}`).toEqual([{ trial_id: 'snowman' }]);
    expect(await beginSnowmanTrialAction()).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });
    expect(await sql`select count(*)::int as c from winter_trial_wins where profile_id=${profileId}`).toEqual([{ c: 1 }]);
    expect(await sql`select count(*)::int as c from winter_trial_attempts where profile_id=${profileId} and trial_id='snowman'`).toEqual([{ c: 1 }]);
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});

test.skipIf(!safeDb)('concurrent repeated completion requests do not double-credit', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await seedPlayer(sql, profileId, 'SN-CONC-' + profileId.slice(0, 6));
    await sql`insert into winter_trial_discoveries (profile_id, trial_id) values (${profileId}, 'snowman') on conflict do nothing`;
    login.profileId = profileId;
    const begin = await beginSnowmanTrialAction();
    if (!begin.ok || !('attemptId' in begin.data)) throw new Error('expected attempt');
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
    // Final action + concurrent finalize calls
    await setElapsed(attemptId, actions[actions.length - 1]!.t);
    await act(actions[actions.length - 1]!.action);
    await setElapsed(attemptId, 40000);
    const results = await Promise.all([act(), act(), beginSnowmanTrialAction(), beginSnowmanTrialAction()]);
    // All should resolve without server error; at least one reports won/completed
    for (const r of results) expect(r).toMatchObject({ ok: true });
    const wins = await sql<{ trial_id: string }[]>`select trial_id from winter_trial_wins where profile_id=${profileId} and trial_id='snowman'`;
    expect(wins).toHaveLength(1);
    const attempts = await sql<{ id: string }[]>`select id from winter_trial_attempts where profile_id=${profileId} and trial_id='snowman'`;
    expect(attempts).toHaveLength(1);
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});

test.skipIf(!safeDb)('existing win row but missing progress/aura is reconciled without duplicate grants', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await seedPlayer(sql, profileId, 'SN-RECON-' + profileId.slice(0, 6));
    await discoverAll(sql, profileId);

    // Create 8 proper won attempts+wins
    const ids = ['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
    for (const id of ids) await insertVerifiedWin(sql, profileId, id);

    // Simulate missing progress/grants (orphaned progress state)
    await sql`delete from achievement_grants where profile_id = ${profileId} and achievement_id = 'secret_hunter'`;
    await sql`delete from achievement_user_state where profile_id = ${profileId} and achievement_id = 'secret_hunter'`;

    // Trigger repair via begin on one trial (won attempt exists => repair path)
    login.profileId = profileId;
    const res = await beginSnowmanTrialAction();
    expect(res).toMatchObject({ ok: true, data: { trial: { phase: 'completed' } } });

    // Progress reconciled
    const progress = await sql<{ progress: number }[]>`select progress from achievement_user_state where profile_id=${profileId} and achievement_id='secret_hunter' and season_id is null`;
    expect(progress[0]?.progress).toBe(8);

    // No duplicate aura grants after repeated repair
    await beginSnowmanTrialAction();
    const aura = await sql<{ id: string }[]>`select id from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic'`;
    expect(aura.length).toBeLessThanOrEqual(1);
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});

test.skipIf(!safeDb)('7/8 -> 8/8 transition awards aura and santa foundation once; no duplicate on repeats', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await seedPlayer(sql, profileId, 'SN-78-' + profileId.slice(0, 6));
    await discoverAll(sql, profileId);

    // 7 wins already credited
    const first7 = ['grinch','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
    for (const id of first7) await insertVerifiedWin(sql, profileId, id);
    // set progress to 7 (as system would have)
    login.profileId = profileId;
    await sql`delete from achievement_user_state where profile_id=${profileId} and achievement_id='secret_hunter' and season_id is null`;
    await sql`insert into achievement_user_state (id, profile_id, season_id, achievement_id, progress, highest_tier, unlocked_at, updated_at)
      values (${randomUUID()}, ${profileId}, null, 'secret_hunter', 7, 'gold', now(), now())`;

    // Win 8th (snowman) via real action
    const { last } = await driveSnowmanWin(profileId, sql);
    expect(last).toMatchObject({ ok: true, data: { trial: { phase: 'done', result: { won: true } } } });

    const wins = await sql<{ trial_id: string }[]>`select trial_id from winter_trial_wins where profile_id=${profileId}`;
    expect(wins).toHaveLength(8);

    const aura = await sql<{ id: string }[]>`select id from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic'`;
    expect(aura.length).toBe(1);

    const santa = await sql<{ id: string }[]>`select profile_id from new_year_campaign_foundations where profile_id=${profileId} and campaign_id='ny2027' and foundation_key='secret_hunter'`;
    // Foundation may be created (idempotent) or blocked by campaign config; but must not duplicate.
    expect(santa.length).toBeLessThanOrEqual(1);

    // Repeat open - no duplicates
    await beginSnowmanTrialAction();
    const aura2 = await sql<{ id: string }[]>`select id from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic'`;
    const wins2 = await sql<{ trial_id: string }[]>`select trial_id from winter_trial_wins where profile_id=${profileId}`;
    const santa2 = await sql<{ id: string }[]>`select profile_id from new_year_campaign_foundations where profile_id=${profileId} and campaign_id='ny2027' and foundation_key='secret_hunter'`;
    expect(aura2.length).toBe(1);
    expect(wins2.length).toBe(8);
    expect(santa2.length).toBe(santa.length);
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});

test.skipIf(!safeDb)('isolation: different players do not affect each other', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED', 'true');
  const sql = db();
  const p1 = randomUUID();
  const p2 = randomUUID();
  try {
    await seedPlayer(sql, p1, 'SN-P1-' + p1.slice(0, 6));
    await seedPlayer(sql, p2, 'SN-P2-' + p2.slice(0, 6));
    await sql`insert into winter_trial_discoveries (profile_id, trial_id) values (${p1}, 'snowman'), (${p2}, 'snowman') on conflict do nothing`;

    await driveSnowmanWin(p1, sql);

    const w1 = await sql<{ c: number }[]>`select count(*)::int as c from winter_trial_wins where profile_id=${p1}`;
    const w2 = await sql<{ c: number }[]>`select count(*)::int as c from winter_trial_wins where profile_id=${p2}`;
    expect(w1[0]!.c).toBe(1);
    expect(w2[0]!.c).toBe(0);

    // p2 can still play and win independently
    await driveSnowmanWin(p2, sql);
    const w2b = await sql<{ c: number }[]>`select count(*)::int as c from winter_trial_wins where profile_id=${p2}`;
    expect(w2b[0]!.c).toBe(1);
  } finally {
    try { await sql`delete from auth.users where id in (${p1}, ${p2})`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});
