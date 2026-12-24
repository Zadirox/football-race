import { db } from '@/lib/db';
import manifest from '../bonus2/apply/approved-identities.json';
import type {PlayerFormSummary, PlayerMatchFormEntry} from '../bonus2/football-intelligence/types';

const approved=new Map(Object.entries(manifest));
type Row={
  key:string; identity:string[]; instance:string; player:string; team:string|null;
  position:PlayerFormSummary['position']; rarity:PlayerFormSummary['rarity'];
  game:string; match:string; label:string; at:Date; stable:boolean;
  stats:Pick<PlayerMatchFormEntry,'minutesPlayed'|'rating'|'goals'|'assists'|'shots'>;
};

// Протокол не создаёт личное игровое событие. Одна серия на LS ID, одно выступление на матч.
export function mergeForms(personal:PlayerFormSummary[], rows:Row[]) {
  const forms=new Map(personal.map(f=>[f.playerKey,f]));
  const games=new Map<string,Map<string,PlayerMatchFormEntry>>();
  for(const r of rows){
    const expected=approved.get(r.key);
    if(!expected || expected.length!==r.identity.length || !expected.every((v,i)=>v===r.identity[i]))continue;
    const key='p:'+r.identity[2];
    let entries=games.get(key);
    if(!entries){
      entries=new Map();
      games.set(key,entries);
      const old=forms.get(key);
      for(const m of old?.lastMatches??[])entries.set(m.matchKey,m);
      forms.set(key,old?{...old,instanceIds:[]}:{
        playerKey:key,playerName:r.player,position:r.position,rarity:r.rarity,teamName:r.team,
        instanceIds:[],lastMatches:[],averageRating:null,ratingMatchesCount:0,trend:'unknown',trendLabel:'Недостаточно данных',
        multipliersHistory:[],positionIndicators:[],dataStatus:'no_confirmed_data',dataNotice:'Статистика матча без игровых начислений.'
      });
    }
    const f=forms.get(key)!;
    if(!f.instanceIds!.includes(r.instance))f.instanceIds!.push(r.instance);
    const prev=entries.get(r.match);
    if(prev?.status==='confirmed'||entries.has(r.game))continue;
    entries.delete(r.match);
    entries.set(r.game,{...r.stats,matchKey:r.match,matchLabel:r.label,opponent:null,playedAt:new Date(r.at).toISOString(),
      position:r.position,performanceMultiplier:null,performanceLevel:null,provisional:!r.stable,
      status:r.stable?'confirmed':'preliminary',note:r.stable?'Статистика проверена. Без игровых начислений.':'Предварительная статистика матча. Начисления не подтверждены.'});
  }
  for(const [key,entries] of games){
    const f=forms.get(key)!;
    f.lastMatches=[...entries.values()].sort((a,b)=>(b.playedAt??'').localeCompare(a.playedAt??'')).slice(0,5);
    const ratings=f.lastMatches.map(m=>m.rating).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v));
    f.ratingMatchesCount=ratings.length;
    f.averageRating=ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null;
  }
  return [...forms.values()];
}

export async function collectionForms(profile:string,season:string,personal:PlayerFormSummary[],sql=db(),matchId?:string){
 const rows=await sql<Row[]>`
 select ck.internal_player_key as key,ci.id as instance,c.player_name as player,
   coalesce(nt.name,c.club_name,c.nationality) as team,c.role_group as position,c.rarity,
   array[ls.canonical_player_key,sa.provider_player_id,ls.provider_player_id,sa.provider_team_id,
     coalesce(ls.provider_team_id,''),ls.provider_birth_date::text] as identity,
   s.provider_match_id as game,m.id as match,m.home_name||' — '||m.away_name as label,m.kickoff_utc as at,
   q.stage=3 and q.protocol @> jsonb_build_array(s.stats_normalized) as stable,
   jsonb_build_object('minutesPlayed',s.minutes_played,'rating',s.stats_normalized->'rating',
     'goals',s.stats_normalized->'goals','assists',s.stats_normalized->'assists','shots',s.stats_normalized->'shotsOnTarget') as stats
 from card_instances ci join cards c on c.id=ci.card_id
 left join national_teams nt on nt.id=c.national_team_id
 join seasons se on se.id=ci.season_id
 join bonus2_card_player_keys ck on ck.card_id=c.id
 join player_provider_identities ls on ls.internal_player_key=ck.internal_player_key
   and ls.provider='sstats_ls' and ls.status in ('confirmed','auto_confirmed')
 join player_provider_identities sa on sa.internal_player_key=ls.internal_player_key
   and sa.provider='sstats_sa' and sa.status in ('confirmed','auto_confirmed')
   and sa.canonical_player_key=ls.canonical_player_key and sa.provider_birth_date=ls.provider_birth_date
 join player_match_stat_snapshots s on s.provider_player_id=ls.provider_player_id and s.provider='sstats_ls'
   and s.is_latest and s.played and s.match_date between se.starts_on and se.ends_on
 join bonus2_match_links b on b.game->>'flashId'=s.provider_match_id and b.revoked_at is null
   and s.provider_team_id in (b.game#>>'{homeTeam,flashId}',b.game#>>'{awayTeam,flashId}')
 join matches m on m.id=b.match_id and m.status='FT' and m.provider=b.provider and m.external_id=b.external_id
   and m.kickoff_utc=b.kickoff and m.home_name=b.home_name and m.away_name=b.away_name and m.league_code=b.league_code
   and b.game->>'homeResult'=m.home_score::text and b.game->>'awayResult'=m.away_score::text
 join bonus2_protocol_queue q on q.match_id=m.id
 where ci.owner_id=${profile} and ci.season_id=${season}
   and not exists(select from player_provider_identities x where x.provider=ls.provider
     and x.provider_player_id=ls.provider_player_id and x.status in ('confirmed','auto_confirmed')
     and x.canonical_player_key is distinct from ls.canonical_player_key)
 ${matchId?sql`and m.id=${matchId}`:sql``}
 order by m.kickoff_utc desc,ci.id`;
 return mergeForms(personal,rows);
}
