import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import postgres from 'postgres';
import {db,closeDb} from '../../lib/db';
import {withRunner} from '../../lib/bonus2/apply/runner';
import {assertRelease} from '../../lib/bonus2/apply/release';
import {runDailyBonus} from '../../lib/bonus2/apply/daily';

async function main(){
 const host='postgresql://postgres@127.0.0.1:55491/';
 const name='footballrace_regression_b13_'+randomUUID().replaceAll('-','');
 const admin=postgres(host+'postgres');
 await admin.unsafe('create database '+name+' template footballrace_regression_b91');
 try {
  Object.assign(process.env,{DATABASE_URL:host+name,BONUS2_ENGINE_MODE:'enabled',BONUS2_PROD_ENABLE_APPROVED:'OWNER_APPROVED_B3_1',
    BONUS2_ACTIVATION_AT:new Date(Date.now()-3600000).toISOString(),BONUS2_ALLOW_BACKGROUND_JOBS:'true',BONUS2_ALLOW_ENGINE_WRITES:'true',
    BONUS2_ALLOW_ACCRUAL_INTEGRATION:'true',BONUS2_UNIFIED_ACCRUAL_ENABLED:'true',SSTATS_ENABLED:'false'});
  const sql=db(),season=randomUUID(),day=randomUUID(),old=randomUUID(),game=randomUUID(),leader=randomUUID(),player=randomUUID();
  assert.equal((await sql`select current_database() as name`)[0]?.name,name);
  for(const file of ['20261224_sstats_limits','20261225_bonus2_release'])
    await sql.unsafe(readFileSync('supabase/migrations/'+file+'.sql','utf8'));
  process.env.RENDER_SERVICE_ID='isolated';
  await sql`insert into bonus2_engine_settings(key,value) values ('b13_release',
    ${sql.json({service:'isolated',mode:'enabled',boundary:process.env.BONUS2_ACTIVATION_AT!})})`;
  await assert.rejects(assertRelease(sql,'enabled',process.env.BONUS2_ACTIVATION_AT!));
  const run=()=>withRunner(sql,async()=>{
    await assertRelease(sql,'enabled',process.env.BONUS2_ACTIVATION_AT!);
    await sql`select pg_sleep(0.1)`;
    return 0;
  });
  const calls=await Promise.all([run(),run()]);
  assert.equal(calls.filter(r=>r===null).length,1);
  await sql`update bonus2_runner set owner=gen_random_uuid(),expires_at=now()-interval '1 second'`;
  assert.equal(await run(),0);
  await sql`insert into bonus2_engine_settings(key,value) values
    ('bonus2_isolated_test_contour','{"marker":"b7_isolated_test_only"}')`;
  await sql`insert into seasons(id,slug,title,starts_on,ends_on,board_seed,route_version,status)
    values(${season},'b13','B13',current_date-7,current_date+7,1,'large-season-v1','active')`;
  for(const id of [leader,player]){
    await sql`insert into auth.users(id) values(${id})`;
    await sql`insert into profiles(id,nickname) values(${id},${'p'+id.slice(0,8)})`;
    await sql`insert into season_players(profile_id,season_id,position,joined_at)
      values(${id},${season},${id===leader?70:5},now()-interval '3 days')`;
  }
  await sql`insert into matchdays(id,season_id,game_date,opens_at,closes_at,status,resolved_at) values
    (${old},${season},current_date-1,now()-interval '2 days',now()-interval '1 day','closed',now()-interval '1 day'),
    (${day},${season},current_date,now()-interval '2 minutes',now()+interval '1 day','live',null)`;
  await sql`insert into matches(id,provider,external_id,league_code,league_title,home_name,away_name,kickoff_utc,status,raw)
    values(${game},'football-data','test','PL','PL','A','B',now(),'FT','{}')`;
  async function answer(md:string,id:string){
    const q=randomUUID();
    await sql`insert into questions(id,matchday_id,match_id,kind,prompt,options,locks_at,status)
      values(${q},${md},${game},'choice','test','[]',now()+interval '1 hour','open')`;
    await sql`insert into answers(question_id,profile_id,choice,is_correct) values(${q},${id},'a',true)`;
    await sql`update questions set status='resolved' where id=${q}`;
    await sql`insert into score_events(profile_id,season_id,kind,points,ref_table,ref_id,created_at)
      values(${id},${season},'prediction_hit',10,'questions',${q},${md===old?new Date(Date.now()-86400000):new Date()})`;
  }
  await answer(old,leader);
  await answer(day,player);
  await sql`update matchdays set status='closed',resolved_at=now(),closes_at=now()-interval '1 minute' where id=${day}`;
  await sql`update score_events set points=40 where profile_id=${leader}`;
  await sql`update season_players set position=60 where profile_id=${player}`;
  process.env.BONUS2_ENGINE_MODE='shadow';
  process.env.BONUS2_UNIFIED_ACCRUAL_ENABLED='false';
  await runDailyBonus('open');
  process.env.BONUS2_ENGINE_MODE='enabled';
  process.env.BONUS2_UNIFIED_ACCRUAL_ENABLED='true';
  await runDailyBonus('open');
  await runDailyBonus('open');
  assert.equal((await sql`select * from catchup_daily_snapshots where game_date<current_date`).length,0);
  const [s]=await sql`select player_position,points_multiplier::float as factor from catchup_daily_snapshots where profile_id=${player}`;
  assert.deepEqual(s,{player_position:5,factor:2});
  await assert.rejects(sql`update catchup_daily_snapshots set player_position=10`,/immutable/);
  assert.equal((await sql`select player_points from catchup_daily_snapshots where profile_id=${leader}`)[0]?.player_points,10);
  process.env.BONUS2_ENGINE_MODE='shadow';
  process.env.BONUS2_UNIFIED_ACCRUAL_ENABLED='false';
  await runDailyBonus('settle');
  assert.equal((await sql`select * from dice`).length,0);
  assert.equal((await sql`select * from score_events`).length,2);
  process.env.BONUS2_ENGINE_MODE='enabled';
  process.env.BONUS2_UNIFIED_ACCRUAL_ENABLED='true';
  await Promise.all([runDailyBonus('settle'),runDailyBonus('settle')]);
  await runDailyBonus('settle');
  const [r]=await sql`select (select sum(points)::int from score_events where profile_id=${player}) total,
   (select count(*)::int from dice where profile_id=${player} and source='catchup') dice,
   (select count(*)::int from dice where profile_id=${leader}) inactive`;
  assert.deepEqual(r,{total:20,dice:3,inactive:0});
  console.log('B13 daily OK',r);
 } finally {
  await closeDb();
  await admin.unsafe('drop database '+name+' with (force)');
  await admin.end();
 }
}
main().catch(e=>{console.error(e.message,e.code,e.stack?.split('\n').slice(-2));process.exitCode=1});
