import assert from 'node:assert/strict';
import { closeDb,db } from '../../lib/db';
import { assertIsolatedTestDbMarker,applyBonus2Package } from '../../lib/bonus2/apply/accrual-apply';
import { evaluateSlot } from '../../lib/bonus2/apply/evaluate-slot';
import { normalizeLineupPlayer } from '../../lib/bonus2/performance/normalize';
import { recordB6PerformanceAchievementsSafe, type B6ConfirmedSlotEvent } from '../../lib/achievements/b6-performance';

async function run() {
  const databaseUrl='postgresql://postgres@127.0.0.1:55464/b7_5_stand';
  process.env.DATABASE_URL=databaseUrl;
  process.env.ACHIEVEMENTS_ENABLED=process.env.BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED='true';
  const sql=db();
  const match='b1000000-0000-4000-8000-000000000010';
  const [target]=await sql`select current_database()='b7_5_stand' and inet_server_addr()='127.0.0.1'
    and current_setting('data_directory') like '%/fr_b10_b75' as ok`;
  assert(target?.ok);
  await assertIsolatedTestDbMarker(sql);
  const rows=await sql.begin(async tx=>{
    await tx`insert into matches(id,provider,external_id,league_code,league_title,home_name,away_name,kickoff_utc,status,home_score,away_score)
      values(${match},'sstats','b10-local-demo','UCL','B10 Local','Real Madrid','Manchester City','2026-04-06T19:30Z','FT',1,2)
      on conflict(id) do nothing`;
    await tx`insert into matchday_matches(matchday_id,match_id,canonical_key)
      select mm.matchday_id,${match},'b10-local-demo' from matchday_matches mm
      join matches m on m.id=mm.match_id where m.external_id='mx1' on conflict do nothing`;
    await tx`insert into lineup_slots(season_id,matchday_id,match_id,profile_id,card_instance_id,slot)
      select l.season_id,l.matchday_id,${match},l.profile_id,l.card_instance_id,l.slot from lineup_slots l
      join auth.users u on u.id=l.profile_id join matches m on m.id=l.match_id
      where m.external_id='mx1' and u.email='b75test@local.test' on conflict do nothing`;
    return tx<(Parameters<typeof evaluateSlot>[0] & {slot:B6ConfirmedSlotEvent['slot']})[]>`
      select l.id as "lineupSlotId",l.season_id as "seasonId",l.profile_id as "profileId",l.match_id as "matchId",
        l.matchday_id as "matchdayId",l.card_instance_id as "cardInstanceId",d.game_date::text as "gameDate",
        s.id as "snapshotId",s.points_multiplier::float as multiplier,c.rarity as "cardRarity",c.role_group as "positionGroup",l.slot
      from lineup_slots l join matchdays d on d.id=l.matchday_id join card_instances ci on ci.id=l.card_instance_id
      join cards c on c.id=ci.card_id join catchup_daily_snapshots s on s.profile_id=l.profile_id
        and s.season_id=l.season_id and s.game_date=d.game_date and s.source='b9_test' and s.engine_mode='enabled'
      where l.match_id=${match} order by l.slot`;
  });
  assert.equal(rows.length,3);
  for (const {slot,...input} of rows) {
    const stats=normalizeLineupPlayer({playerId:'demo-'+slot,statistics:{minutesPlayed:90,rating:6.5,
      goals:slot==='OF2'?2:0,assists:0,goalsConceded:2,saves:1,penaltiesSaved:0,keyPasses:slot==='OF1'?3:0,
      dribblesWon:0,tacklesWon:0,shotsOnTarget:2}},{provider:'local',providerMatchId:'b10-local-demo'});
    const pkg=evaluateSlot(input,stats);
    const evaluation=pkg.performanceEvaluations[0]!;
    assert(evaluation.finalizableNow && evaluation.provenMultiplier===({GK:1,OF1:1.5,OF2:2})[slot]);
    await applyBonus2Package(sql,pkg,{databaseUrl,mode:'enabled'});
  }
  const events=await sql<B6ConfirmedSlotEvent[]>`select l.profile_id as "profileId",l.season_id as "seasonId",
    l.match_id as "matchId",l.id as "slotId",l.slot,e.proven_multiplier::float as multiplier,
    m.kickoff_utc::text as "matchAt",e.finalized_at::text as "finalizedAt",e.id as "sourceEventKey"
    from player_performance_evaluations e join lineup_slots l on l.id=e.lineup_slot_id join matches m on m.id=l.match_id
    where l.match_id=${match} and e.engine_mode='enabled' and e.finalizable_now`;
  assert.equal(events.length,3);
  const result=await recordB6PerformanceAchievementsSafe({profileId:rows[0]!.profileId,seasonId:rows[0]!.seasonId,
    events,activationBoundaryIso:events.map(e=>new Date(e.finalizedAt).toISOString()).sort()[0],sql});
  assert(result.recorded);
  console.log('B10 demo',events.map(e=>e.multiplier),result.grantedCount);
}
run().catch(e=>{console.error(e.message,e.code);process.exitCode=1}).finally(closeDb);
