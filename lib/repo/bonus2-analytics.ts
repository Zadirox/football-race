import { collectionForms } from './bonus2-form';
import { db } from '@/lib/db';
import { buildIntelligence, type DryRunRow } from '@/lib/bonus2/football-intelligence/fixture';
import { computeTeamOfWeekFromRows } from '@/lib/bonus2/team-of-week';

export async function loadBonusAnalytics(profileId?: string, seasonId?: string) {
  type Row = DryRunRow & { home: string; away: string; dateUtc: number };
  const rows = !profileId || !seasonId ? [] : await db()<Row[]>`
    select distinct on (e.lineup_slot_id) m.id::text as "matchKey", m.home_name as home, m.away_name as away,
      extract(epoch from m.kickoff_utc)::int as "dateUtc", c.player_name as "playerName",
      coalesce(nt.name,c.club_name,c.nationality) as "teamName", e.position_group as position, e.card_rarity as rarity,
      e.provider_player_id as "providerPlayerId", true as mapped, e.participated as played,
      (e.source_stats->>'rating')::float as rating,(e.source_stats->>'goals')::int as goals,
      (e.source_stats->>'assists')::int as assists,(e.source_stats->>'shotsOnTarget')::int as shots,
      (e.source_stats->>'minutesPlayed')::float as "minutesPlayed", e.status, e.max_proven_level as "maxProvenLevel",
      e.provisional_level as "provisionalLevel", (e.finalizable_now and e.finalized_at is not null) as "finalizableNow",
      e.possible_higher_blocked_by_unknown as "topupPossible", e.blocked_levels as "blockedLevels",
      e.unknown_reasons as "unknownReasons", e.base_points as "newBase", e.proven_points as "newProven",
      e.provisional_points as "newProvisional", a.total_points as total, a.multiplier::float as compensation,
      0 as "oldAward", '' as file,
      e.engine_mode as "engineMode"
    from player_performance_evaluations e
    join matches m on m.id=e.match_id
    join card_instances ci on ci.id=e.card_instance_id
    join cards c on c.id=ci.card_id left join national_teams nt on nt.id=c.national_team_id
    left join catchup_points_awards a on a.profile_id=e.profile_id and a.season_id=e.season_id
      and a.source_kind='card_bonus' and a.source_event_key='card_bonus:' || e.lineup_slot_id::text
      and a.engine_mode='enabled' and a.status='awarded'
    where e.season_id=${seasonId} and e.profile_id=${profileId} and e.engine_mode in ('enabled','shadow')
      and (e.engine_mode='enabled' or not exists(select 1 from player_performance_evaluations paid
        where paid.lineup_slot_id=e.lineup_slot_id and paid.match_id=e.match_id and paid.engine_mode='enabled'))
      and e.provider_player_id is not null order by e.lineup_slot_id,e.last_evaluated_at desc,e.id desc`;
  rows.sort((a,b)=>a.dateUtc-b.dateUtc||a.matchKey.localeCompare(b.matchKey));
  const matches = rows.map(r => ({ flashId:r.matchKey, home:r.home, away:r.away, dateUtc:r.dateUtc, statusName:'finished' }));
  // Личная история и сезонная выборка не смешиваются. Одно выступление
  // футболиста учитывается один раз независимо от числа владельцев карты.
  const {seasonRows,weekMatches}=await loadSeasonPerformances(seasonId);
  const approvedWeeks=new Set(seasonRows.flatMap(r=>r.approved?[r.approved]:[]));
  const week=computeTeamOfWeekFromRows(seasonRows,weekMatches,new Date().toISOString(),{approvedWeeks});
  // Результат пересчёта после изменения исходных данных не наследует старое одобрение.
  for(const w of week.weeks){
    if(w.status!=='final')continue;
    const receipt=seasonRows.find(r=>r.approved===w.weekKey)?.receipt;
    if(!receipt?.startsWith('{"evidence":'))continue; // Поддержка прежних текстовых подтверждений
    let valid=false;
    try{
      const stored=JSON.parse(receipt);
      valid=stored.criteria===week.criteriaVersion && stored.formation===w.formation &&
        JSON.stringify(stored.slots)===JSON.stringify(w.slots);
    }catch{}
    if(!valid){
      w.status='insufficient_data';w.coverageStatus='incomplete';
      w.coverageNote='Состав изменился и ожидает повторного подтверждения.';
      w.slots=w.slots.map(s=>({...s,player:null}));
    }
  }
  const fixture=buildIntelligence(rows,matches,true);
  if(profileId && seasonId) fixture.forms=await collectionForms(profileId,seasonId,fixture.forms);
  return {fixture,teamOfWeek:{...week,source:'real' as const,
    sourceLabel:'Оценки сезона. Публикация после проверки полноты недели.'}};
}

export async function loadSeasonPerformances(seasonId?:string){
  type Row=DryRunRow & {home:string;away:string;dateUtc:number};
  const seasonRows = !seasonId ? [] : await db()<(Row & {approved:string|null;receipt:string|null})[]>`
    select distinct on (m.id,e.provider_player_id) m.id::text as "matchKey",
      m.home_name as home,m.away_name as away,extract(epoch from m.kickoff_utc)::int as "dateUtc",
      c.player_name as "playerName",coalesce(c.club_name,c.nationality) as "teamName",
      e.position_group as position,e.provider_player_id as "providerPlayerId",
      e.participated as played,(e.source_stats->>'minutesPlayed')::float as "minutesPlayed",
      e.status,e.max_proven_level as "maxProvenLevel",e.finalizable_now as "finalizableNow",
      pub.week_start::text as approved,pub.coverage_evidence as receipt
    from player_performance_evaluations e join matches m on m.id=e.match_id
    join matchday_matches mm on mm.match_id=m.id and mm.matchday_id=e.matchday_id and mm.in_scope
    join card_instances ci on ci.id=e.card_instance_id join cards c on c.id=ci.card_id
    join bonus2_week_review w on w.season_id=e.season_id and w.week_start=date_trunc('week',m.kickoff_utc at time zone 'Europe/Moscow')::date
    left join bonus2_week_publications pub on w.covered and pub.season_id=w.season_id
      and pub.week_start=w.week_start and pub.approved_version=w.version and pub.approved_at<=now()
    where e.season_id=${seasonId} and e.engine_mode='enabled' and e.finalized_at is not null
      and e.status='resolved' and e.provider_player_id is not null
    order by m.id,e.provider_player_id,c.id,e.id`;
  const weekMatches=seasonRows.map(r=>({flashId:r.matchKey,home:r.home,away:r.away,dateUtc:r.dateUtc,statusName:'finished'}));
  return {seasonRows,weekMatches};
}
