#!/usr/bin/env node
/**
 * B8.3.1 idempotent seed for isolated local stand DB.
 * SAFETY: refuses to run unless DB is localhost:55464/b7_5_stand and DB-side marker matches.
 * Does NOT touch production/SSTATS. No external API calls.
 */
import pg from 'pg';

const CONN = process.env.B831_DB_URL || 'postgresql://postgres@127.0.0.1:55464/b7_5_stand';
const u = new URL(CONN.replace('postgresql://', 'http://'));
const dbName = u.pathname.replace(/^\//, '');
const host = u.hostname;
const port = u.port;
if (host !== '127.0.0.1' || port !== '55464' || dbName !== 'b7_5_stand') {
  console.error('REFUSED: not isolated stand contour', { host, port, dbName });
  process.exit(2);
}

const MARKER_TABLE = '_b831_local_seed_marker';
const MARKER_KEY = 'b831_local_stand_only';
const MARKER_VALUE = 'allow-b831-seed';

const c = new pg.Client({ connectionString: CONN });
await c.connect();
const q = (sql, params=[]) => c.query(sql, params);

function uid(n) { return `b8310000-0000-4000-8000-${String(n).padStart(12,'0')}`; }

try {
  const info = await q('select current_database() db, inet_server_addr()::text addr, inet_server_port() port');
  const row = info.rows[0];
  if (row.db !== 'b7_5_stand') throw new Error('DB mismatch: ' + row.db);
  // DB-side marker
  await q(`create table if not exists ${MARKER_TABLE} (key text primary key, value text not null, db_name text not null, created_at timestamptz not null default now())`);
  const existing = await q(`select key,value,db_name from ${MARKER_TABLE} where key=$1`, [MARKER_KEY]);
  if (existing.rowCount === 0) {
    await q(`insert into ${MARKER_TABLE}(key,value,db_name) values ($1,$2,$3)`, [MARKER_KEY, MARKER_VALUE, row.db]);
  } else if (existing.rows[0].value !== MARKER_VALUE || existing.rows[0].db_name !== 'b7_5_stand') {
    throw new Error('DB-side marker mismatch; refusing to write');
  }
  console.log('Contour+marker OK:', row.db, row.port);

  // Reproducibility (isolated stand only): fix local auth contour so Supabase/PostgREST can read profiles.
  await q("update auth.users set role='authenticated' where aud='authenticated' and (role is null or role='')");
  await q("grant usage on schema public to anon, authenticated, service_role");
  await q("grant all on all tables in schema public to anon, authenticated, service_role");
  await q("grant all on all sequences in schema public to anon, authenticated, service_role");
  console.log('Auth contour grants/roles ensured (local stand only).');

  await q('begin');

  const prof = await q("select id, nickname, role from profiles where id = 'b3fc39ce-7973-443a-adb6-1c0e6d43c0c6' limit 1");
  const prof2 = prof.rowCount ? prof : await q("select id, nickname, role from profiles where role='admin' order by created_at asc limit 1");
  if (prof2.rowCount === 0) throw new Error('No profile found in stand DB');
  const profileId = prof2.rows[0].id;

  const season = await q("select id from seasons order by created_at desc nulls last limit 1");
  let seasonId = season.rows[0]?.id;
  if (!seasonId) {
    const ins = await q("insert into seasons (name,status) values ('B8.3.1 Demo Season','active') returning id").catch(async()=> q("insert into seasons default values returning id"));
    seasonId = ins.rows[0].id;
  }

  // Extra participants (auth.users + profiles + season_players) for ratings (local stand only)
  const participants = [
    { id: uid(101), nick: 'B75 Tester', me: true, email: null },
    { id: uid(102), nick: 'Алексей Орлов', me: false, email: 'b831-demo-2@local.test' },
    { id: uid(103), nick: 'Мария Волкова', me: false, email: 'b831-demo-3@local.test' },
    { id: uid(104), nick: 'Илья Сафонов', me: false, email: 'b831-demo-4@local.test' },
  ];
  for (const p of participants) {
    if (p.me) continue;
    await q(`insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_super_admin)
      values ($1,'authenticated','authenticated',$2,'',now(),now(),now(),'{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,false)
      on conflict (id) do update set email=excluded.email, updated_at=now()`, [p.id, p.email]);
    await q(`insert into profiles (id,nickname,role,created_at) values ($1,$2,'player',now())
      on conflict (id) do update set nickname=excluded.nickname`, [p.id, p.nick]);
  }
  // ensure main profile is active participant
  await q(`update profiles set nickname=coalesce(nickname,'B75 Tester') where id=$1`, [profileId]);

  // season_players
  const spRows = [
    { pid: profileId, pos: 12, active: true },
    { pid: uid(102), pos: 5, active: true },
    { pid: uid(103), pos: 9, active: true },
    { pid: uid(104), pos: 18, active: true },
  ];
  for (const sp of spRows) {
    await q(`insert into season_players (season_id,profile_id,position,is_active,joined_at) values ($1,$2,$3,$4,now())
      on conflict (season_id,profile_id) do update set position=excluded.position, is_active=excluded.is_active`, [seasonId, sp.pid, sp.pos, sp.active]);
  }

  // Score events for points (ratings)
  const scoreEvents = [
    [uid(201), profileId, 120], [uid(202), profileId, 35],
    [uid(203), uid(102), 160], [uid(204), uid(102), 20],
    [uid(205), uid(103), 95],  [uid(206), uid(103), 40],
    [uid(207), uid(104), 70],  [uid(208), uid(104), 10],
  ];
  for (const [id,pid,pts] of scoreEvents) {
    await q(`insert into score_events (id,season_id,profile_id,kind,points,created_at) values ($1,$2,$3,'demo_b831',$4,now())
      on conflict (id) do update set points=excluded.points, kind=excluded.kind`, [id, seasonId, pid, pts]);
  }

  // Matchday
  const matchdayId = uid(301);
  await q(`insert into matchdays (id,season_id,game_date,opens_at,closes_at,status,q_total,resolved_at)
    values ($1,$2,'2026-04-06', now()-interval '2 day', now()-interval '1 day','closed',10, now()-interval '12 hour')
    on conflict (id) do update set status=excluded.status, game_date=excluded.game_date, resolved_at=excluded.resolved_at`, [matchdayId, seasonId]);

  // Matches (FT, with stats)
  const matches = [
    { id:'70000000-0000-0000-0000-000000000001', ext:'mx1', home:'Real Madrid', away:'Manchester City', hs:2, as:1, ko:'2026-04-06T17:00:00Z', league:'Demo UCL (демо)' },
    { id:uid(401), ext:'b831-m2', home:'Arsenal', away:'Liverpool', hs:1, as:1, ko:'2026-04-06T19:00:00Z', league:'Demo UCL (демо)' },
    { id:uid(402), ext:'b831-m3', home:'Bayern Munich', away:'Barcelona', hs:3, as:2, ko:'2026-04-05T18:00:00Z', league:'Demo UCL (демо)' },
    { id:uid(404), ext:'b831-m4', home:'Inter', away:'Milan', hs:2, as:0, ko:'2026-04-04T18:45:00Z', league:'Demo Serie A (демо)' },
    { id:uid(405), ext:'b831-m5', home:'Borussia Dortmund', away:'Bayer Leverkusen', hs:1, as:1, ko:'2026-04-03T16:30:00Z', league:'Demo Bundesliga (демо)' },
  ];
  for (const m of matches) {
    await q(`insert into matches (id,provider,external_id,league_code,league_title,home_name,away_name,kickoff_utc,status,minute,home_score,away_score,ht_home_score,ht_away_score,updated_at,corners_home,corners_away,yellow_cards_home,yellow_cards_away,red_cards_home,red_cards_away,possession_home,possession_away,shots_on_target_home,shots_on_target_away)
      values ($1,'local_demo',$2,'UCL',$10,$3,$4,$5,'FT',90,$6,$7,$8,$9,now(),5,4,2,1,0,0,54,46,6,4)
      on conflict (id) do update set home_name=excluded.home_name, away_name=excluded.away_name, status='FT', home_score=excluded.home_score, away_score=excluded.away_score, kickoff_utc=excluded.kickoff_utc, league_title=excluded.league_title, updated_at=now()`,
      [m.id,m.ext,m.home,m.away,m.ko,m.hs,m.as, Math.max(0,m.hs-1), Math.max(0,m.as-1), m.league || 'Demo UCL (демо)']);
  }

  // Clubs / national teams (minimal)
  const clubs = [
    [uid(501),'Real Madrid','real-madrid'], [uid(502),'Manchester City','manchester-city'],
    [uid(503),'Arsenal','arsenal'], [uid(504),'Liverpool','liverpool'],
    [uid(505),'Bayern Munich','bayern-munich'], [uid(506),'Barcelona','barcelona'],
  ];
  for (const [id,name,slug] of clubs) {
    await q(`insert into clubs (id,name,slug,created_at) values ($1,$2,$3,now()) on conflict (id) do update set name=excluded.name, slug=excluded.slug`, [id,name,slug]);
  }
  const nations = [[uid(601),'France','france'],[uid(602),'England','england'],[uid(603),'Norway','norway'],[uid(604),'Belgium','belgium']];
  for (const [id,name,slug] of nations) {
    await q(`insert into national_teams (id,name,slug,created_at) values ($1,$2,$3,now()) on conflict (id) do update set name=excluded.name, slug=excluded.slug`, [id,name,slug]);
  }

  // Card set (reuse existing national set)
  const setRow = await q("select id from card_sets order by released_at asc limit 1");
  const setId = setRow.rows[0]?.id;
  if (!setId) throw new Error('No card_set found');

  // Football players (domain players table)
  const players = [
    { id:uid(701), name:'Thibaut Courtois', norm:'thibaut courtois' },
    { id:uid(702), name:'Jude Bellingham', norm:'jude bellingham' },
    { id:uid(703), name:'Erling Haaland', norm:'erling haaland' },
    { id:uid(704), name:'Kylian Mbappe', norm:'kylian mbappe' },
    { id:uid(705), name:'Bukayo Saka', norm:'bukayo saka' },
    { id:uid(706), name:'Virgil van Dijk', norm:'virgil van dijk' },
  ];
  for (const pl of players) {
    const ex = await q("select id from players where name_normalized=$1 limit 1", [pl.norm]);
    if (ex.rowCount) { pl.id = ex.rows[0].id; continue; }
    await q(`insert into players (id,name,name_normalized,created_at) values ($1,$2,$3,now())
      on conflict (id) do update set name=excluded.name, name_normalized=excluded.name_normalized`, [pl.id,pl.name,pl.norm]);
  }

  // Cards (different rarities/roles)
  const cards = [
    { id:uid(801), player:players[0], rarity:'epic', role:'GK', club:clubs[0], nat:nations[4-4], rating:89, pos:'GK', pts:30 },
    { id:uid(802), player:players[1], rarity:'legend', role:'MID', club:clubs[0], nat:nations[1], rating:92, pos:'CM', pts:40 },
    { id:uid(803), player:players[2], rarity:'legend', role:'FWD', club:clubs[1], nat:nations[2], rating:93, pos:'ST', pts:40 },
    { id:uid(804), player:players[3], rarity:'epic', role:'FWD', club:clubs[0], nat:nations[0], rating:91, pos:'ST', pts:30 },
    { id:uid(805), player:players[4], rarity:'rare', role:'MID', club:clubs[2], nat:nations[1], rating:87, pos:'RW', pts:20 },
    { id:uid(806), player:players[5], rarity:'rare', role:'DEF', club:clubs[3], nat:nations[1], rating:88, pos:'CB', pts:20 },
  ];
  for (const card of cards) {
    await q(`insert into cards (id,set_id,player_id,player_name,rarity,role_group,position,rating,club_id,club_name,national_team_id,nationality,photo_url,trigger_action,points_on_trigger)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'goal_or_assist', $14)
      on conflict (id) do update set player_name=excluded.player_name, rarity=excluded.rarity, role_group=excluded.role_group, rating=excluded.rating, club_name=excluded.club_name`,
      [card.id,setId,card.player.id,card.player.name,card.rarity,card.role,card.pos,card.rating,card.club[0],card.club[1],card.nat[0],card.nat[1], null, card.pts]);
  }

  // Repair ownership if previous run attached to wrong profile
  await q("update card_instances set owner_id=$1 where id::text like 'b8310000-0000-4000-8000-0000000009%' and owner_id <> $1", [profileId]);
  await q("update lineup_slots set profile_id=$1 where id::text like 'b8310000-0000-4000-8000-0000000010%' and profile_id <> $1", [profileId]);
  await q("update lineup_card_results set profile_id=$1 where id::text like 'b8310000-0000-4000-8000-0000000011%' and profile_id <> $1", [profileId]);
  await q("update player_performance_evaluations set profile_id=$1 where id::text like 'b8310000-0000-4000-8000-0000000012%' and profile_id <> $1", [profileId]);
  await q("update score_events set profile_id=$1 where id in ('b8310000-0000-4000-8000-000000000201','b8310000-0000-4000-8000-000000000202') and profile_id <> $1", [profileId]);

  // Card instances (collection for main profile)
  const instances = [
    { id:uid(901), card:uid(801) },
    { id:uid(902), card:uid(802) },
    { id:uid(903), card:uid(803) },
    { id:uid(904), card:uid(804) },
    { id:uid(905), card:uid(805) },
    { id:uid(906), card:uid(806) },
  ];
  for (const inst of instances) {
    await q(`insert into card_instances (id,card_id,owner_id,season_id,obtained_from,is_locked,created_at)
      values ($1,$2,$3,$4,'seed_b831',false,now()-interval '1 day')
      on conflict (id) do update set owner_id=excluded.owner_id, card_id=excluded.card_id`, [inst.id, inst.card, profileId, seasonId]);
  }

  await q('commit');
  console.log('BASE SEED COMMITTED');

  // lineup/results/evals in separate transaction
  try {
    await q('begin');
    const slots = [
      { id:uid(1001), slot:'GK',  cardInstance:uid(901) },
      { id:uid(1002), slot:'OF1', cardInstance:uid(902) },
      { id:uid(1003), slot:'OF2', cardInstance:uid(903) },
    ];
    for (const sl of slots) {
      await q(`insert into lineup_slots (id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot,created_at,updated_at)
        values ($1,$2,$3,$4,$5,$6,$7,now()-interval '1 day',now()-interval '1 day')
        on conflict (id) do update set card_instance_id=excluded.card_instance_id, match_id=excluded.match_id, matchday_id=excluded.matchday_id, updated_at=now()`,
        [sl.id, seasonId, matchdayId, matches[0].id, profileId, sl.cardInstance, sl.slot]);
    }
    const results = [
      { id:uid(1101), slot:uid(1001), inst:uid(901), rarity:'epic', points:30 },
      { id:uid(1102), slot:uid(1002), inst:uid(902), rarity:'legend', points:60 },
      { id:uid(1103), slot:uid(1003), inst:uid(903), rarity:'legend', points:80 },
    ];
    for (const r of results) {
      await q(`insert into lineup_card_results (id,lineup_slot_id,profile_id,match_id,card_instance_id,rarity,points,awarded,method,reason,created_at,awarded_at)
        values ($1,$2,$3,$4,$5,$6,$7,true,'manual','demo confirmed accrual',now()-interval '12 hour',now()-interval '12 hour')
        on conflict (id) do update set points=excluded.points, awarded=true, method=excluded.method, reason=excluded.reason, awarded_at=excluded.awarded_at`,
        [r.id,r.slot,profileId,matches[0].id,r.inst,r.rarity,r.points]);
    }
    const evals = [
      { id:uid(1201), slot:uid(1001), inst:uid(901), rarity:'epic', pos:'GK', pm:1.0, award:30, pts:30 },
      { id:uid(1202), slot:uid(1002), inst:uid(902), rarity:'legend', pos:'MID', pm:1.5, award:60, pts:40 },
      { id:uid(1203), slot:uid(1003), inst:uid(903), rarity:'legend', pos:'FWD', pm:2.0, award:80, pts:40 },
    ];
    for (const e of evals) {
      const lvl = e.pm>=2?'x2':(e.pm>=1.5?'x1_5':'x1');
      await q(`insert into player_performance_evaluations (
        id,season_id,match_id,matchday_id,lineup_slot_id,profile_id,card_instance_id,card_rarity,position_group,
        provider,provider_player_id,provider_match_id,snapshot_id,rule_version,status,participated,base_eligible_proven,
        max_proven_level,provisional_level,finalizable_now,possible_higher_blocked_by_unknown,blocked_levels,unknown_reasons,
        matched_criteria,level_evals,source_stats,base_points,proven_multiplier,provisional_multiplier,proven_points,provisional_points,
        awarded_points,topup_points,engine_mode,manual_review_reason,first_evaluated_at,last_evaluated_at,finalized_at,next_recheck_at,recheck_attempt,evaluation_hash,created_at,updated_at
      ) values (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,
        'local_demo',$10,$11,null,'b831_demo_v1','resolved',true,true,
        $12,$12,true,false,'[]'::jsonb,'[]'::jsonb,
        '[]'::jsonb,'[]'::jsonb,$13::jsonb,$14,$15,$15,$16,$16,
        $16,0,'dry_run','',now()-interval '1 day',now()-interval '12 hour',now()-interval '12 hour',null,0,$17,now()-interval '1 day',now()-interval '12 hour'
      ) on conflict (id) do update set awarded_points=excluded.awarded_points, proven_multiplier=excluded.proven_multiplier, finalizable_now=true, status='resolved', finalized_at=excluded.finalized_at, updated_at=now()`,
      [e.id, seasonId, matches[0].id, matchdayId, e.slot, profileId, e.inst, e.rarity, e.pos,
       `demo-player-${e.id.slice(-4)}`, `demo-match-0001`,
       lvl, JSON.stringify({rating:7.8,minutes:90,goals:e.pm>=2?1:0}), e.pts, e.pm, e.award, `hash-${e.id}`]);
    }
    await q('commit');
    // Link matches to matchday (idempotent) so snapshot loader returns them
  for (const mid of matches.map(m=>m.id)) {
    await q(`insert into matchday_matches(matchday_id,match_id,in_scope) values($1,$2,true) on conflict do nothing`, [matchdayId, mid]);
  }
  console.log('LINEUP/EVAL SEED OK');
  } catch (e2) {
    await q('rollback');
    console.error('LINEUP/EVAL SEED SKIPPED:', e2.message);
  }

  console.log('SEED OK (idempotent). profile=', profileId, 'season=', seasonId);
} catch (e) {
  await q('rollback');
  console.error('SEED FAILED:', e.message);
  console.error(e.stack);
  process.exit(1);
} finally {
  await c.end();
}