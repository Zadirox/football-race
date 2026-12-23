import { listCardBonusReportsForProfile } from '../../lib/repo/card-bonus-reports';
import { getMyLineup } from '../../lib/repo/lineups';
import { syncReliableAchievementMetricsForProfile } from '../../lib/repo/achievements';
import postgres from 'postgres';
import assert from 'node:assert/strict';
import { normalizeLineupPlayer } from '../../lib/bonus2/performance/normalize';
import { evaluateSlot } from '../../lib/bonus2/apply/evaluate-slot';
import { applyBonus2Package } from '../../lib/bonus2/apply/accrual-apply';

async function main(){
  const databaseUrl = process.env.DATABASE_URL!;
  const url = new URL(databaseUrl);
  assert(url.host==='127.0.0.1:55464' && url.pathname==='/b7_5_stand' && !url.search);
  const sql = postgres(databaseUrl);
  try {
    const [slot] = await sql.begin(async tx=>{
      const [local] = await tx`select current_database() as name,inet_server_addr()::text as host,
        exists(select 1 from auth.users where email='b75test@local.test') as fixture`;
      assert(local?.name==='b7_5_stand' && local.host==='127.0.0.1/32' && local.fixture);
      await tx`insert into lineup_slots(season_id,matchday_id,match_id,profile_id,card_instance_id,slot)
        select l.season_id,l.matchday_id,m.id,l.profile_id,l.card_instance_id,l.slot from lineup_slots l
        join auth.users u on u.id=l.profile_id join matches m on m.external_id='b831-m2'
        join matches orig on orig.id=l.match_id and orig.external_id='mx1'
        where u.email='b75test@local.test' and l.slot='OF2' on conflict do nothing`;
      await tx`insert into bonus2_engine_settings(key,value) values ('bonus2_isolated_test_contour','{"marker":"b7_isolated_test_only"}') on conflict do nothing`;
      await tx`insert into catchup_daily_snapshots(season_id,profile_id,game_date,anchor_top3_avg_points,
        anchor_top3_avg_position,anchor_active_count,player_points,player_position,points_gap_ratio,distance_gap_ratio,
        points_multiplier,distance_reward_tier,rules_version,engine_mode,source,payload)
        select l.season_id,l.profile_id,d.game_date,100,1,3,50,50,0.5,0.5,1.25,'none','b4_catchup_points_v1','enabled','b9_test','{}'
        from lineup_slots l join matches m on m.id=l.match_id join matchdays d on d.id=l.matchday_id
        join auth.users u on u.id=l.profile_id where m.external_id='b831-m2' and u.email='b75test@local.test' and l.slot='OF2'
        on conflict do nothing`;
      return tx`select l.id as "lineupSlotId",l.season_id as "seasonId",l.profile_id as "profileId",l.match_id as "matchId",
        l.matchday_id as "matchdayId",l.card_instance_id as "cardInstanceId",d.game_date::text as "gameDate",s.id as "snapshotId"
        from lineup_slots l join matches m on m.id=l.match_id join matchdays d on d.id=l.matchday_id
        join auth.users u on u.id=l.profile_id join catchup_daily_snapshots s on s.profile_id=l.profile_id
        and s.season_id=l.season_id and s.game_date=d.game_date and s.source='b9_test'
        where m.external_id='b831-m2' and u.email='b75test@local.test' and l.slot='OF2'`;
    });
    assert(slot);
    const pkg=(goals:number)=>evaluateSlot({...slot as any,cardRarity:'legend',positionGroup:'FWD',multiplier:1.25},
      normalizeLineupPlayer({playerId:'b9-local',position:'FWD',statistics:{goals,assists:0,minutesPlayed:90,rating:6.1,shotsOnTarget:2}},
        {provider:'local',providerMatchId:'b831-m2'}));
    const apply=(p:ReturnType<typeof pkg>)=>applyBonus2Package(sql,p,{mode:'enabled',databaseUrl});
    const invalid=pkg(2);
    invalid.pointsCompensations[0]!.multiplier=2;
    const [prior] = await sql`select points from lineup_card_results where lineup_slot_id=${slot.lineupSlotId}`;
    await assert.rejects(apply(invalid),/Multiplier mismatch/);
    const [after] = await sql`select points from lineup_card_results where lineup_slot_id=${slot.lineupSlotId}`;
    assert.deepEqual(prior,after);
    const foreign = pkg(2);
    const [other] = await sql`select id from profiles where id<>${slot.profileId} limit 1`;
    assert(other);
    foreign.performanceEvaluations[0]!.profileId=other.id;
    await assert.rejects(apply(foreign),/Слот не соответствует/);
    const low=await apply(pkg(0));
    const high=await Promise.all([apply(pkg(2)),apply(pkg(2))]);
    const retry=await apply(pkg(0));
    const [row]=await sql`select r.points,e.awarded_points,a.total_points,a.compensation_points,
      (select sum(points)::int from score_events where ref_id in (r.lineup_slot_id,a.id)) as balance,
      (select count(*)::int from card_bonus_report_items where lineup_slot_id=r.lineup_slot_id) as reports
      from lineup_card_results r join player_performance_evaluations e using(lineup_slot_id)
      join catchup_points_awards a on a.source_event_key='card_bonus:' || r.lineup_slot_id::text
      where r.lineup_slot_id=${slot.lineupSlotId}`;
    console.log(low.balanceAfter,high.map(r=>r.balanceAfter),retry.balanceAfter,row);
    assert(row?.points===125 && row.balance===125 && row.awarded_points===100 && row.total_points===125 && row.compensation_points===25 && row.reports===2);
    const reports = await listCardBonusReportsForProfile(slot.profileId,slot.seasonId,sql);
    const items = reports.flatMap(r=>r.items).filter(i=>i.lineupSlotId===slot.lineupSlotId);
    assert(items.length===1 && items[0]?.points===125 && items[0].performanceMultiplier===2 && items[0].compensationMultiplier===1.25);
    const others = await listCardBonusReportsForProfile(other.id,slot.seasonId,sql);
    assert(!others.flatMap(r=>r.items).some(i=>i.lineupSlotId===slot.lineupSlotId));
    const own = await getMyLineup(slot.matchId,slot.profileId,slot.seasonId,sql);
    assert(own.some(i=>i.bonusPoints===125 && i.performanceMultiplier===2 && i.compensationMultiplier===1.25));
    assert((await getMyLineup(slot.matchId,other.id,slot.seasonId,sql)).every(i=>!i.card));
    console.log('История, состав, изоляция: OK');
    await syncReliableAchievementMetricsForProfile(slot.profileId,slot.seasonId,sql);
  } finally {await sql.end()}
}
main().catch(e=>{console.error(e.message,e.code,e.stack?.split('\n').slice(1,4));process.exitCode=1});
