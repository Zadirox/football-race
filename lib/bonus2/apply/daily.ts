import type { TransactionSql } from 'postgres';
import { db } from '../../db';
import { serverEnv } from '../../env';
import { selectActiveParticipants, CATCHUP_POINTS_RULES_VERSION, type ActiveParticipant } from '../catchup/points';
import { CATCHUP_DISTANCE_RULES_VERSION } from '../catchup/distance';
import { buildDailyCatchupSnapshot } from '../catchup/snapshots';
import { resolveBonus2FeatureFlags } from '../performance/feature_flags';
import { applyBonus2Package, assertIsolatedTestDbMarker, assertLocalTestDatabase, type PointsCompInput } from './accrual-apply';
import { assertRelease, renderRelease, timeLeft } from './release';
import { isBonus2UnifiedAccrualEnabled } from './service';

type Mode='enabled'|'shadow';
type Day={id:string;season:string;day:string};

async function capture(tx:TransactionSql,d:Day,mode:Mode) {
  const players=await tx<ActiveParticipant[]>`
    select p.profile_id as "profileId",coalesce(o.position,p.position) as position,
      coalesce(f.points,(select sum(points) from score_events e where e.season_id=p.season_id
        and e.profile_id=p.profile_id and e.created_at<md.opens_at),0)::int as points,
      (select max(old.game_date)::text from matchdays old where old.season_id=p.season_id
        and old.game_date between md.game_date-13 and md.game_date and old.resolved_at<=md.opens_at
        and (exists(select from answers a join questions q on q.id=a.question_id
          where a.profile_id=p.profile_id and q.matchday_id=old.id and q.status='resolved')
          or exists(select from lineup_slots l join lineup_card_results r on r.lineup_slot_id=l.id
            where l.profile_id=p.profile_id and l.matchday_id=old.id and r.created_at<=md.opens_at))
      ) as "lastActivityGameDate"
    from matchdays md join season_players p on p.season_id=md.season_id
    left join bonus2_open_scores f on f.profile_id=p.profile_id and f.season_id=p.season_id and f.game_date=md.game_date
    left join bonus2_open_positions o on o.profile_id=p.profile_id and o.season_id=p.season_id and o.game_date=md.game_date
    where md.id=${d.id} and p.is_active and p.joined_at<=md.opens_at`;
  const active=selectActiveParticipants(players,d.day);
  for (const p of players) {
    const s=buildDailyCatchupSnapshot({seasonId:d.season,profileId:p.profileId,gameDate:d.day,
      playerPoints:p.points,playerPosition:p.position,activeParticipants:active});
    await tx`insert into catchup_daily_snapshots(season_id,profile_id,game_date,anchor_top3_avg_points,
        anchor_top3_avg_position,anchor_active_count,player_points,player_position,points_gap_ratio,distance_gap_ratio,
        points_multiplier,distance_reward_tier,rules_version,engine_mode,source,payload)
      values(${d.season},${p.profileId},${d.day},${s.pointsAnchor.top3AveragePoints},
        ${s.distanceAnchor.top3AveragePosition},${s.pointsAnchor.activeCount},${p.points},${p.position},
        ${s.points.gapRatio},${s.distanceGap.gapRatio},${s.points.multiplier},${s.distanceReward.tier},
        ${s.rulesVersion},${mode},'b13_open',${tx.json({points:s.pointsAnchor.topProfileIds,distance:s.distanceAnchor.topProfileIds})})
      on conflict do nothing`;
  }
}

export async function runDailyBonus(stage:'open'|'settle') {
  const flags=resolveBonus2FeatureFlags(),mode=flags.mode;
  if (mode==='disabled'||!flags.allowEngineWrites||!flags.allowBackgroundJobs ||
      (mode==='enabled' && (!flags.allowAccrualIntegration||!isBonus2UnifiedAccrualEnabled()))) return;
  const boundary=process.env.BONUS2_ACTIVATION_AT??'',databaseUrl=serverEnv().databaseUrl??'';
  if (!Number.isFinite(Date.parse(boundary))) throw new Error('Нет границы активации');
  const sql=db(), release=renderRelease(databaseUrl);
  if (!release) assertLocalTestDatabase(databaseUrl);
  async function guard(tx:TransactionSql) {
    if (release) await assertRelease(tx,mode as Mode,boundary);
    else await assertIsolatedTestDbMarker(tx);
  }
  if (stage==='open') {
    await sql.begin('isolation level repeatable read',async tx=>{
      await guard(tx);
      if (!(await tx`select pg_try_advisory_xact_lock(2026,1221) as ok`)[0]?.ok) return;
      // До установки триггеров позиция на открытие не доказана. Историю читаем только из сохранённых снимков.
      const days=await tx<Day[]>`select id,season_id as season,game_date::text as day from matchdays d
        where opens_at<=now() and opens_at>=${boundary}::timestamptz
          and exists(select from seasons s where s.id=d.season_id and s.status='active')
          and not exists(select from catchup_daily_snapshots s where s.season_id=d.season_id
            and s.game_date=d.game_date and s.engine_mode=${mode}) order by opens_at`;
      for (const day of days) await capture(tx,day,mode);
    });
    return;
  }
  const due=await sql`select d.id,d.game_date::text as day,d.season_id,s.profile_id,s.id as snap,
      s.points_multiplier::float as factor
    from matchdays d join catchup_daily_snapshots s on s.season_id=d.season_id and s.game_date=d.game_date
    where d.status='closed' and d.resolved_at is not null
      and s.engine_mode=${mode} and s.source='b13_open'
      and not exists(select from catchup_distance_awards a where a.season_id=d.season_id
        and a.profile_id=s.profile_id and a.game_date=d.game_date and a.engine_mode=${mode}) order by d.opens_at,s.profile_id`;
  for (const d of due) {
    if (!timeLeft()) break;
    const common={seasonId:d.season_id,profileId:d.profile_id,gameDate:d.day,matchdayId:d.id,snapshotId:d.snap,engineMode:mode};
    const points:PointsCompInput[]=[];
    const distance={...common,rulesVersion:CATCHUP_DISTANCE_RULES_VERSION,availablePredictions:0,answeredPredictions:0,
      hasAnyAvailablePredictions:false,playerPosition:0,anchor:{activeCount:0,top3AveragePosition:0,topProfileIds:[] as string[]},
      unusedCompensationCubesBefore:0};
    const [snapshot]=await sql`select player_position,anchor_active_count,anchor_top3_avg_position from catchup_daily_snapshots where id=${d.snap}`;
    distance.playerPosition=snapshot!.player_position;
    distance.anchor.activeCount=snapshot!.anchor_active_count;
    distance.anchor.top3AveragePosition=Number(snapshot!.anchor_top3_avg_position);
    const [coverage]=await sql`select count(*)::int as total,count(a.question_id)::int as answered from questions q
      left join answers a on a.question_id=q.id and a.profile_id=${d.profile_id}
      where q.matchday_id=${d.id} and q.status='resolved' and not q.is_bonus`;
    distance.availablePredictions=coverage!.total;
    distance.answeredPredictions=coverage!.answered;
    distance.hasAnyAvailablePredictions=coverage!.total>0;
    const events=await sql`select e.id,e.kind,e.points from score_events e join questions q on q.id=e.ref_id
      where e.profile_id=${d.profile_id} and e.season_id=${d.season_id} and e.ref_table='questions'
      and q.matchday_id=${d.id} and q.status='resolved' and e.kind in ('prediction_hit','exact_score') and e.points>0`;
    for (const e of events) points.push({...common,sourceKind:e.kind,sourceEventKey:e.kind+':'+e.id,
      basePoints:e.points,multiplier:d.factor,rulesVersion:CATCHUP_POINTS_RULES_VERSION});
    await applyBonus2Package(sql,{performanceEvaluations:[],pointsCompensations:points,distanceCompensations:[distance]},
      {mode,databaseUrl,releaseBoundary:boundary,beforeApply:async tx=>{
        const [day]=await tx`select id from matchdays where id=${d.id} and status='closed' for share`;
        if (!day) throw new Error('Изменился игровой день');
      }});
  }
}
