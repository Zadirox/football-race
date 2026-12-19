// Additive local-only acceptance fixtures for Stage 02 owner acceptance.
// Requires dedicated local PostgreSQL/Auth stack. No secrets are hardcoded.
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';

const { WINTER_AUTH_TEST_DB, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, WINTER_AUTH_TEST_PASSWORD } = process.env;
const dbUrl = new URL(WINTER_AUTH_TEST_DB ?? 'about:blank');
const authUrl = new URL(SUPABASE_URL ?? 'about:blank');
if (dbUrl.hostname !== '127.0.0.1' || authUrl.hostname !== '127.0.0.1' || authUrl.protocol !== 'http:') {
  throw new Error('Use a dedicated loopback Supabase and PostgreSQL stack.');
}
if (!SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_ANON_KEY || !WINTER_AUTH_TEST_PASSWORD || WINTER_AUTH_TEST_PASSWORD.length < 12) {
  throw new Error('Provide local test keys and a synthetic password of at least 12 characters.');
}

const ORDINARY = [
  'token-01','token-02','token-03','token-04','token-05','token-06',
  'dice-absolute-zero','dice-magma','dice-emperor','dice-matrix','dice-christmas','dice-singularity',
  'trail-01','trail-02','trail-03','trail-04','trail-05','trail-06',
  'aura-01','aura-02','aura-03','aura-04','aura-05','aura-06',
];
const TRIALS = ['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'];
const TRIALS_NO_SANTA = TRIALS.filter((t) => t !== 'chimneySanta');

const client = createClient(authUrl.origin, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const sql = postgres(dbUrl.href, { onnotice: () => {} });
const password = WINTER_AUTH_TEST_PASSWORD;

const people = [
  { email: 'stage02acc-allcosmetics@example.test', nickname: 'Stage02AccAllCosm', own: ORDINARY, exclusive: true, pos: 101, wins: [], seen: false },
  { email: 'stage02acc-trials0@example.test',      nickname: 'Stage02AccT0', own: [], exclusive: false, pos: 102, wins: [], seen: false },
  { email: 'stage02acc-trials1@example.test',      nickname: 'Stage02AccT1', own: [], exclusive: false, pos: 103, wins: ['grinch'], seen: false },
  { email: 'stage02acc-trials7@example.test',      nickname: 'Stage02AccT7', own: [], exclusive: false, pos: 104, wins: TRIALS_NO_SANTA, seen: false },
  { email: 'stage02acc-trials8-seen@example.test', nickname: 'Stage02AccT8Seen', own: [], exclusive: true, pos: 105, wins: TRIALS, seen: true },
  { email: 'stage02acc-trials8-pending@example.test', nickname: 'Stage02AccT8Pend', own: [], exclusive: true, pos: 106, wins: TRIALS, seen: false },
];

try {
  for (const person of people) {
    let userId;
    const { data: list } = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const existing = list?.users?.find((u) => u.email === person.email);
    if (existing) {
      userId = existing.id;
    } else {
      const { data, error } = await client.auth.admin.createUser({ email: person.email, password, email_confirm: true, role: 'authenticated' });
      if (error || !data.user) throw new Error('Local Auth admin failed: ' + error?.message);
      userId = data.user.id;
    }
    person.id = userId;
  }

  const [season] = await sql`select id from seasons where status = 'active' order by starts_on desc limit 1`;
  if (!season) throw new Error('No active season found.');

  await sql.begin(async (tx) => {
    for (const person of people) {
      await tx`insert into profiles (id, nickname) values (${person.id}, ${person.nickname}) on conflict (id) do update set nickname = excluded.nickname`;
      await tx`
        insert into season_players (season_id, profile_id, position, is_active)
        values (${season.id}, ${person.id}, ${person.pos}, true)
        on conflict (season_id, profile_id) do update set position = excluded.position, is_active = true
      `;

      // Real dice throws: give full tiers for checks.
      await tx`delete from dice where season_id = ${season.id} and profile_id = ${person.id}`;
      await tx`insert into dice (season_id, profile_id, tier, sides, source) values
        (${season.id},${person.id},'wood',2,'admin'),(${season.id},${person.id},'wood',2,'admin'),
        (${season.id},${person.id},'bronze',3,'admin'),(${season.id},${person.id},'bronze',3,'admin'),
        (${season.id},${person.id},'silver',4,'admin'),(${season.id},${person.id},'silver',4,'admin'),
        (${season.id},${person.id},'gold',6,'admin'),(${season.id},${person.id},'gold',6,'admin')`;

      // Cosmetic grants (ordinary). Additive.
      for (const itemId of person.own) {
        const slot = itemId.startsWith('dice-') ? 'dice' : itemId.split('-')[0];
        await tx`
          insert into winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id)
          values (${person.id}, ${itemId}, ${slot}, 'test_fixture', ${'stage02acc:' + person.email + ':' + itemId})
          on conflict (profile_id, item_id) do nothing
        `;
      }
      await tx`
        insert into winter_cosmetic_loadout (profile_id, revision)
        values (${person.id}, 1)
        on conflict (profile_id) do nothing
      `;

      // Trials: ensure no active attempts / no cooldown by removing attempts for this synthetic profile.
      await tx`delete from winter_trial_wins where profile_id=${person.id}`;
      await tx`delete from winter_trial_attempts where profile_id=${person.id}`;
      await tx`delete from winter_trial_discoveries where profile_id=${person.id}`;

      for (const trialId of person.wins) {
        const attemptId = randomUUID();
        const started = new Date(Date.now() - 60*60*1000).toISOString();
        const playAt = new Date(Date.now() - 59*60*1000).toISOString();
        const finished = new Date(Date.now() - 58*60*1000).toISOString();
        const expires = new Date(Date.now() - 57*60*1000).toISOString();
        await tx`
          insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
          values (${attemptId}, ${person.id}, ${trialId}, 'eight-trials/2.2.0', ${'seed-'+trialId}, ${started}, ${playAt}, ${expires}, ${finished}, 'won', '{}')
          on conflict (id) do nothing
        `;
        await tx`
          insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at)
          values (${person.id}, ${trialId}, ${attemptId}, ${finished})
          on conflict (profile_id, trial_id) do nothing
        `;
        await tx`
          insert into winter_trial_discoveries (profile_id, trial_id, discovered_at)
          values (${person.id}, ${trialId}, ${finished})
          on conflict (profile_id, trial_id) do nothing
        `;
      }

      // Achievement state/grant for 8/8.
      await tx`
        insert into achievement_user_state (id, profile_id, season_id, achievement_id, progress, highest_tier, unlocked_at, updated_at)
        values (${randomUUID()}, ${person.id}, null, 'secret_hunter', ${person.wins.length}, ${person.wins.length===8 ? 'diamond' : person.wins.length>=7 ? 'gold' : person.wins.length>=4 ? 'silver' : person.wins.length>=2 ? 'bronze' : null}, ${person.wins.length>=2 ? new Date().toISOString() : null}, now())
        on conflict (profile_id, achievement_id, COALESCE(season_id, '00000000-0000-0000-0000-000000000000'::uuid))
        do update set progress=excluded.progress, highest_tier=excluded.highest_tier, unlocked_at=excluded.unlocked_at, updated_at=now()
      `;

      if (person.wins.length === 8) {
        const [existing] = await tx`select id from achievement_grants where profile_id=${person.id} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null`;
        let grantId = existing?.id;
        if (!grantId) {
          grantId = randomUUID();
          await tx`
            insert into achievement_grants (id, profile_id, season_id, achievement_id, tier, reward_kind, reward_status)
            values (${grantId}, ${person.id}, null, 'secret_hunter', 'diamond', 'cosmetic', 'issued')
          `;
        }
        if (person.seen) {
          await tx`insert into achievement_unlock_seen (grant_id, profile_id, seen_at) values (${grantId}, ${person.id}, now()) on conflict (grant_id, profile_id) do nothing`;
        } else {
          await tx`delete from achievement_unlock_seen where grant_id=${grantId} and profile_id=${person.id}`;
        }
        // exclusive aura ownership for 8/8 accounts
        await tx`insert into winter_aura_equipment (profile_id, grant_id) values (${person.id}, ${grantId}) on conflict (profile_id) do update set grant_id=excluded.grant_id`;
        await tx`update winter_cosmetic_loadout set aura_item_id='christmas-thief', updated_at=now() where profile_id=${person.id}`;
        // also add exclusive to cosmetic grants if schema expects
        await tx`
          insert into winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id)
          values (${person.id}, 'aura-06', 'aura', 'test_fixture', ${'stage02acc:' + person.email + ':aura-06'})
          on conflict (profile_id, item_id) do nothing
        `;
      } else if (person.exclusive) {
        const [existing] = await tx`select id from achievement_grants where profile_id=${person.id} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null`;
        let grantId = existing?.id;
        if (!grantId) {
          grantId = randomUUID();
          await tx`insert into achievement_grants (id, profile_id, season_id, achievement_id, tier, reward_kind, reward_status) values (${grantId}, ${person.id}, null, 'secret_hunter', 'diamond', 'cosmetic', 'issued') on conflict do nothing`;
        }
        await tx`insert into winter_aura_equipment (profile_id, grant_id) values (${person.id}, ${grantId}) on conflict (profile_id) do update set grant_id=excluded.grant_id`;
        await tx`update winter_cosmetic_loadout set aura_item_id='christmas-thief', updated_at=now() where profile_id=${person.id}`;
      }
    }
  });

  console.log('Seeded synthetic Stage 02 acceptance accounts (additive):');
  for (const person of people) console.log(`- ${person.email} | ${person.nickname} | wins=${person.wins.length} | seen=${person.seen} | items=${person.own.length}`);
} finally {
  await sql.end();
}

