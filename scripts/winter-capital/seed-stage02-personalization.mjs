// Additive local-only fixture for Stage 02 personalization browser checks.
// Requires a dedicated local PostgreSQL/Auth stack. No secrets are hardcoded.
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

const client = createClient(authUrl.origin, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const sql = postgres(dbUrl.href, { onnotice: () => {} });
const password = WINTER_AUTH_TEST_PASSWORD;
const people = [
  { email: 'stage02-empty@example.test', nickname: 'Stage02 Empty', own: [], exclusive: false, pos: 83 },
  { email: 'stage02-partial@example.test', nickname: 'Stage02 Partial', own: ['token-01','token-02','dice-magma','trail-01','aura-01'], exclusive: false, pos: 84 },
  { email: 'stage02-ordinary24@example.test', nickname: 'Stage02 Ordinary24', own: ORDINARY, exclusive: false, pos: 85 },
  { email: 'stage02-exclusive@example.test', nickname: 'Stage02 Exclusive', own: [], exclusive: true, pos: 86 },
  { email: 'stage02-all25@example.test', nickname: 'Stage02 All25', own: ORDINARY, exclusive: true, pos: 87 },
  { email: 'stage02-mp1@example.test', nickname: 'Stage02 MP1', own: ['token-01','dice-magma','trail-02','aura-02'], exclusive: false, pos: 90 },
  { email: 'stage02-mp2@example.test', nickname: 'Stage02 MP2', own: ['token-03','dice-matrix','trail-04','aura-04'], exclusive: false, pos: 92 },
  // Backward-compatible aliases kept for earlier Stage 02 report.
  { email: 'stage02-full@example.test', nickname: 'Stage02 Full', own: ORDINARY, exclusive: true, pos: 88 },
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
      const pos = person.pos ?? 85;
      await tx`
        insert into season_players (season_id, profile_id, position, is_active)
        values (${season.id}, ${person.id}, ${pos}, true)
        on conflict (season_id, profile_id) do update set position = excluded.position, is_active = true
      `;
      // Give dice for real rolls.
      await tx`delete from dice where season_id = ${season.id} and profile_id = ${person.id}`;
      await tx`insert into dice (season_id, profile_id, tier, sides, source) values
        (${season.id},${person.id},'wood',2,'admin'),(${season.id},${person.id},'bronze',3,'admin'),
        (${season.id},${person.id},'silver',4,'admin'),(${season.id},${person.id},'gold',6,'admin')`;
      // Ownership grants (idempotent).
      for (const itemId of person.own) {
        const slot = itemId.startsWith('dice-') ? 'dice' : itemId.split('-')[0];
        await tx`
          insert into winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id)
          values (${person.id}, ${itemId}, ${slot}, 'test_fixture', ${'stage02-seed:' + person.email + ':' + itemId})
          on conflict (profile_id, item_id) do nothing
        `;
      }
      await tx`
        insert into winter_cosmetic_loadout (profile_id, revision)
        values (${person.id}, 1)
        on conflict (profile_id) do nothing
      `;
      if (person.exclusive) {
        // Ensure an exclusive grant exists (synthetic test-only) by reusing achievement grant shape.
        const [existing] = await tx`select id from achievement_grants where profile_id=${person.id} and achievement_id='secret_hunter' and tier='diamond' and reward_kind='cosmetic' and season_id is null and reward_status='issued'`;
        let grantId = existing?.id;
        if (!grantId) {
          grantId = randomUUID();
          await tx`
            insert into achievement_grants (id, profile_id, season_id, achievement_id, tier, reward_kind, reward_status)
            values (${grantId}, ${person.id}, null, 'secret_hunter', 'diamond', 'cosmetic', 'issued')
            on conflict do nothing
          `;
        }
        await tx`insert into winter_aura_equipment (profile_id, grant_id) values (${person.id}, ${grantId}) on conflict (profile_id) do update set grant_id = excluded.grant_id`;
        await tx`update winter_cosmetic_loadout set aura_item_id='christmas-thief', updated_at=now() where profile_id=${person.id}`;
      }
    }
  });

  console.log('Seeded synthetic Stage 02 profiles (additive):');
  for (const person of people) console.log(`- ${person.email} / ${person.nickname} / exclusive=${person.exclusive} / items=${person.own.length}`);
} finally {
  await sql.end();
}

