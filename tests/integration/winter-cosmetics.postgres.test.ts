import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test, vi } from 'vitest';
import postgres from 'postgres';
import {
  WINTER_EQUIPMENT_IDS,
  isWinterEquipmentId,
  winterEquipmentSlot,
  type WinterEquipmentId,
} from '@/lib/game/winter-equipment-contract';
import { WINTER_COSMETIC_KEYS } from '@/lib/game/winter-cosmetics-map';
import { grantWinterCosmeticItem, applyWinterEquipmentIntent, loadWinterCosmeticSnapshot, loadWinterPublicCosmeticsForSeason } from '@/lib/repo/winter-cosmetics';
import { loadChristmasThiefAura, setChristmasThiefAura } from '@/lib/repo/winter-aura';
import { creditVerifiedTrialWin } from '@/lib/repo/winter-trial-progress';
import { getAchievementsStateForProfile, markAchievementUnlocksSeen } from '@/lib/repo/achievements';
import { SECRET_HUNTER_ID, WINTER_TRIAL_IDS, WINTER_TRIAL_VERSION, type WinterTrialId } from '@/lib/game/winter-trials';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

const ORDINARY_IDS = WINTER_EQUIPMENT_IDS.filter((id) => id !== 'christmas-thief') as WinterEquipmentId[];

test.skipIf(!connection)('winter cosmetic ownership/loadout: catalog, grants, equip, conflicts, RLS', async () => {
  assert(connection);
  const target = new URL(connection);
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/footballrace_regression/);

  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('ACHIEVEMENTS_ENABLED', 'true');
  const sql = postgres(connection, { max: 6 });
  const player = randomUUID();
  const other = randomUUID();
  const seasonA = randomUUID();
  const seasonB = randomUUID();

  async function seedAttempt(profileId: string, trialId: WinterTrialId, status: 'won' | 'lost') {
    const id = randomUUID();
    await sql`
      insert into winter_trial_attempts (
        id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state
      )
      values (${id}, ${profileId}, ${trialId}, ${WINTER_TRIAL_VERSION}, 'fixture',
        now() - interval '1 minute', now() - interval '57 seconds', now() + interval '1 minute', now(), ${status}, '{}')
    `;
    return id;
  }

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${player}), (${other})`;
      await tx`
        insert into profiles (id, nickname) values
          (${player}, ${'WC-' + player.slice(0, 8)}),
          (${other}, ${'WC-' + other.slice(0, 8)})
      `;
      await tx`
        insert into seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version)
        values
          (${seasonA}, ${'wc-a-' + seasonA.slice(0, 8)}, 'WC A', 'finished', '2026-01-01', '2026-01-31', 1, 'large-season-v1'),
          (${seasonB}, ${'wc-b-' + seasonB.slice(0, 8)}, 'WC B', 'active', '2026-02-01', '2026-02-28', 2, 'large-season-v1')
      `;
      await tx`
        insert into season_players (season_id, profile_id, position, finished_at, is_active)
        values
          (${seasonA}, ${player}, 5, null, true),
          (${seasonA}, ${other}, 6, null, true),
          (${seasonB}, ${player}, 10, null, true),
          (${seasonB}, ${other}, 11, null, true)
      `;
    });

    // Catalog: 25 unique IDs, slot membership, render-key mapping, exclusive not in ordinary pool.
    assert.equal(WINTER_EQUIPMENT_IDS.length, 25);
    assert.equal(new Set(WINTER_EQUIPMENT_IDS).size, 25);
    assert.equal(ORDINARY_IDS.length, 24);
    assert.ok(!ORDINARY_IDS.includes('christmas-thief' as WinterEquipmentId));
    for (const id of ORDINARY_IDS) {
      assert.ok(isWinterEquipmentId(id));
      assert.ok(['token', 'dice', 'trail', 'aura'].includes(winterEquipmentSlot(id)));
    }
    assert.equal(winterEquipmentSlot('christmas-thief'), 'aura');
    for (const key of WINTER_COSMETIC_KEYS) {
      assert.ok(ORDINARY_IDS.includes(`token-${key}` as WinterEquipmentId));
      assert.ok(ORDINARY_IDS.includes(`trail-${key}` as WinterEquipmentId));
      assert.ok(ORDINARY_IDS.includes(`aura-${key}` as WinterEquipmentId));
    }
    assert.deepEqual(
      ORDINARY_IDS.filter((id) => id.startsWith('dice-')).sort(),
      ['dice-absolute-zero','dice-christmas','dice-emperor','dice-magma','dice-matrix','dice-singularity'],
    );

    // Assets exist for ordinary dice/token models (originals).
    for (const file of ['01.glb','02.glb','03.glb','04.glb','05.glb','06.glb']) {
      assert.ok(fs.existsSync(path.join(process.cwd(), 'public/art/cosmetics/v6/tokens', file)), `missing token ${file}`);
    }
    for (const file of ['01-absolute-zero.glb','02-magma.glb','03-emperor.glb','04-matrix.glb','05-christmas.glb','06-singularity.glb']) {
      assert.ok(fs.existsSync(path.join(process.cwd(), 'public/art/cosmetics/v6/dice', file)), `missing dice ${file}`);
    }

    // Initial snapshot: no ordinary ownership, no exclusive.
    const initial = await loadWinterCosmeticSnapshot(sql, player);
    assert.equal(initial.revision, '1');
    assert.deepEqual(initial.ownedIds, []);
    assert.deepEqual(initial.active, {});

    // Internal grant primitive: idempotent, no dupes.
    const g1 = await sql.begin((tx) => grantWinterCosmeticItem(tx, player, 'token-01', { kind: 'test_fixture', id: 'fixture-1' }));
    assert.equal(g1.granted, true);
    const g2 = await sql.begin((tx) => grantWinterCosmeticItem(tx, player, 'token-01', { kind: 'test_fixture', id: 'fixture-1' }));
    assert.equal(g2.granted, false);
    const g3 = await sql.begin((tx) => grantWinterCosmeticItem(tx, player, 'token-01', { kind: 'test_fixture', id: 'fixture-other' }));
    assert.equal(g3.granted, false); // same owner+item unique
    const countToken1 = await sql`select count(*)::int as count from winter_cosmetic_grants where profile_id = ${player} and item_id = 'token-01'`;
    assert.equal(countToken1[0]?.count, 1);

    // Cannot grant exclusive via ordinary path.
    await assert.rejects(
      sql.begin((tx) => grantWinterCosmeticItem(tx, player, 'christmas-thief', { kind: 'test_fixture', id: 'bad-exclusive' })),
      { code: 'INVALID_INPUT' },
    );

    // Grant all 24 ordinary IDs to player.
    for (const [index, itemId] of ORDINARY_IDS.entries()) {
      await sql.begin((tx) => grantWinterCosmeticItem(tx, player, itemId, { kind: 'test_fixture', id: `fixture-all-${index}-${itemId}` }));
    }
    const afterAllGrants = await loadWinterCosmeticSnapshot(sql, player);
    assert.equal(afterAllGrants.ownedIds.length, 24);
    for (const itemId of ORDINARY_IDS) assert.ok(afterAllGrants.ownedIds.includes(itemId));

    // Permanent ownership across season change: no season-scoped deletion.
    await sql`update seasons set status = 'finished' where id = ${seasonB}`;
    await sql`update seasons set status = 'active' where id = ${seasonA}`;
    const afterSeasonFlip = await loadWinterCosmeticSnapshot(sql, player);
    assert.equal(afterSeasonFlip.ownedIds.length, 24);
    // restore
    await sql`update seasons set status = 'active' where id = ${seasonB}`;
    await sql`update seasons set status = 'finished' where id = ${seasonA}`;

    // Equip/unequip across all slots.
    let snap = await loadWinterCosmeticSnapshot(sql, player);
    for (const itemId of ['token-03', 'dice-matrix', 'trail-05', 'aura-02'] as WinterEquipmentId[]) {
      const slot = winterEquipmentSlot(itemId);
      snap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: snap.revision, slot, op: 'equip', itemId }));
      assert.equal(snap.active[slot], itemId);
    }
    // Unequip
    for (const itemId of ['token-03', 'dice-matrix', 'trail-05', 'aura-02'] as WinterEquipmentId[]) {
      const slot = winterEquipmentSlot(itemId);
      snap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: snap.revision, slot, op: 'unequip', itemId }));
      assert.equal(snap.active[slot] ?? null, null);
    }

    // Invalid/wrong slot/foreign item/locked item.
    await assert.rejects(
      sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: snap.revision, slot: 'dice', op: 'equip', itemId: 'token-01' as WinterEquipmentId })),
      { code: 'INVALID_INPUT' },
    );
    await assert.rejects(
      sql.begin((tx) => applyWinterEquipmentIntent(tx, other, { revision: '1', slot: 'token', op: 'equip', itemId: 'token-01' })),
      { code: 'FORBIDDEN' },
    );
    await assert.rejects(
      sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: snap.revision, slot: 'aura', op: 'equip', itemId: 'christmas-thief' })),
      { code: 'FORBIDDEN' },
    );

    // Stale revision conflict.
    const stale = snap.revision;
    snap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: stale, slot: 'token', op: 'equip', itemId: 'token-01' }));
    await assert.rejects(
      sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: stale, slot: 'dice', op: 'equip', itemId: 'dice-magma' })),
      { code: 'CONFLICT_RETRY' },
    );

    // Independent slots should not overwrite each other (sequential after fresh revision).
    snap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: snap.revision, slot: 'dice', op: 'equip', itemId: 'dice-magma' }));
    assert.equal(snap.active.token, 'token-01');
    assert.equal(snap.active.dice, 'dice-magma');

    // Idempotent equip same item.
    const same = await sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: snap.revision, slot: 'dice', op: 'equip', itemId: 'dice-magma' }));
    assert.equal(same.active.dice, 'dice-magma');

    // Parallel equip of different slots: one may conflict due to revision lock; no silent overwrite.
    const base = await loadWinterCosmeticSnapshot(sql, player);
    const results = await Promise.allSettled([
      sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: base.revision, slot: 'trail', op: 'equip', itemId: 'trail-01' })),
      sql.begin((tx) => applyWinterEquipmentIntent(tx, player, { revision: base.revision, slot: 'aura', op: 'equip', itemId: 'aura-01' })),
    ]);
    const fulfilled = results.filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled');
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    assert.equal(fulfilled.length + rejected.length, 2);
    assert.ok(fulfilled.length >= 1);
    for (const r of rejected) assert.equal((r.reason as any)?.code, 'CONFLICT_RETRY');
    const afterParallel = await loadWinterCosmeticSnapshot(sql, player);
    // No silent overwrite: whichever succeeded is present; the other slot wasn't corrupted.
    if (fulfilled.length === 1) {
      // The successful one is set; the failed one is not.
      const first = fulfilled[0]!;
      const successSlot = first.value.active.trail === 'trail-01' ? 'trail' : 'aura';
      const failedSlot = successSlot === 'trail' ? 'aura' : 'trail';
      assert.equal(afterParallel.active[successSlot], successSlot === 'trail' ? 'trail-01' : 'aura-01');
      // failed slot must not have been set by stale write
      assert.notEqual(afterParallel.active[failedSlot], failedSlot === 'trail' ? 'trail-01' : 'aura-01');
    }

    // Public projection: only render keys, no ownedIds/revision.
    const pub = await loadWinterPublicCosmeticsForSeason(sql, seasonB);
    const pubPlayer = pub.get(player);
    assert.ok(pubPlayer);
    assert.equal(pubPlayer?.token, '01');
    assert.equal(pubPlayer?.dice, '02'); // magma
    // aura/trail may depend on parallel result; ensure no private fields exist
    assert.equal('ownedIds' in (pubPlayer as any), false);
    assert.equal('revision' in (pubPlayer as any), false);

    // Exclusive aura path still works and one-aura invariant holds.
    // Give other player the exclusive aura grant (simulate 8 wins).
    const attempts = await Promise.all(WINTER_TRIAL_IDS.map((id) => seedAttempt(other, id, 'won')));
    for (const [index, attemptId] of attempts.entries()) {
      await sql.begin((tx) => creditVerifiedTrialWin(tx, other, attemptId));
      if (index === 1) {
        const beforeReward = await getAchievementsStateForProfile(other, seasonB, other, sql);
        const diamond = beforeReward.achievements.find(item => item.id === SECRET_HUNTER_ID)?.tiers.find(tier => tier.tier === 'diamond');
        assert.equal(diamond?.earned, false);
        assert.equal(diamond?.reward.note, undefined);
      }
    }
    const afterReward = await getAchievementsStateForProfile(other, seasonB, other, sql);
    assert.equal(afterReward.achievements.find(item => item.id === SECRET_HUNTER_ID)?.tiers.find(tier => tier.tier === 'diamond')?.reward.note, 'Похититель Рождества');
    const publicReward = await getAchievementsStateForProfile(other, seasonB, player, sql);
    assert.ok(!JSON.stringify(publicReward).includes('Похититель Рождества'));
    const aura = await loadChristmasThiefAura(sql, other);
    assert.equal(aura?.equipped, false);
    assert.equal(aura?.reward_scene_pending, true);

    // Equip ordinary aura for other after granting them an ordinary aura.
    await sql.begin((tx) => grantWinterCosmeticItem(tx, other, 'aura-04', { kind: 'test_fixture', id: 'other-aura-04' }));
    let otherSnap = await loadWinterCosmeticSnapshot(sql, other);
    assert.ok(otherSnap.ownedIds.includes('aura-04'));
    assert.ok(otherSnap.ownedIds.includes('christmas-thief'));
    otherSnap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, other, { revision: otherSnap.revision, slot: 'aura', op: 'equip', itemId: 'aura-04' }));
    assert.equal(otherSnap.active.aura, 'aura-04');

    // Equip exclusive aura atomically removes ordinary aura.
    otherSnap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, other, { revision: otherSnap.revision, slot: 'aura', op: 'equip', itemId: 'christmas-thief' }));
    assert.equal(otherSnap.active.aura, 'christmas-thief');
    const auraAfterExclusive = await loadChristmasThiefAura(sql, other);
    assert.equal(auraAfterExclusive?.equipped, true);
    assert.equal(auraAfterExclusive?.reward_scene_pending, true); // pending unchanged

    // Equip ordinary aura atomically removes exclusive.
    otherSnap = await sql.begin((tx) => applyWinterEquipmentIntent(tx, other, { revision: otherSnap.revision, slot: 'aura', op: 'equip', itemId: 'aura-04' }));
    assert.equal(otherSnap.active.aura, 'aura-04');
    const auraAfterOrdinary = await loadChristmasThiefAura(sql, other);
    assert.equal(auraAfterOrdinary?.equipped, false);
    assert.equal(auraAfterOrdinary?.reward_scene_pending, true); // still pending

    // Legacy action equips exclusive and enforces invariant.
    await sql.begin((tx) => setChristmasThiefAura(tx, other, true));
    const afterLegacy = await loadWinterCosmeticSnapshot(sql, other);
    assert.equal(afterLegacy.active.aura, 'christmas-thief');

    // Unequip aura does not revoke ownership and does not change pending/seen.
    const seen = await loadChristmasThiefAura(sql, other);
    await markAchievementUnlocksSeen(other, undefined, sql);
    const afterSeen = await loadChristmasThiefAura(sql, other);
    assert.equal(afterSeen?.reward_scene_pending, false);
    const snapBeforeUnequip = await loadWinterCosmeticSnapshot(sql, other);
    const afterUnequip = await sql.begin((tx) => applyWinterEquipmentIntent(tx, other, { revision: snapBeforeUnequip.revision, slot: 'aura', op: 'unequip', itemId: 'christmas-thief' }));
    assert.equal(afterUnequip.active.aura ?? null, null);
    assert.ok(afterUnequip.ownedIds.includes('christmas-thief'));
    assert.ok(afterUnequip.ownedIds.includes('aura-04'));
    const auraAfterUnequip = await loadChristmasThiefAura(sql, other);
    assert.equal(auraAfterUnequip?.reward_scene_pending, false);
    assert.equal(auraAfterUnequip?.equipped, false);

    // RLS/direct writes: anon/authenticated cannot write to ownership/loadout.
    await assert.rejects(sql.begin(async (tx) => {
      await tx`set local role anon`;
      return tx`insert into winter_cosmetic_grants (profile_id,item_id,slot,source_kind,source_id) values (${player}, 'token-02', 'token', 'test_fixture', 'hack')`;
    }), { code: '42501' });
    await assert.rejects(sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${other}, true)`;
      return tx`update winter_cosmetic_loadout set token_item_id='token-02' where profile_id=${player}`;
    }));

    // No private data leak via direct read for other authenticated user.
    await assert.rejects(sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${other}, true)`;
      return tx`select * from winter_cosmetic_grants where profile_id=${player}`;
    }));
    await assert.rejects(sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${other}, true)`;
      return tx`select * from winter_cosmetic_loadout where profile_id=${player}`;
    }));

  } finally {
    vi.unstubAllEnvs();
    await sql.end();
  }
});

test.skipIf(!connection)('migration 0027 upgrades Stage 01 base and preserves exclusive aura', async () => {
  assert(connection);
  const admin = postgres(connection.replace(/\/footballrace_regression[^?]*/, '/postgres'), { max: 1 });
  const dbName = 'footballrace_regression_stage02_upgrade';
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS ${dbName}`);
    await admin.unsafe(`CREATE DATABASE ${dbName}`);
  } finally {
    await admin.end();
  }

  const sql = postgres(connection.replace(/\/footballrace_regression[^?]*/, `/${dbName}`), { max: 1 });
  try {
    let fixture = fs.readFileSync('tests/integration/supabase-fixture.sql', 'utf8');
    fixture = fixture
      .replace("create role anon nologin;", "-- role anon exists")
      .replace("create role authenticated nologin;", "-- role authenticated exists")
      .replace("create role service_role nologin bypassrls;", "-- role service_role exists");
    await sql.unsafe(fixture);
    const migDir = 'supabase/migrations';
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    // Apply up to 0026
    for (const f of files.filter((f) => f <= '0026_local_frontend_guards.sql')) {
      await sql.unsafe(fs.readFileSync(path.join(migDir, f), 'utf8'));
    }

    // Seed a Stage 01-like exclusive aura owner.
    const profileId = randomUUID();
    const seasonId = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${profileId})`;
      await tx`insert into profiles (id, nickname) values (${profileId}, ${'UP-' + profileId.slice(0, 8)})`;
      await tx`insert into seasons (id, slug, title, status, starts_on, ends_on, board_seed, route_version) values (${seasonId}, ${'up-' + seasonId.slice(0,8)}, 'Up', 'active', '2026-01-01', '2026-12-31', 1, 'large-season-v1')`;
      await tx`insert into season_players (season_id, profile_id, position, finished_at, is_active) values (${seasonId}, ${profileId}, 1, null, true)`;
      await tx`insert into achievement_user_state (id, profile_id, season_id, achievement_id, progress, highest_tier, unlocked_at, updated_at) values (${randomUUID()}, ${profileId}, null, ${SECRET_HUNTER_ID}, 8, 'diamond', now(), now())`;
    });
    const grantId = randomUUID();
    await sql`
      insert into achievement_grants (id, profile_id, season_id, achievement_id, tier, reward_kind, reward_status)
      values (${grantId}, ${profileId}, null, ${SECRET_HUNTER_ID}, 'diamond', 'cosmetic', 'issued')
    `;
    await sql`insert into winter_aura_equipment (profile_id, grant_id) values (${profileId}, ${grantId})`;

    // Apply 0027 (upgrade).
    await sql.unsafe(fs.readFileSync(path.join(migDir, '0027_winter_cosmetic_ownership.sql'), 'utf8'));
    // Idempotent rerun.
    await sql.unsafe(fs.readFileSync(path.join(migDir, '0027_winter_cosmetic_ownership.sql'), 'utf8'));

    const aura = await loadChristmasThiefAura(sql, profileId);
    assert.equal(aura?.equipped, true);
    assert.equal(aura?.grant_id, grantId);
    const snap = await loadWinterCosmeticSnapshot(sql, profileId);
    assert.equal(snap.active.aura, 'christmas-thief');
    assert.ok(snap.ownedIds.includes('christmas-thief'));

    // Legacy unequip still works after upgrade.
    await sql.begin((tx) => setChristmasThiefAura(tx, profileId, false));
    const after = await loadWinterCosmeticSnapshot(sql, profileId);
    assert.equal(after.active.aura ?? null, null);
    assert.ok(after.ownedIds.includes('christmas-thief'));
  } finally {
    await sql.end();
    const admin2 = postgres(connection.replace(/\/footballrace_regression[^?]*/, '/postgres'), { max: 1 });
    try { await admin2.unsafe(`DROP DATABASE IF EXISTS ${dbName}`); } finally { await admin2.end(); }
  }
});
