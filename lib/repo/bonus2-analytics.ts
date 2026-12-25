import { collectionForms } from './bonus2-form';
import { db } from '@/lib/db';
import { buildIntelligence, type DryRunRow } from '@/lib/bonus2/football-intelligence/fixture';
import { computeTeamOfWeekFromRows } from '@/lib/bonus2/team-of-week';
import { evaluatePerformance } from '@/lib/bonus2/performance/evaluator';
import { getRulesConfig } from '@/lib/bonus2/performance/config';
import type { CardRarity, NormalizedPlayerMatchStats, PerformancePosition } from '@/lib/bonus2/performance/types';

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
  const {seasonRows,weekMatches,autoCoveredWeeks,coverageByWeek}=await loadSeasonPerformances(seasonId);
  const publicationApproved=new Set(seasonRows.flatMap(r=>r.approved?[r.approved]:[]));
  const approvedWeeks=new Set([...publicationApproved, ...(autoCoveredWeeks ?? [])]);
  const week=computeTeamOfWeekFromRows(seasonRows,weekMatches,new Date().toISOString(),{approvedWeeks});
  // Обогащаем фактами покрытия (без ослабления критериев).
  for (const w of week.weeks) {
    const cov = coverageByWeek?.get(w.weekKey);
    if (cov) {
      const filled = w.slots.filter(s=>s.player).length;
      const missingPos = w.slots.filter(s=>!s.player).map(s=>s.slot);
      const coverageFact = `Полнота статистики матчей недели: ${cov.covered}/${cov.in_scope} обработано, без подтверждённой статистики: ${cov.missing}. Кандидатов: ${w.totalConfirmedCandidates}. Слотов заполнено: ${filled}/11${missingPos.length?`. Нет кандидата: ${missingPos.join(', ')}`:''}.`;
      w.coverageNote = w.status === 'final' ? w.coverageNote : `${coverageFact} ${w.coverageNote}`;
      w.note = w.status === 'final' ? w.note : `${coverageFact} ${w.note}`;
    }
  }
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
      // preview сохраняем (не публикуем)
    }
  }
  const fixture=buildIntelligence(rows,matches,true);
  if(profileId && seasonId) fixture.forms=await collectionForms(profileId,seasonId,fixture.forms);
  return {fixture,teamOfWeek:{...week,source:'real' as const,
    sourceLabel:'Общий каталог футболистов игры: подтверждённые данные статистики из базы (без новых запросов к SStats). Публикация только при подтверждённой полной статистике недели.'}};
}

type SeasonRow = {
  matchKey: string; providerPlayerId: string | null; playerName: string; teamName: string | null;
  position: PerformancePosition; mapped: boolean; played: boolean | null; minutesPlayed: number | null;
  status: DryRunRow['status']; maxProvenLevel: DryRunRow['maxProvenLevel']; finalizableNow: boolean;
  home: string; away: string; dateUtc: number; approved?: string | null; receipt?: string | null;
};

export async function loadSeasonPerformances(seasonId?:string){
  if(!seasonId) return {seasonRows:[] as SeasonRow[], weekMatches:[] as {flashId:string;home:string;away:string;dateUtc:number;statusName:string}[], autoCoveredWeeks:new Set<string>(), coverageByWeek:new Map<string,{week_start:string;in_scope:number;covered:number;missing:number}>()};

  // Источник: подтверждённые данные статистики SStats (уже в БД) по всем матчам недели в игровом охвате.
  // Каталог: игроки игры, сопоставленные с provider_player_id (через оценки/каталог карт),
  // не только карточки, выставленные участниками в конкретную неделю.
  const raw = await db()<Array<{
    matchKey:string; home:string; away:string; dateUtc:number;
    playerName:string; teamName:string|null; position:string; providerPlayerId:string;
    played:boolean|null; minutesPlayed:number|null; stats:unknown;
    approved:string|null; receipt:string|null;
  }>>`
    with known as (
      select distinct on (e.provider_player_id)
        e.provider_player_id,
        c.player_name,
        coalesce(nt.name,c.club_name,c.nationality) as team_name
      from player_performance_evaluations e
      join card_instances ci on ci.id=e.card_instance_id
      join cards c on c.id=ci.card_id
      left join national_teams nt on nt.id=c.national_team_id
      where e.provider_player_id is not null
      order by e.provider_player_id, e.last_evaluated_at desc nulls last, e.id desc
    )
    select distinct on (m.id, s.provider_player_id)
      m.id::text as "matchKey",
      m.home_name as home,
      m.away_name as away,
      extract(epoch from m.kickoff_utc)::int as "dateUtc",
      coalesce(nullif(s.player_name,''), k.player_name, 'Игрок ' || s.provider_player_id) as "playerName",
      coalesce(nullif(s.provider_team_name,''), k.team_name) as "teamName",
      coalesce(s.position_group, (s.stats_normalized->>'positionGroup'), 'MID') as position,
      s.provider_player_id as "providerPlayerId",
      s.played as played,
      s.minutes_played::float as "minutesPlayed",
      s.stats_normalized as stats,
      pub.week_start::text as approved,
      pub.coverage_evidence as receipt
    from player_match_stat_snapshots s
    join bonus2_match_links l on l.game->>'flashId'=s.provider_match_id and l.revoked_at is null
    join matches m on m.id=l.match_id
    join matchday_matches mm on mm.match_id=m.id and mm.in_scope
    join matchdays md on md.id=mm.matchday_id and md.season_id=${seasonId}
    join known k on k.provider_player_id=s.provider_player_id
    join bonus2_week_review w on w.season_id=md.season_id and w.week_start=date_trunc('week',m.kickoff_utc at time zone 'Europe/Moscow')::date
    left join bonus2_week_publications pub on w.covered and pub.season_id=w.season_id
      and pub.week_start=w.week_start and pub.approved_version=w.version and pub.approved_at<=now()
    where s.is_latest and s.validation_status='valid' and s.provider_player_id is not null
    order by m.id, s.provider_player_id, s.snapshot_version desc, s.last_seen_at desc nulls last, s.id desc`;

  const rules = getRulesConfig();
  const seasonRows: SeasonRow[] = raw.map((r) => {
    const position = (['GK','DEF','MID','FWD'].includes(r.position) ? r.position : 'MID') as PerformancePosition;
    const stats = (r.stats && typeof r.stats === 'object') ? (r.stats as NormalizedPlayerMatchStats) : null;
    // Для команды недели rarity не влияет на отбор; используем common как нейтральное значение.
    const ev = evaluatePerformance({ stats, position, rarity: 'common' as CardRarity, rules });
    return {
      matchKey: r.matchKey,
      providerPlayerId: r.providerPlayerId,
      playerName: r.playerName,
      teamName: r.teamName,
      position,
      mapped: true,
      played: ev.participated ?? r.played,
      minutesPlayed: typeof r.minutesPlayed === 'number' ? r.minutesPlayed : (stats?.minutesPlayed ?? null),
      status: ev.status,
      maxProvenLevel: ev.maxProvenLevel,
      finalizableNow: ev.finalizableNow,
      home: r.home,
      away: r.away,
      dateUtc: r.dateUtc,
      approved: r.approved,
      receipt: r.receipt,
    };
  });
  const weekMatches=raw.map(r=>({flashId:r.matchKey,home:r.home,away:r.away,dateUtc:r.dateUtc,statusName:'finished'}));
  // dedupe weekMatches
  const seen=new Set<string>();
  const uniqMatches=weekMatches.filter(m=>{ if(seen.has(m.flashId)) return false; seen.add(m.flashId); return true; });

  // Объективная полнота: все матчи недели в игровом охвате имеют подтверждённую статистику.
  const coverageRows = await db()<Array<{week_start:string; in_scope:number; covered:number; missing:number}>>`
    select w.week_start::text,
      count(distinct m.id)::int as in_scope,
      count(distinct m.id) filter (where s_ok.provider_match_id is not null)::int as covered,
      count(distinct m.id) filter (where s_ok.provider_match_id is null)::int as missing
    from bonus2_week_review w
    join matchdays md on md.season_id=w.season_id
    join matchday_matches mm on mm.matchday_id=md.id and mm.in_scope
    join matches m on m.id=mm.match_id and date_trunc('week',m.kickoff_utc at time zone 'Europe/Moscow')::date=w.week_start
    left join bonus2_match_links l on l.match_id=m.id and l.revoked_at is null
    left join lateral (
      select ps.provider_match_id from player_match_stat_snapshots ps
      where ps.provider_match_id=l.game->>'flashId' and ps.is_latest and ps.validation_status='valid'
      limit 1
    ) s_ok on true
    where w.season_id=${seasonId}
    group by w.week_start
  `;
  const autoCoveredWeeks = new Set(coverageRows.filter(r => r.in_scope > 0 && r.missing === 0).map(r => r.week_start));
  const coverageByWeek = new Map(coverageRows.map(r => [r.week_start, r]));

  return {seasonRows, weekMatches: uniqMatches, autoCoveredWeeks, coverageByWeek};
}
