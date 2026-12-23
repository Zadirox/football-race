import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import postgres from 'postgres';
import { db, closeDb } from '../../lib/db';
import { awardManualLineupBonus } from '../../lib/repo/admin-tools';
import { advanceMatchdays } from '../../lib/repo/sync';
import { getMyLineup } from '../../lib/repo/lineups';
import { listCardBonusReportsForProfile } from '../../lib/repo/card-bonus-reports';

async function test() {
  const local='postgresql://postgres@127.0.0.1:55491/';
  const name='footballrace_regression_b96_'+process.pid;
  const admin=postgres(local+'postgres');
  const profile=randomUUID(),season=randomUUID(),day=randomUUID(),match=randomUUID(),slot=randomUUID(),
    instance=randomUUID(),card=randomUUID(),club=randomUUID(),set=randomUUID(),snap=randomUUID();
  let calls=0, goals:number|null=null, wrong=false;
  const server=createServer((req,res)=>{
    assert.equal(req.url,'/Ls/GameLineups?id=mock96');
    assert(!req.headers.apikey);
    calls++;
    const player={playerId:'ls96',playerName:'Local',position:'Forward',statistics:goals===null?null:
      {minutesPlayed:90,goals,assists:0,rating:6.1,shotsOnTarget:2,dribblesWon:0}};
    res.end(JSON.stringify({status:'OK',data:{lineups:[
      {gameId:'mock96',teamId:'home',side:1,players:wrong?[]:[player]},
      {gameId:'mock96',teamId:'away',side:2,players:wrong?[player]:[]}]}}));
  });
  await admin.unsafe('create database '+name+' template footballrace_regression_b91');
  try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const address=server.address();
    assert(address && typeof address!=='string');
    Object.assign(process.env,{DATABASE_URL:local+name,BONUS2_LOCAL_MOCK:'http://127.0.0.1:'+address.port,
      SSTATS_ENABLED:'false',BONUS2_ENGINE_MODE:'enabled',BONUS2_PROD_ENABLE_APPROVED:'OWNER_APPROVED_B3_1',
      BONUS2_ACTIVATION_AT:'2026-01-01T00:00:00Z',BONUS2_ALLOW_BACKGROUND_JOBS:'true',BONUS2_ALLOW_API_REQUESTS:'true',
      BONUS2_ALLOW_ENGINE_WRITES:'true',BONUS2_ALLOW_ACCRUAL_INTEGRATION:'true',BONUS2_UNIFIED_ACCRUAL_ENABLED:'false',
      ACHIEVEMENTS_ENABLED:'true',BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED:'true'});
    const sql=db();
    assert.equal((await sql`select current_database() as name`)[0]?.name,name);
    await sql`insert into auth.users(id) values(${profile})`;
    await sql`insert into profiles(id,nickname) values(${profile},'Test96')`;
    await sql`insert into seasons(id,slug,title,starts_on,ends_on,board_seed,route_version,status)
      values(${season},'test96','Test','2026-10-01','2026-10-30',1,'large-season-v1','active')`;
    await sql`insert into matchdays(id,season_id,game_date,opens_at,closes_at,status,resolved_at)
      values(${day},${season},'2026-10-15','2026-10-14','2026-10-16','closed',now())`;
    await sql`insert into matches(id,provider,external_id,league_code,league_title,home_name,away_name,kickoff_utc,status,raw)
      values(${match},'sstats','96','UCL','UCL','Home','Away','2026-10-15T12:00Z','FT',
      '{"id":96,"statusName":"Finished","flashId":"mock96","homeTeam":{"id":1,"flashId":"home"},"awayTeam":{"id":2,"flashId":"away"}}')`;
    await sql`insert into matchday_matches(matchday_id,match_id,canonical_key) values(${day},${match},'test96')`;
    await sql`insert into clubs(id,name,slug) values(${club},'Home','home')`;
    await sql`insert into card_sets(id,kind,title) values(${set},'club','Local')`;
    await sql`insert into cards(id,set_id,player_name,player_slug,club_id,role_group,rarity,trigger_action,points_on_trigger)
      values(${card},${set},'Local','local',${club},'FWD','legend','goal',50)`;
    await sql`insert into card_instances(id,card_id,owner_id,season_id,obtained_from) values(${instance},${card},${profile},${season},'admin')`;
    await sql`insert into lineup_slots(id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot)
      values(${slot},${season},${day},${match},${profile},${instance},'OF2')`;
    await sql`insert into catchup_daily_snapshots(id,season_id,profile_id,game_date,anchor_top3_avg_points,
      anchor_top3_avg_position,anchor_active_count,player_points,player_position,points_gap_ratio,distance_gap_ratio,
      points_multiplier,distance_reward_tier,rules_version,engine_mode,source,payload)
      values(${snap},${season},${profile},'2026-10-15',100,1,3,50,50,0.5,0.5,1.25,'none','b4_catchup_points_v1','enabled','b96','{}')`;
    for (const p of ['sa','ls']) await sql`insert into player_provider_identities(internal_player_key,canonical_player_key,
      internal_kind,card_player_name,card_team_key,card_team_name,role_group,provider,provider_player_id,provider_birth_date,
      provider_team_id,match_method,match_confidence,status)
      values('club:home:local','club:home:local','club','Local','home','Home','FWD',${'sstats_'+p},${p+'96'},
      '2000-01-01',${p==='sa'?'1':null},'manual',100,'candidate')`;
    const tick=async()=>{const r=await advanceMatchdays();assert(r.ok,r.errors.join(','))};
    const expire=async()=>{
      await sql`update sstats_flights set expires=0`;
      rmSync(join(tmpdir(),'fr-b96',name),{recursive:true,force:true});
      await sql`update player_performance_evaluations set next_recheck_at=now() where lineup_slot_id=${slot}`;
    };
    await tick();
    process.env.BONUS2_UNIFIED_ACCRUAL_ENABLED='true';
    await tick();
    assert.equal(calls,0);
    await sql`update player_provider_identities set status='confirmed' where internal_player_key='club:home:local'`;
    for (wrong of [false,true]) {
      await expire();
      assert.deepEqual((await advanceMatchdays()).errors,['stats:'+slot]);
      assert.equal((await sql`select id from player_performance_evaluations where lineup_slot_id=${slot}`).length,0);
      goals=0;
    }
    wrong=false;
    await expire();
    await tick();
    const lineup=async()=> (await getMyLineup(match,profile,season,sql)).find(x=>x.slot==='OF2');
    const first=await lineup();
    assert(first?.bonusAwarded && first.bonusAwardedAt && first.bonusEventId && first.performanceMultiplier===1);
    await tick();
    assert.equal(calls,3);
    goals=2;
    await expire();
    await tick();
    const final=await lineup();
    assert(final?.bonusPoints===125 && final.performanceMultiplier===2 && final.compensationMultiplier===1.25);
    assert.equal(first.bonusEventId,final.bonusEventId);
    await expire();
    await tick();
    const history=(await listCardBonusReportsForProfile(profile,season,sql)).flatMap(r=>r.items);
    assert.equal(history.length,1);
    assert.equal(history[0]?.points,125);
    const [result]=await sql`select a.snapshot_id,a.total_points,
      (select sum(points)::int from score_events where ref_id in (${slot},a.id)) as points,
      (select count(*)::int from performance_award_corrections where lineup_slot_id=${slot}) as corrections,
      (select count(*)::int from achievement_grants where profile_id=${profile} and achievement_id in ('form_spark','match_of_life')) as grants
      from catchup_points_awards a where a.profile_id=${profile}`;
    assert.deepEqual(result,{snapshot_id:snap,total_points:125,points:125,corrections:1,grants:2});
    await assert.rejects(awardManualLineupBonus(profile,{lineupSlotId:slot,triggered:true}),/Mutual exclusion/);
    goals=0;
    for (let i=0;i<2;i++) {
      await expire();
      assert.deepEqual((await advanceMatchdays()).errors,['review:'+slot]);
    }
    const pending=await sql`select id from performance_award_corrections
      where lineup_slot_id=${slot} and status='pending_approval' and action='manual_debit'`;
    assert.equal(pending.length,1);
    assert.equal((await lineup())?.bonusPoints,125);
    process.env.BONUS2_UNIFIED_ACCRUAL_ENABLED='false';
    await assert.rejects(awardManualLineupBonus(profile,{lineupSlotId:slot,triggered:true}),/Mutual exclusion/);
    console.log('B9.6 OK',calls,result,'pending',pending.length);
  } finally {
    server.close();
    await closeDb();
    await admin.unsafe('drop database '+name+' with (force)');
    await admin.end();
    rmSync(join(tmpdir(),'fr-b96',name),{recursive:true,force:true});
  }
}
test().catch(err=>{console.error(err);process.exitCode=1});
