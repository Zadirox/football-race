
import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import { creditVerifiedTrialWin } from '@/lib/repo/winter-trial-progress';

const connection = process.env.WINTER_CAPITAL_TEST_DB;
const canRun = Boolean(connection);
const local = connection ? new URL(connection) : null;
const safeDb = canRun && local!.hostname === '127.0.0.1' && local!.pathname.startsWith('/footballrace_regression');

test.skipIf(!safeDb)('active Santa campaign: 7/8->8/8 creates exactly one santa gift right/foundation', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_NEW_YEAR_2027_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await sql`insert into public.new_year_campaign_config (campaign_id, enabled) values ('ny2027', true)
      on conflict (campaign_id) do update set enabled = true, updated_at = now()`;
    await sql`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
    await sql`insert into profiles (id, nickname) values (${profileId}, ${'SN-SANTA-' + profileId.slice(0, 6)}) on conflict (id) do nothing`;

    const ids = ['grinch','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
    for (const id of ids) {
      const attemptId = randomUUID();
      const seed = randomUUID();
      await sql`insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
        values (${attemptId}, ${profileId}, ${id}, 'winter-trials-v1', ${seed}, now()-interval '2 minutes', now()-interval '2 minutes', now()+interval '1 minute', now(), 'won', ${sql.json({result:{at:1,won:true}})})`;
      await sql`insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at) values (${profileId}, ${id}, ${attemptId}, now()) on conflict do nothing`;
    }
    // 8th (snowman): won attempt exists, win row not yet inserted (real transition point).
    const snowAttempt = randomUUID();
    const seed = randomUUID();
    await sql`insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
      values (${snowAttempt}, ${profileId}, 'snowman', 'winter-trials-v1', ${seed}, now()-interval '2 minutes', now()-interval '2 minutes', now()+interval '1 minute', now(), 'won', ${sql.json({result:{at:1,won:true}})})`;

    await sql.begin((tx) => creditVerifiedTrialWin(tx, profileId, snowAttempt));

    const wins = await sql<{ c: number }[]>`select count(distinct trial_id)::int as c from winter_trial_wins where profile_id=${profileId}`;
    expect(wins[0]!.c).toBe(8);

    const aura = await sql<{ id: string }[]>`select id from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null`;
    expect(aura.length).toBe(1);

    const santa = await sql<{ chest_id: string | null }[]>`
      select chest_id from public.new_year_campaign_foundations
      where profile_id=${profileId} and campaign_id='ny2027' and foundation_key='secret_hunter'`;
    expect(santa.length).toBe(1);

    const chests = await sql<{ id: string }[]>`select id from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    expect(chests.length).toBe(1);

    // Repeat/idempotent: no duplicates.
    await sql.begin((tx) => creditVerifiedTrialWin(tx, profileId, snowAttempt));
    const aura2 = await sql<{ c: number }[]>`select count(*)::int as c from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null`;
    const santa2 = await sql<{ c: number }[]>`select count(*)::int as c from public.new_year_campaign_foundations where profile_id=${profileId} and campaign_id='ny2027' and foundation_key='secret_hunter'`;
    const chests2 = await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    expect(aura2[0]!.c).toBe(1);
    expect(santa2[0]!.c).toBe(1);
    expect(chests2[0]!.c).toBe(1);
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});

test.skipIf(!safeDb)('HOTFIX 047.8: 8/8 where win row already inserted by 047.6 atomic CTE still awards santa chest (idempotent recovery)', async () => {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_NEW_YEAR_2027_ENABLED', 'true');
  const sql = db();
  const profileId = randomUUID();
  try {
    await sql`insert into public.new_year_campaign_config (campaign_id, enabled) values ('ny2027', true)
      on conflict (campaign_id) do update set enabled = true, updated_at = now()`;
    await sql`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
    await sql`insert into profiles (id, nickname) values (${profileId}, ${'SN-REC-' + profileId.slice(0, 6)}) on conflict (id) do nothing`;

    const ids = ['grinch','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
    for (const id of ids) {
      const attemptId = randomUUID();
      const seed = randomUUID();
      await sql`insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
        values (${attemptId}, ${profileId}, ${id}, 'winter-trials-v1', ${seed}, now()-interval '2 minutes', now()-interval '2 minutes', now()+interval '1 minute', now(), 'won', ${sql.json({result:{at:1,won:true}})})`;
      await sql`insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at) values (${profileId}, ${id}, ${attemptId}, now()) on conflict do nothing`;
    }
    // 8th (snowman): won attempt AND win row already inserted (047.6 CTE did this) but santa was not awarded.
    const snowAttempt = randomUUID();
    const seed = randomUUID();
    await sql`insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
      values (${snowAttempt}, ${profileId}, 'snowman', 'winter-trials-v1', ${seed}, now()-interval '2 minutes', now()-interval '2 minutes', now()+interval '1 minute', now(), 'won', ${sql.json({result:{at:1,won:true}})})`;
    await sql`insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at) values (${profileId}, 'snowman', ${snowAttempt}, now())`;
    // Simulate 047.6 broken state: aura already granted, but no santa foundation/chest.
    await sql`insert into achievement_grants (profile_id, season_id, achievement_id, tier, reward_kind, reward_amount, reward_note, granted_at)
      values (${profileId}, null, 'secret_hunter', 'diamond', 'cosmetic', null, 'Новогодняя аура', now()) on conflict do nothing`;

    await sql.begin((tx) => creditVerifiedTrialWin(tx, profileId, snowAttempt));

    const aura = await sql<{ c: number }[]>`select count(*)::int as c from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null`;
    const santa = await sql<{ chest_id: string | null }[]>`select chest_id from public.new_year_campaign_foundations where profile_id=${profileId} and campaign_id='ny2027' and foundation_key='secret_hunter'`;
    const chests = await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    expect(aura[0]!.c).toBe(1);
    expect(santa.length).toBe(1);
    expect(santa[0]!.chest_id).toBeTruthy();
    expect(chests[0]!.c).toBe(1);

    // Idempotent second pass
    await sql.begin((tx) => creditVerifiedTrialWin(tx, profileId, snowAttempt));
    const aura2 = await sql<{ c: number }[]>`select count(*)::int as c from achievement_grants where profile_id=${profileId} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null`;
    const chests2 = await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    expect(aura2[0]!.c).toBe(1);
    expect(chests2[0]!.c).toBe(1);

    // Already received gift must not be duplicated (foundation+chest already bound).
    const before = await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    await sql.begin((tx) => creditVerifiedTrialWin(tx, profileId, snowAttempt));
    const after = await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    expect(before[0]!.c).toBe(1);
    expect(after[0]!.c).toBe(1);
  } finally {
    try { await sql`delete from auth.users where id = ${profileId}`; } finally { await closeDb(); vi.unstubAllEnvs(); }
  }
});
