import { createHash } from 'node:crypto';
import { liveImpactEnabled } from '@/lib/bonus2/live-flags';
import type { MatchView } from '@/lib/types';
import { db } from '@/lib/db';
import { getViewer } from '@/lib/auth/session';
import { previewImpact } from '@/lib/bonus2/impact-preview';
import { CATCHUP_SNAPSHOT_RULES_VERSION } from '@/lib/bonus2/catchup/snapshots';
import { type LivePlayer } from '@/lib/bonus2/live-impact';
import type { LiveImpactView } from '@/lib/bonus2/live-view';
import type { CardRarity,PerformancePosition } from '@/lib/bonus2/performance/types';
import manifest from '@/lib/bonus2/apply/approved-identities.json';

const identities=new Map<string,string[]>(Object.entries(manifest));
export const dynamic='force-dynamic';

type Row = {
  id:string; status:MatchView['status']; fixture:string; kickoff:Date; card_id:string; position:PerformancePosition; rarity:CardRarity;
  key:string|null; identity:(string|null)[]; stats:LivePlayer|null; observed_phase:string|null; last_error:boolean;
  fetched_at:Date|null; phase:string|null; stable:boolean|null; awarded:boolean|null; in_lineup:boolean; award_points:number|null; zero_confirmed:boolean|null; snapshot_multiplier:number|null;
};

export async function GET(request:Request) {
  const viewer=await getViewer();
  if(!viewer?.profileId)return new Response(null,{status:401});
  const match=new URL(request.url).searchParams.get('match');
  if(match && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(match))return new Response(null,{status:400});
  const sql=db();
  try {
    if(!await liveImpactEnabled(sql))return new Response(null,{status:204});
    const rows=await sql<Row[]>`
      with match_window as (
        select m.id,m.kickoff_utc,m.status,m.home_name,m.away_name,b.binding,p.players,p.fetched_at,p.observed_phase,p.last_error,
          case when b.id is null then null else b.binding end trusted
        from matches m
        left join bonus2_live_candidates b on b.id=m.id
        left join bonus2_live_impact p on p.match_id=m.id and p.binding=b.binding
        where ${match ? sql`m.id=${match}` : sql`m.status in ('LIVE','HT','FT')
          and m.kickoff_utc>=now()-interval '5 hours'`}
      )
      select w.id,w.status,w.kickoff_utc kickoff,w.home_name||' — '||w.away_name fixture,
        ci.id card_id,c.role_group position,c.rarity,k.internal_player_key key,
        array[ls.canonical_player_key,sa.provider_player_id,ls.provider_player_id,sa.provider_team_id,
          coalesce(ls.provider_team_id,''),ls.provider_birth_date::text] identity,
        st.stats,w.observed_phase,w.last_error,w.fetched_at,conf.phase,conf.stable,r.awarded,l.id is not null as in_lineup,
        case when r.awarded then r.points::int end as award_points,
        ((r.awarded=false and r.points=0) or conf.zero_confirmed) as zero_confirmed,
        snap.multiplier as snapshot_multiplier
      from card_instances ci join seasons se on se.id=ci.season_id and se.status='active'
      join cards c on c.id=ci.card_id left join bonus2_card_player_keys k on k.card_id=c.id
      left join player_provider_identities ls on ls.internal_player_key=k.internal_player_key
        and ls.provider='sstats_ls' and ls.status in ('confirmed','auto_confirmed')
      left join player_provider_identities sa on sa.internal_player_key=k.internal_player_key
        and sa.provider='sstats_sa' and sa.status in ('confirmed','auto_confirmed')
        and sa.canonical_player_key=ls.canonical_player_key and sa.provider_birth_date=ls.provider_birth_date
      join match_window w on (sa.provider_team_id in (w.binding->>3,w.binding->>4)
        or (${Boolean(match)} and exists(select from lineup_slots x where x.match_id=w.id and x.card_instance_id=ci.id
          and x.profile_id=ci.owner_id and x.season_id=ci.season_id)))
      left join lateral (select x as stats from jsonb_array_elements(w.players) x
        where x->>'providerPlayerId'=ls.provider_player_id and
          x->>'teamId'=case when w.binding->>3=sa.provider_team_id then w.binding->>1
            when w.binding->>4=sa.provider_team_id then w.binding->>2 end
          and (ls.provider_team_id is null or ls.provider_team_id=x->>'teamId')) st on true
      left join lineup_slots l on l.match_id=w.id and l.card_instance_id=ci.id
        and l.profile_id=ci.owner_id and l.season_id=ci.season_id
      left join lineup_card_results r on r.lineup_slot_id=l.id and r.profile_id=ci.owner_id
      left join matchdays d on d.id=l.matchday_id and d.season_id=l.season_id
      left join lateral (
        select case when count(*)=1 then min(s.points_multiplier)::float end multiplier
        from catchup_daily_snapshots s where s.profile_id=l.profile_id and s.season_id=l.season_id
          and s.game_date=d.game_date and s.engine_mode='enabled' and s.rules_version=${CATCHUP_SNAPSHOT_RULES_VERSION}
      ) snap on true
      left join lateral (select b.phase,e.finalizable_now and e.finalized_at is not null stable,
          b.mode='enabled' and e.finalizable_now and e.finalized_at is not null and e.proven_multiplier=0 as zero_confirmed
        from bonus2_checks b left join player_performance_evaluations e on e.lineup_slot_id=b.slot_id
          and e.engine_mode=b.mode and e.provider_player_id=ls.provider_player_id
          and e.provider_match_id=w.binding->>0 and e.status='resolved'
        where b.slot_id=l.id order by (b.mode='enabled') desc,e.last_evaluated_at desc limit 1) conf on true
      where ci.owner_id=${viewer.profileId}
      order by w.kickoff_utc,w.id,ci.id`;
    const items:LiveImpactView[]=rows.flatMap(row=>{
      const expected=row.key?identities.get(row.key):undefined;
      const linked=Boolean(expected?.every((v,i)=>v===row.identity[i]));
      if(!linked && !(match && row.in_lineup))return [];
      const stat=linked?row.stats:null;
      const live=row.status==='LIVE'||row.status==='HT';
      const current=live?row.observed_phase==='live':row.observed_phase==='ft';
      const absent=current && stat?.played===false;
      const preview=stat && current && !absent && !row.awarded && !row.zero_confirmed
        ? previewImpact(stat,row.position,row.rarity,row.snapshot_multiplier) : null;
      const stale=live && Boolean(row.fetched_at && Date.now()-new Date(row.fetched_at).getTime()>8*60_000);
      const state=row.awarded?'awarded':row.stable?'confirmed':row.status==='NS'?'scheduled':!linked?'unlinked':
        row.last_error||stale?'unavailable':absent&&row.status==='FT'?'not_played':absent&&live&&stat?.onBench?'on_bench':row.phase==='second'?'confirming':
          live?(stat&&row.observed_phase==='live'?'live':'waiting'):
          row.status==='FT'&&stat&&row.observed_phase==='ft'?'ft':'waiting';
      return [{id:row.id,kickoff:new Date(row.kickoff).toISOString(),fixture:row.fixture,cardId:row.card_id,playerId:linked?expected![2]!:row.card_id,
        state,matchStatus:row.status,inLineup:row.in_lineup,updatedAt:stat&&row.fetched_at?new Date(row.fetched_at).toISOString():null,
        multiplier:preview?.multiplier??null,previewPoints:preview?.points??null,partial:preview?.partial??false,
        awardedPoints:row.award_points,zeroConfirmed:row.zero_confirmed===true,
        rating:stat?.rating??null,minutes:stat?.minutesPlayed??null,goals:stat?.goals??null,assists:stat?.assists??null,
        shots:stat?.shotsOnTarget??null,shotsTotal:stat?.shots??null,keyPasses:stat?.keyPasses??null,
        dribblesWon:stat?.dribblesWon??null,tacklesWon:stat?.tacklesWon??null,interceptions:stat?.interceptions??null,
        clearances:stat?.clearances??null,saves:stat?.saves??null,penaltiesSaved:stat?.penaltiesSaved??null}];
    });
    const fast=rows.some(row=>row.status==='LIVE'||row.status==='HT'||
      (row.status==='FT'&&row.observed_phase!=='ft'&&!row.stable&&Date.now()-new Date(row.kickoff).getTime()<5*3600_000)||
      (row.status==='NS'&&new Date(row.kickoff).getTime()-Date.now()<120_000));
    const body=JSON.stringify({items,fast});
    const etag='"'+createHash('sha256').update(body).digest('hex')+'"';
    const headers={'Cache-Control':'private, no-store',ETag:etag};
    return request.headers.get('if-none-match')===etag?new Response(null,{status:304,headers}):
      new Response(body,{headers:{...headers,'Content-Type':'application/json'}});
  } catch {return Response.json({status:'unavailable'},{status:503});}
}
