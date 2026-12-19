// Only for a fresh, dedicated local Supabase test stack.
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
const url = authUrl.origin;
const client = createClient(url, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const sql = postgres(dbUrl.href, { onnotice: () => {} });
const people = [
  { email: 'winter-alpha@example.test', nickname: 'Зимняя проверка А' },
  { email: 'winter-beta@example.test', nickname: 'Зимняя проверка Б' },
];
const password = WINTER_AUTH_TEST_PASSWORD;
const season = randomUUID();
const day = randomUUID();
try {
  const [state] = await sql`select (select count(*) from auth.users)::int as users,
    (select count(*) from seasons)::int as seasons`;
  if (state.users || state.seasons) throw new Error('The seed requires a fresh DB with zero accounts and seasons.');
  for (const person of people) {
    const { data, error } = await client.auth.admin.createUser({ email: person.email, password, email_confirm: true, role: 'authenticated' });
    if (error || !data.user) throw new Error('Local Auth admin failed: ' + error?.message);
    person.id = data.user.id;
  }
  await sql.begin(async (tx) => {
    await tx`insert into seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status) values
      (${season}, 'winter-real-auth', 'Проверка настоящих сессий', current_date - 1, current_date + 1, 1, 'large-season-v1', 'active')`;
    await tx`insert into matchdays (id, season_id, game_date, opens_at, closes_at) values
      (${day}, ${season}, current_date, now() - interval '1 hour', now() + interval '10 hours')`;
    await tx`insert into cells (season_id, idx, kind) select ${season}, i,
      case when i = 1 then 'start' when i = 80 then 'finish' else 'plain' end from generate_series(1,80) i`;
    for (const person of people) {
      await tx`insert into profiles (id, nickname) values (${person.id}, ${person.nickname})`;
      await tx`insert into season_players (season_id, profile_id, position) values (${season},${person.id},79)`;
      await tx`insert into active_effects (season_id, profile_id, code, charges)
        values (${season},${person.id}, 'gazon', 2)`;
      await tx`insert into dice (season_id, profile_id, tier, sides, source) values
        (${season},${person.id},'wood',2,'admin'),(${season},${person.id},'wood',2,'admin'),
        (${season},${person.id},'gold',6,'admin'),(${season},${person.id},'gold',6,'admin')`;
    }
  });
  for (const person of people) {
    const auth = createClient(url, SUPABASE_ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const signIn = await auth.auth.signInWithPassword({ email: person.email, password });
    if (!signIn.data.session || signIn.data.user?.id !== person.id) throw new Error('Local Auth password sign-in failed: ' + signIn.error?.message);
    const profile = await auth.from('profiles').select('nickname').eq('id', person.id).single();
    if (profile.data?.nickname !== person.nickname) throw new Error('PostgREST profile lookup failed: ' + profile.error?.message);
  }
  console.log('Created two synthetic Auth identities; issued and verified two distinct real password sessions through Auth and PostgREST.');
} finally { await sql.end(); }
