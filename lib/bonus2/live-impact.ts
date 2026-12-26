import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Db } from '../db';
import { renderRelease } from './apply/release';
import { statsFor } from './apply/automation';
import { SstatsClient } from './client';
import { previewImpact } from './impact-preview';
import { normalizeLineupPlayer,type RawLineupPlayer } from './performance/normalize';
import type { NormalizedPlayerMatchStats, PerformancePosition } from './performance/types';

type Binding = [flash: string, home: string, away: string, homeSa: string, awaySa: string];
export type LivePlayer = NormalizedPlayerMatchStats & { shots: number | null; onBench?:boolean };
type Phase = 'live' | 'ft';

export function didNotEnter(player:RawLineupPlayer):boolean {
  if ((player.subInTime != null && player.subInTime!=='') ||
      (player.subOutTime != null && player.subOutTime!=='')) return false;
  const stats=player.statistics;
  if (stats && (stats.minutesPlayed!==0 || stats.rating!=null ||
      ['goals','assists','shotsOnTarget','saves','tacklesWon'].some(key=>stats[key]!=null && stats[key]!==0))) return false;
  return player.kind===1 || ((player.kind===2 || player.kind===3) && Boolean(player.missingReason?.trim()));
}

export function impact(stats: LivePlayer, position: PerformancePosition) {
  const preview=previewImpact(stats,position,'common',null);
  return preview && !preview.partial ? preview.multiplier : null;
}

export function readProtocol(binding: Binding, payload: any) {
  const [flash,home,away] = binding;
  const data=payload?.data;
  if(payload?.status!=='OK'||data?.partial===true||data?.complete===false||data?.isPartial===true||data?.isComplete===false)
    throw Error('partial_protocol');
  const sides=data?.lineups;
  if (!Array.isArray(sides) || sides.length!==2) throw Error('missing_lineups');
  const players:LivePlayer[]=[];
  let complete=true;
  const ids=new Map<string,number>();
  for(const side of sides)for(const p of Array.isArray(side?.players)?side.players:[]){
    if(p?.playerId)ids.set(String(p.playerId),(ids.get(String(p.playerId))??0)+1);
  }
  for (const [index,team] of [home,away].entries()) {
    const side=sides.find(s=>s.side===index+1 && s.teamId===team && s.gameId===flash);
    if (!Array.isArray(side?.players) || !side.players.length) throw Error('wrong_match_or_team');
    let hasStats=false;
    for (const player of side.players) {
      if(!player?.playerId || ids.get(String(player.playerId))!==1){complete=false;continue;}
      if(didNotEnter(player)){
        const absent=normalizeLineupPlayer({...player,statistics:null},{provider:'sstats_ls',providerMatchId:flash,teamId:team});
        players.push({...absent,played:false,shots:null,onBench:player.kind===1});
        continue;
      }
      const stats=statsFor({flash,player:player.playerId,team,side:index+1},payload);
      if (!stats?.providerPlayerId) { complete=false; continue; }
      const rawShots=player.statistics?.totalShots;
      const row={...stats,shots:Number.isSafeInteger(rawShots)&&rawShots>=0?rawShots:null};
      players.push(row);
      hasStats=true;
      if (!row.positionGroup || impact(row,row.positionGroup)===null) complete=false;
    }
    if (!hasStats) complete=false;
  }
  return {players,complete};
}

export async function collectLiveImpact(sql:Db, client=new SstatsClient({
  lane:'live',usePersonalKey:true,cacheDir:join(tmpdir(),'fr-live-impact'),maxRetries:0,timeoutMs:6500,
})) {
  const deadline=Date.now()+22_000;
  let stored=0;
  let failed=0;
  let catchupClaimed=false;
  for (let i=0;i<5 && Date.now()+7500<deadline;i++) {
    const lease=randomUUID();
    const [job]=await sql<{id:string;binding:Binding;phase:Phase;attempts:number;catchup:boolean}[]>`
      with candidate as (
        select c.id,c.binding,case when c.status='FT' then 'ft' else 'live' end phase
        from public.bonus2_live_candidates c
        left join public.bonus2_live_impact p on p.match_id=c.id
        where c.kickoff_utc<=now() and (c.kickoff_utc>=now()-interval '5 hours'
          or (not ${catchupClaimed} and c.status='FT' and c.has_slots
            and c.kickoff_utc>=now()-interval '24 hours' and p.players is null))
          and (p.lease_until is null or p.lease_until<=now())
          and (p.match_id is null or p.binding<>c.binding or
            (c.status='FT' and p.attempted_phase is distinct from 'ft') or p.next_at<=now())
          and (c.status<>'FT' or not exists(select from public.bonus2_protocol_queue q
            where q.match_id=c.id and q.stage=3))
        order by case when c.kickoff_utc<now()-interval '5 hours' then 3
          when c.status<>'FT' and c.has_slots then 0 when c.status='FT' then 1 else 2 end,
          p.next_at nulls first,c.kickoff_utc,c.id limit 1
      )
      insert into public.bonus2_live_impact(match_id,binding,attempted_phase,lease,lease_until)
      select id,binding,phase,${lease},now()+interval '30 seconds' from candidate
      on conflict(match_id) do update set
        attempts=case when bonus2_live_impact.attempted_phase=excluded.attempted_phase
          and bonus2_live_impact.binding=excluded.binding then bonus2_live_impact.attempts else 0 end,
        players=case when bonus2_live_impact.binding=excluded.binding then bonus2_live_impact.players end,
        fetched_at=case when bonus2_live_impact.binding=excluded.binding then bonus2_live_impact.fetched_at end,
        observed_phase=case when bonus2_live_impact.binding=excluded.binding then bonus2_live_impact.observed_phase end,
        binding=excluded.binding,attempted_phase=excluded.attempted_phase,lease=excluded.lease,lease_until=excluded.lease_until
      where (bonus2_live_impact.lease_until is null or bonus2_live_impact.lease_until<=now())
        and (bonus2_live_impact.next_at<=now() or bonus2_live_impact.binding<>excluded.binding
          or bonus2_live_impact.attempted_phase is distinct from excluded.attempted_phase)
      returning match_id as id,binding,attempted_phase phase,attempts,
        (select c.kickoff_utc<now()-interval '5 hours' from public.bonus2_live_candidates c where c.id=match_id) catchup`;
    if (!job) break;
    if (job.catchup) catchupClaimed=true;
    let players:LivePlayer[]=[];
    let complete=false;
    let unavailable=false;
    let quota=false;
    try {
      const result=await client.getJson('/Ls/GameLineups',{id:job.binding[0]},{force:true});
      // После перехода в FT требуется новая выборка, если параллельный запрос вернул кэш.
      if (result.fromCache) throw Error('cached_protocol');
      ({players,complete}=readProtocol(job.binding,result.data));
      unavailable=!players.length;
    } catch (error) {
      unavailable=true;
      quota=(error as {status?:number}).status===429;
    }
    const scored=players.length>0;
    const retryMinutes=quota?5:job.phase==='live'?2:[2,5,15,30][job.attempts]??30;
    const stop=job.phase==='ft' && !quota && (complete || job.attempts>=4);
    const updated=await sql`update public.bonus2_live_impact p
      set players=case when ${scored} then ${sql.json(players)} else p.players end,
          fetched_at=case when ${scored} then now() else p.fetched_at end,
          observed_phase=case when ${scored} then ${job.phase} else p.observed_phase end,
          last_error=${unavailable},lease=null,lease_until=null,attempts=attempts+${quota?0:1},
          next_at=case when ${stop} then 'infinity'::timestamptz else now()+${retryMinutes}*interval '1 minute' end
      where p.match_id=${job.id} and p.lease=${lease}
        and exists(select from public.bonus2_live_candidates c where c.id=p.match_id and c.binding=p.binding
          and (c.status='FT')=(p.attempted_phase='ft'))`;
    if(scored && updated.count)stored++;
    if(unavailable)failed++;
    if(quota)break;
  }
  return {stored,failed,httpRequests:client.stats.requests};
}

export function canCollectLiveImpact(databaseUrl:string) {
  return process.env.SSTATS_ENABLED==='true' &&
    Boolean(process.env.SSTATS_API_KEY?.trim()) && renderRelease(databaseUrl);
}
