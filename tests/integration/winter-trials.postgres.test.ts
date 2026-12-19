import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test, vi } from 'vitest';
import postgres from 'postgres';
import { SECRET_HUNTER_ID, WINTER_TRIAL_IDS, WINTER_TRIAL_VERSION, type WinterTrialId } from '@/lib/game/winter-trials';
import { creditVerifiedTrialWin } from '@/lib/repo/winter-trial-progress';
import { loadChristmasThiefAura, setChristmasThiefAura } from '@/lib/repo/winter-aura';
import { markAchievementUnlocksSeen } from '@/lib/repo/achievements';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('lifetime trial wins and the exclusive aura commit only once', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('ACHIEVEMENTS_ENABLED', 'true');
  const sql = postgres(connection, { max: 4 });
  const player = randomUUID();
  const other = randomUUID();

  async function seedAttempt(trialId: WinterTrialId, status: 'won' | 'lost') {
    const id = randomUUID();
    await sql`
      insert into winter_trial_attempts (
        id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state
      )
      values (${id}, ${player}, ${trialId}, ${WINTER_TRIAL_VERSION}, 'fixture',
        now() - interval '1 minute', now() - interval '57 seconds', now() + interval '1 minute', now(), ${status}, '{}')
    `;
    return id;
  }

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${player}), (${other})`;
      await tx`
        insert into profiles (id, nickname) values
          (${player}, ${'WT-' + player.slice(0, 8)}),
          (${other}, ${'WT-' + other.slice(0, 8)})
      `;
    });

    const failed = await seedAttempt('grinch', 'lost');
    assert.deepEqual(await sql.begin((tx) => creditVerifiedTrialWin(tx, player, failed)), []);
    const attempts = await Promise.all(WINTER_TRIAL_IDS.map((id) => seedAttempt(id, 'won')));
    const finalAttempt = attempts.at(-1)!;
    assert.deepEqual(await sql.begin((tx) => creditVerifiedTrialWin(tx, other, finalAttempt)), []);

    // 0 -> 1
    await sql.begin((tx) => creditVerifiedTrialWin(tx, player, attempts[0]!));
    const [afterFirst] = await sql`
      select progress, highest_tier from achievement_user_state
       where achievement_id = ${SECRET_HUNTER_ID} and profile_id = ${player}
    `;
    assert.equal(afterFirst?.progress, 1);
    assert.equal(afterFirst.highest_tier, null);
    assert.equal(await loadChristmasThiefAura(sql, player), undefined);

    // 1 -> 2
    await sql.begin((tx) => creditVerifiedTrialWin(tx, player, attempts[1]!));
    const [afterSecond] = await sql`
      select progress, highest_tier from achievement_user_state
       where achievement_id = ${SECRET_HUNTER_ID} and profile_id = ${player}
    `;
    assert.equal(afterSecond?.progress, 2);
    assert.equal(afterSecond.highest_tier, 'bronze');

    for (const id of attempts.slice(2, -1)) {
      await sql.begin((tx) => creditVerifiedTrialWin(tx, player, id));
    }

    await assert.rejects(sql.begin(async (tx) => {
      await creditVerifiedTrialWin(tx, player, finalAttempt);
      throw new Error('forced rollback');
    }), /forced rollback/);
    const [before] = await sql`
      select progress, highest_tier from achievement_user_state
       where achievement_id = ${SECRET_HUNTER_ID} and profile_id = ${player}
    `;
    assert.equal(before?.progress, 7);
    assert.equal(before.highest_tier, 'gold');
    assert.equal(await loadChristmasThiefAura(sql, player), undefined);
    await assert.rejects(sql.begin((tx) => setChristmasThiefAura(tx, player, true)), { code: 'NOT_FOUND' });

    const retries = await Promise.all([
      sql.begin((tx) => creditVerifiedTrialWin(tx, player, finalAttempt)),
      sql.begin((tx) => creditVerifiedTrialWin(tx, player, finalAttempt)),
    ]);
    assert.equal(retries.flat().filter((grant) => grant.tier === 'diamond').length, 1);
    const duplicateWin = await seedAttempt('grinch', 'won');
    assert.deepEqual(await sql.begin((tx) => creditVerifiedTrialWin(tx, player, duplicateWin)), []);
    const [after] = await sql`
      select progress, highest_tier, season_id from achievement_user_state
       where achievement_id = ${SECRET_HUNTER_ID} and profile_id = ${player}
    `;
    assert.equal(after?.progress, 8);
    assert.equal(after.highest_tier, 'diamond');
    assert.equal(after.season_id, null);

    const grants = await sql`
      select tier, reward_kind, season_id from achievement_grants
       where achievement_id = ${SECRET_HUNTER_ID} and profile_id = ${player}
    `;
    assert.equal(grants.length, 4);
    assert.deepEqual(grants.filter(({ reward_kind }) => reward_kind === 'cosmetic'), [
      { tier: 'diamond', reward_kind: 'cosmetic', season_id: null },
    ]);

    // Pending reward scene is formed by unseen diamond grant; grant and scene-view are independent.
    const pendingAura = await loadChristmasThiefAura(sql, player);
    assert.equal(pendingAura?.equipped, false);
    assert.equal(pendingAura?.reward_scene_pending, true);

    await assert.rejects(sql.begin((tx) => setChristmasThiefAura(tx, other, true)), { code: 'NOT_FOUND' });
    assert.equal((await loadChristmasThiefAura(sql, player))?.equipped, false);
    await Promise.all([
      sql.begin((tx) => setChristmasThiefAura(tx, player, true)),
      sql.begin((tx) => setChristmasThiefAura(tx, player, true)),
    ]);
    const equipped = await loadChristmasThiefAura(sql, player);
    assert.equal(equipped?.equipped, true);
    assert.equal((await sql`select grant_id from winter_aura_equipment where profile_id = ${player}`).length, 1);
    await sql.begin((tx) => setChristmasThiefAura(tx, player, false));
    assert.deepEqual(await loadChristmasThiefAura(sql, player), { grant_id: equipped?.grant_id, equipped: false, reward_scene_pending: true });

    // Viewing/mark-seen must not revoke the granted reward; two-tab mark-seen is idempotent.
    await Promise.all([
      markAchievementUnlocksSeen(player, undefined, sql),
      markAchievementUnlocksSeen(player, undefined, sql),
    ]);
    const afterSeen = await loadChristmasThiefAura(sql, player);
    assert.equal(afterSeen?.equipped, false);
    assert.equal(afterSeen?.reward_scene_pending, false);
    assert.equal(afterSeen?.grant_id, equipped?.grant_id);

    // Manual replay is UI-only; server must not re-grant.
    await sql.begin((tx) => setChristmasThiefAura(tx, player, true));
    await sql.begin((tx) => setChristmasThiefAura(tx, player, false));
    const afterManualEquip = await loadChristmasThiefAura(sql, player);
    assert.equal(afterManualEquip?.reward_scene_pending, false);
    const [grantCount] = await sql`
      select count(*)::int as count from achievement_grants
       where achievement_id = ${SECRET_HUNTER_ID} and profile_id = ${player}
    `;
    assert.equal(grantCount?.count, 4);

    await sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${other}, true)`;
      assert.equal((await tx`select trial_id from winter_trial_wins where profile_id = ${player}`).length, 0);
    });
    await assert.rejects(sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${player}, true)`;
      return tx`select seed from winter_trial_attempts where profile_id = ${player}`;
    }), { code: '42501' });
  } finally {
    vi.unstubAllEnvs();
    try {
      await sql`delete from auth.users where id in (${player}, ${other})`;
    } finally {
      await sql.end();
    }
  }
});
