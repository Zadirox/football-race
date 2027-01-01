import { evaluatePerformance } from '../performance/evaluator';
import { getPerformanceRulesV3 } from '../performance/config_v3';
import { randomUUID } from 'node:crypto';
import type { Db } from '../../db';
import { computeNextRecheck } from '../performance/retry_schedule';
import { digest, intervals, versionStats } from './stability';
import type { NormalizedPlayerMatchStats } from '../performance/types';
import { keepSquad52Absences, officialAbsences } from '@/lib/squad-expansion/official-absences';

type Job={id:string;flash:string;home:string;away:string;stage:number;paid?:boolean};
export async function dueProtocols(sql:Db, leagueIds:Record<string,number>, paidOnly=false) {
  const [schema]=await sql<{ready:boolean}[]>`select to_regclass('public.match_squad_mode_v2') is not null as ready`;
  if(paidOnly && !schema?.ready)return [];
  const paid=schema?.ready ? sql`exists(select from public.match_squad_mode_v2 v where v.match_id=m.id and v.mode='enabled')` : sql`false`;
  await sql`insert into bonus2_protocol_queue(match_id)
    select b.match_id from bonus2_match_links b join matches m on m.id=b.match_id
    where b.revoked_at is null and m.status='FT' and exists(select from seasons s
      where s.status='active' and (b.kickoff at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on)
    and (not ${paidOnly} or ${paid})
    on conflict do nothing`;
  return sql<Job[]>`select q.match_id as id,b.game->>'flashId' as flash,q.stage,
      b.game#>>'{homeTeam,flashId}' as home,b.game#>>'{awayTeam,flashId}' as away, ${paid} as paid
    from bonus2_protocol_queue q join bonus2_match_links b on b.match_id=q.match_id
    join matches m on m.id=b.match_id
    where q.next_at<=now() and b.revoked_at is null and m.status='FT'
      and b.provider=m.provider and b.external_id=m.external_id and m.kickoff_utc=b.kickoff
      and b.league_code=m.league_code and b.game#>>'{season,league,id}'=(${sql.json(leagueIds)}::jsonb->>m.league_code)
      and m.home_name=b.home_name and m.away_name=b.away_name
      and b.game->>'homeResult'=m.home_score::text and b.game->>'awayResult'=m.away_score::text
      and (m.provider<>'sstats' or m.raw->>'flashId' is null or m.raw->>'flashId'=b.game->>'flashId')
      and exists(select from seasons s where s.status='active'
        and (b.kickoff at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on)
      and (not ${paidOnly} or ${paid})
    order by paid desc,(q.protocol is null and q.attempt=0) desc,q.next_at,b.kickoff,q.match_id`;
}

// Короткая аренда переживает перезапуск. Во время HTTP соединение с БД свободно.
export async function processProtocol(sql:Db, job:Job, fetchData:()=>Promise<unknown>,
  extract:(slot:{flash:string;team:string;side:number;player:string},payload:unknown)=>NormalizedPlayerMatchStats|undefined) {
  const token=randomUUID();
  const [lock]=await sql`update bonus2_protocol_queue set lease=${token},next_at=now()+interval '5 minutes'
    where match_id=${job.id} and next_at<=now() and stage=${job.stage} returning *,clock_timestamp() as stamp`;
  if (!lock) return 0;
  try {
    const payload:any=await fetchData();
    if(job.paid && (payload?.status!=='OK' || payload?.data?.partial===true || payload?.data?.complete===false
      || payload?.data?.isPartial===true || payload?.data?.isComplete===false || payload?.data?.lineups?.length!==2))
      throw new Error('partial_protocol');
    const stats:NormalizedPlayerMatchStats[]=[];
    let missing=false;
    for(const [i,team] of [job.home,job.away].entries()) {
      const side=payload?.data?.lineups?.find((s:any)=>s.side===i+1 && s.teamId===team);
      if(!side || !Array.isArray(side.players) || !side.players.length) throw new Error('invalid_side');
      const n=stats.length;
      for(const player of side.players) {
        if(!player.statistics && !player.subInTime && player.kind!==0) continue;
        const row=extract({flash:job.flash,team,side:i+1,player:player.playerId},payload);
        if(row && row.providerPlayerId) {
          stats.push(row);
          // Полнота протокола не блокирует отдельные подтверждённые выступления.
          if(!row.positionGroup || !evaluatePerformance({stats:row,position:row.positionGroup,
            rarity:'common',rules:getPerformanceRulesV3()}).finalizableNow) missing=true;
        }
        else missing=true;
      }
      if (stats.length===n) throw new Error('missing_team_statistics');
    }
    stats.sort((a,b)=>a.providerPlayerId!.localeCompare(b.providerPlayerId!));
    // The full-size squads consume this queue for participation. The normal
    // per-seat engine still checks the finalizable performance separately.
    const hash=job.paid ? digest([
      stats.map(row=>[row.providerPlayerId,row.teamId]),
      officialAbsences(job,payload).sort((a,b)=>a.player.localeCompare(b.player)),
    ]) : digest(stats);
    const {first,second}=intervals();
    const conflict=job.stage===2 && lock.sample!==hash;
    const retry=computeNextRecheck(lock.retry_from??lock.stamp,lock.attempt);
    const incomplete=(!job.paid && missing) || conflict;
    const count=await sql.begin(async tx=>{
      const [valid]=await tx`select b.match_id from bonus2_match_links b join bonus2_protocol_queue q using(match_id)
        join matches m on m.id=b.match_id where b.match_id=${job.id} and q.lease=${token}
        and b.revoked_at is null and m.status='FT' and b.game->>'flashId'=${job.flash}
        and b.game->>'homeResult'=m.home_score::text and b.game->>'awayResult'=m.away_score::text
        for update of q for share of b,m`;
      if(!valid) throw new Error('changed_match');
      let created=0;
      for(const row of stats) if((await versionStats(tx,{matchId:job.id},row)).created) created++;
      if (!incomplete) await keepSquad52Absences(tx,job,payload,hash);
      await tx`update bonus2_protocol_queue q set lease=null,updated_at=now(),
        protocol=${tx.json(stats as any)},reason=${!job.paid && missing?'incomplete':conflict?'changed':null},
        stage=stage+${incomplete?0:1}::int,attempt=${incomplete?lock.attempt+1:0},
        retry_from=case when ${incomplete} then coalesce(retry_from,now()) end,
        preliminary_at=coalesce(preliminary_at,now()),
        first_at=case when stage=1 and not ${incomplete} then now() else first_at end,
        sample=case when stage>=1 and not ${job.paid ? false : missing} then ${hash} else sample end,
        second_at=case when stage=2 and not ${incomplete} then now() else second_at end,
        next_at=case when ${incomplete} then case when ${retry.manualReview} then null
          else greatest(now()+interval '5 minutes',${retry.nextRecheckAt}::timestamptz) end
          when stage=0 then case when (least(b.verified_at,b.kickoff+interval '210 minutes') + ${first}*interval '1 minute') <= now()
            then now() + interval '1 minute'
            else greatest(least(b.verified_at,b.kickoff+interval '210 minutes') + ${first}*interval '1 minute', now()+interval '1 minute') end
          when stage=1 then case when not ${Boolean(job.paid)} and (least(b.verified_at,b.kickoff+interval '210 minutes') + ${second}*interval '1 minute') <= now()
            then now() + interval '1 minute'
            else greatest(least(b.verified_at,b.kickoff+interval '210 minutes') + ${second}*interval '1 minute', now()+${second-first}*interval '1 minute') end
          else null end
        from bonus2_match_links b where q.match_id=b.match_id and q.lease=${token}`;
      return created;
    });
    return count;
  } catch(error) {
    const retry=computeNextRecheck(lock.retry_from??lock.stamp,lock.attempt);
    const paused=(error as {status?:number})?.status===429;
    const reason=error instanceof Error && ['invalid_side','missing_team_statistics','changed_match','cached_confirmation'].includes(error.message)
      ? error.message : 'failed';
    await sql`update bonus2_protocol_queue set lease=null,reason=${paused?'quota':reason},
      attempt=attempt+${paused?0:1}::int,retry_from=case when ${paused} then retry_from else coalesce(retry_from,now()) end,
      next_at=case when ${paused} then now()+interval '5 minutes' when ${retry.manualReview} then null
        else greatest(now()+interval '5 minutes',${retry.nextRecheckAt}::timestamptz) end where lease=${token}`;
    throw error;
  }
}
