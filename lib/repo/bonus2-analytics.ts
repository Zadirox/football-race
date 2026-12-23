import { db } from '@/lib/db';
import { buildIntelligence, type DryRunRow } from '@/lib/bonus2/football-intelligence/fixture';
import { computeTeamOfWeekFromRows } from '@/lib/bonus2/team-of-week';

export async function loadBonusAnalytics(profileId?: string, seasonId?: string) {
  type Row = DryRunRow & { home: string; away: string; dateUtc: number };
  const rows = !profileId || !seasonId ? [] : await db()<Row[]>`
    select m.id::text as "matchKey", m.home_name as home, m.away_name as away,
      extract(epoch from m.kickoff_utc)::int as "dateUtc", c.player_name as "playerName",
      coalesce(nt.name,c.nationality) as "teamName", e.position_group as position, e.card_rarity as rarity,
      e.provider_player_id as "providerPlayerId", true as mapped, e.participated as played,
      (e.source_stats->>'minutesPlayed')::float as "minutesPlayed", e.status, e.max_proven_level as "maxProvenLevel",
      e.provisional_level as "provisionalLevel", e.finalizable_now as "finalizableNow",
      e.possible_higher_blocked_by_unknown as "topupPossible", e.blocked_levels as "blockedLevels",
      e.unknown_reasons as "unknownReasons", e.base_points as "newBase", e.proven_points as "newProven",
      e.provisional_points as "newProvisional", a.total_points as total, a.multiplier::float as compensation,
      0 as "oldAward", '' as file
    from player_performance_evaluations e
    join matches m on m.id=e.match_id
    join card_instances ci on ci.id=e.card_instance_id
    join cards c on c.id=ci.card_id left join national_teams nt on nt.id=c.national_team_id
    left join catchup_points_awards a on a.profile_id=e.profile_id and a.season_id=e.season_id
      and a.source_kind='card_bonus' and a.source_event_key='card_bonus:' || e.lineup_slot_id::text
      and a.engine_mode='enabled' and a.status='awarded'
    where e.season_id=${seasonId} and e.profile_id=${profileId} and e.engine_mode='enabled'
      and e.provider_player_id is not null order by m.kickoff_utc, m.id`;
  const matches = rows.map(r => ({ flashId:r.matchKey, home:r.home, away:r.away, dateUtc:r.dateUtc, statusName:'finished' }));
  return { fixture: buildIntelligence(rows, matches, true), teamOfWeek: { ...computeTeamOfWeekFromRows(rows, matches), sourceLabel: 'Оценки состава. Полнота недели не подтверждена.' } };
}
