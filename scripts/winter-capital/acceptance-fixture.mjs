// Creates a new local identity only. Never resets or edits an existing profile.
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';

const { DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, WINTER_AUTH_TEST_PASSWORD, FOOTBALLRACE_VISUAL_QA } = process.env;
const scenario = process.argv[2];
if (FOOTBALLRACE_VISUAL_QA !== '1' || process.env.NODE_ENV === 'production' || process.env.VERCEL ||
    DATABASE_URL !== 'postgresql://postgres@127.0.0.1:55459/footballrace_real_auth' ||
    SUPABASE_URL !== 'http://127.0.0.1:32290' || !SUPABASE_SERVICE_ROLE_KEY || !(WINTER_AUTH_TEST_PASSWORD?.length >= 12) ||
    !['promotion','cooldown','winter'].includes(scenario)) throw Error('Requires isolated local QA, scenario and synthetic credentials');
const sql = postgres(DATABASE_URL, { max: 1 });
try {
  const [season] = await sql`select id from seasons where slug='winter-real-auth' and status='active' and route_version='large-season-v1'`;
  if (!season) throw Error('Missing synthetic season');
  const tag = randomUUID().slice(0,8);
  const email = 'review-' + tag + '@example.test';
  const client = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.admin.createUser({ email, password: WINTER_AUTH_TEST_PASSWORD, email_confirm: true, role: 'authenticated' });
  if (error || !data.user) throw Error('Cannot create synthetic user');
  const id = data.user.id;
  await sql.begin(async tx => {
    await tx`insert into profiles(id,nickname) values (${id},${'QA ' + tag})`;
    await tx`insert into season_players(season_id,profile_id,position) values (${season.id},${id},${scenario === 'promotion' ? 79 : 91})`;
    await tx`insert into dice(season_id,profile_id,tier,sides,source) select ${season.id},${id},'wood',2,'admin' from generate_series(1,4)`;
    if (scenario === 'promotion') {
      await tx`insert into active_effects(season_id,profile_id,code,charges) values (${season.id},${id},'gazon',2)`;
    } else {
      await tx`insert into season_chapter_entries(season_id,profile_id,chapter) values(${season.id},${id},2)`;
    }
    if (scenario === 'cooldown') {
      await tx`insert into winter_trial_discoveries(profile_id,trial_id) values (${id},'chimneySanta')`;
      await tx`insert into winter_trial_attempts(profile_id,trial_id,rules_version,seed,started_at,play_at,expires_at,finished_at,status,game_state)
        values(${id},'chimneySanta','eight-trials/2.2.0',${tag},now()-interval '4 hours 1 minute 3 seconds',
        now()-interval '4 hours 1 minute',now()-interval '3 hours 59 minutes',now()-interval '3 hours 59 minutes','expired','{}')`;
    }
  });
  console.log(email);
} finally { await sql.end(); }
