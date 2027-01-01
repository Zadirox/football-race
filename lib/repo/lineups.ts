import { db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { canSlotCard, type LineupSlotKind } from '@/lib/game/cards';
import { getLineupCardMatchSide, isClubContestMatch } from '@/lib/game/lineup-eligibility';
import { teamDisplay } from '@/lib/data/team-names';
import { gameDateOf, mskParts, shiftGameDate } from '@/lib/time';
import type { LineupSlotView, MatchLineupView, MatchView, OwnedCardView } from '@/lib/types';

import { collectionForms } from './bonus2-form';
type DbClient = ReturnType<typeof db>;

type MatchRow = {
  id: string;
  matchday_id: string;
  season_id: string;
  kickoff_utc: string | Date;
  status: string;
  home_name: string;
  home_logo: string | null;
  away_name: string;
  away_logo: string | null;
  home_score: number | null;
  away_score: number | null;
  league_code: string | null;
  league_title: string | null;
  provider: string | null;
};

type SlotRow = {
  id: string;
  match_id: string;
  matchday_id: string;
  slot: LineupSlotKind;
  card_instance_id: string;
  card_id: string;
  set_id: string;
  set_kind: string;
  player_name: string;
  nationality: string | null;
  club_name: string | null;
  club_id: string | null;
  national_team_name: string | null;
  national_team_slug: string | null;
  role_group: string | null;
  position: string | null;
  rating: number | string | null;
  photo_url: string | null;
  rarity: string;
  obtained_at: string | Date;
  bonus_awarded: boolean | null;
  bonus_points: number | string | null;
  bonus_method: string | null;
  bonus_result_id: string | null;
  bonus_awarded_at: string | Date | null;
  se_bonus_points: number | string | null;
  se_bonus_event_id: string | null;
  se_bonus_created_at: string | Date | null;
  has_protocol: boolean;
  performance_stats: LineupSlotView['performanceStats'];
  eval_id: string | null;
  eval_proven_multiplier: number | string | null;
  eval_awarded_points: number | string | null;
  eval_status: string | null;
  eval_finalized_at: string | Date | null;
  compensation_multiplier: number | string | null;
};

type CardInstanceRow = {
  id: string;
  owner_id: string;
  season_id: string;
  card_id: string;
  set_id: string;
  set_kind: string;
  player_name: string;
  nationality: string | null;
  club_name: string | null;
  club_id: string | null;
  role_group: string | null;
  position: string | null;
  rating: number | string | null;
  photo_url: string | null;
  rarity: string;
  national_team_id: string | null;
  national_team_name: string | null;
  national_team_slug: string | null;
};

type MatchContextRow = {
  id: string;
  season_id: string;
  matchday_id: string;
  league_code: string | null;
  kickoff_utc: string | Date;
  status: string;
  home_name: string;
  away_name: string;
};

const LINEUP_SLOTS: readonly LineupSlotKind[] = ['GK', 'OF1', 'OF2'];

function toIso(value: string | Date | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function asRoleGroup(value: string | null): 'GK' | 'DEF' | 'MID' | 'FWD' {
  if (value === 'GK' || value === 'DEF' || value === 'MID' || value === 'FWD') return value;
  return 'MID';
}

function asRarity(value: string): 'common' | 'rare' | 'epic' | 'legend' {
  if (value === 'common' || value === 'rare' || value === 'epic' || value === 'legend') return value;
  return 'common';
}

function normalizeTeamString(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalTeamName(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  // teamDisplay maps known aliases to canonical display name (RU in this project).
  const display = teamDisplay(raw).name;
  return normalizeTeamString(display) || normalizeTeamString(raw);
}

function teamCandidates(values: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>();
  for (const value of values) {
    const rawNorm = normalizeTeamString(value);
    const canon = canonicalTeamName(value);
    if (rawNorm) out.add(rawNorm);
    if (canon) out.add(canon);
  }
  out.delete('');
  return out;
}

function setsIntersect(a: Set<string>, b: Set<string>): boolean {
  for (const v of a) if (b.has(v)) return true;
  return false;
}

/**
 * Deterministic card-to-side matcher for lineups.
 * Stage 4 MVP (D4.1=A): club contests match club cards by club entity/whitelist aliases;
 * national contests keep existing national team matching. Fail closed.
 */
export function matchCardToMatchSide(params: {
  homeName: string;
  awayName: string;
  leagueCode?: string | null;
  card: {
    setKind?: 'national' | 'club' | string | null;
    nationalTeamName: string | null;
    nationalTeamSlug: string | null;
    nationality: string | null;
    clubId?: string | null;
    clubName?: string | null;
  };
}): 'home' | 'away' {
  const side = getLineupCardMatchSide(
    {
      setKind:
        params.card.setKind === 'club'
          ? 'club'
          : params.card.setKind === 'national'
            ? 'national'
            : params.card.clubId || params.card.clubName
              ? 'club'
              : 'national',
      nationalTeam: params.card.nationalTeamName ?? '',
      nationalTeamSlug: params.card.nationalTeamSlug,
      nationality: params.card.nationality,
      clubId: params.card.clubId ?? null,
      clubName: params.card.clubName ?? null,
    },
    { homeName: params.homeName, awayName: params.awayName, leagueCode: params.leagueCode ?? null },
  );

  if (side) return side;

  if (isClubContestMatch({ leagueCode: params.leagueCode ?? null })) {
    throw new AppError('INVALID_INPUT', 'Карточка клуба не подходит к этому матчу');
  }

  const home = teamCandidates([params.homeName]);
  const away = teamCandidates([params.awayName]);
  const cardTeams = teamCandidates([
    params.card.nationalTeamName,
    params.card.nationality,
    params.card.nationalTeamSlug,
  ]);
  const homeMatch = setsIntersect(cardTeams, home);
  const awayMatch = setsIntersect(cardTeams, away);
  if (homeMatch && awayMatch) {
    throw new AppError('INVALID_INPUT', 'Название команды карточки совпадает с обеими командами матча');
  }
  throw new AppError('INVALID_INPUT', 'Карточка не подходит к этому матчу');
}

function isLockedKickoff(kickoffUtc: string | Date): boolean {
  return Date.now() >= new Date(kickoffUtc).getTime();
}

function toMatchStatus(status: string): MatchView['status'] {
  if (
    status === 'NS' ||
    status === 'LIVE' ||
    status === 'HT' ||
    status === 'FT' ||
    status === 'PST' ||
    status === 'CANC' ||
    status === 'ABD'
  ) {
    return status;
  }
  return 'NS';
}

function mapOwnedCardFromSlot(row: SlotRow): OwnedCardView {
  return {
    id: row.card_id,
    instanceId: row.card_instance_id,
    obtainedAt: toIso(row.obtained_at),
    playerName: row.player_name,
    nationalTeam: row.national_team_name ?? row.club_name ?? row.nationality ?? '',
    nationalTeamSlug: row.national_team_slug,
    clubId: row.club_id,
    clubName: row.club_name,
    setId: row.set_id,
    setKind: row.set_kind === 'club' ? 'club' : 'national',
    roleGroup: asRoleGroup(row.role_group),
    position: row.position ?? null,
    rating: toNumber(row.rating),
    photoUrl: row.photo_url,
    rarity: asRarity(row.rarity),
  };
}

function emptySlots(matchId: string): LineupSlotView[] {
  return LINEUP_SLOTS.map((slot) => ({ matchId, slot, card: null, bonusPoints: null, bonusAwarded: false, bonusMethod: null }));
}

export async function listLineupMatches(
  seasonId: string,
  opts?: { date?: string; scouting?: boolean },
  sql: DbClient = db(),
): Promise<MatchLineupView[]> {
  const now = new Date();
  const targetDate = opts?.date ?? gameDateOf(now);
  const { year, month, day } = mskParts(now);
  const calendarDate = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
  const tomorrow = shiftGameDate(calendarDate, 1);
  let rows = await sql<MatchRow[]>`
    select distinct
           m.id,
           md.id as matchday_id,
           md.season_id,
           m.kickoff_utc,
           m.status,
           m.home_name,
           m.home_logo,
           m.away_name,
           m.away_logo,
           m.home_score,
           m.away_score,
           m.league_code,
           m.league_title,
           m.provider
      from matchday_matches mm
      join matchdays md on md.id = mm.matchday_id
      join matches m on m.id = mm.match_id
     where md.season_id = ${seasonId}
       and ${opts?.scouting ? sql`m.kickoff_utc>now() and m.status='NS'`
         : opts?.date ? sql`md.game_date = ${targetDate}::date`
         : sql`(md.game_date = ${targetDate}::date or (
             md.game_date > ${targetDate}::date and md.game_date <= ${tomorrow}::date
             and m.status='NS' and m.kickoff_utc > now()
             and (m.kickoff_utc at time zone 'Europe/Moscow')::date <= ${tomorrow}::date
           ))`}
       and mm.in_scope
     order by m.kickoff_utc asc, m.id asc
  `;

  // Fallback (option A): if no matches for today, show the nearest next open matchday with matches.
  if (rows.length === 0 && !opts?.date && !opts?.scouting) {
    const [next] = await sql<{ game_date: string }[]>`
      select md.game_date::text as game_date
        from matchday_matches mm
        join matchdays md on md.id = mm.matchday_id
       where md.season_id = ${seasonId}
         and md.game_date >= ${targetDate}::date
         and md.opens_at <= now()
         and mm.in_scope
       order by md.game_date asc
       limit 1
    `;
    if (next?.game_date && next.game_date !== targetDate) {
      rows = await sql<MatchRow[]>`
        select distinct
               m.id,
               md.id as matchday_id,
               md.season_id,
               m.kickoff_utc,
               m.status,
               m.home_name,
               m.home_logo,
               m.away_name,
               m.away_logo,
               m.home_score,
               m.away_score,
               m.league_code,
               m.league_title,
               m.provider
          from matchday_matches mm
          join matchdays md on md.id = mm.matchday_id
          join matches m on m.id = mm.match_id
         where md.season_id = ${seasonId}
           and md.game_date = ${next.game_date}::date
           and mm.in_scope
         order by m.kickoff_utc asc, m.id asc
      `;
    }
  }

  return rows.map((row) => ({
    matchId: row.id,
    matchdayId: row.matchday_id,
    leagueCode: row.league_code,
    homeName: row.home_name,
    homeLogo: row.home_logo,
    awayName: row.away_name,
    awayLogo: row.away_logo,
    kickoffUtc: toIso(row.kickoff_utc),
    status: toMatchStatus(row.status),
    locked: isLockedKickoff(row.kickoff_utc),
    slots: emptySlots(row.id),
  }));
}

export async function getMyLineup(
  matchId: string,
  profileId: string,
  seasonId?: string,
  sql: DbClient = db(),
): Promise<LineupSlotView[]> {
  const rows = await sql<SlotRow[]>`
    select ls.id,
           ls.match_id,
           ls.matchday_id,
           ls.slot,
           ls.card_instance_id,
           c.id as card_id,
           c.set_id,
           cs.kind as set_kind,
           c.player_name,
           c.nationality,
           c.club_name,
           c.club_id,
           nt.name as national_team_name,
           nt.slug as national_team_slug,
           c.role_group,
           c.position,
           c.rating,
           c.photo_url,
           c.rarity,
           ci.created_at as obtained_at,
           lcr.id::text as bonus_result_id,
           lcr.awarded as bonus_awarded,
           lcr.points as bonus_points,
           lcr.method as bonus_method,
           lcr.awarded_at as bonus_awarded_at,
           se.points as se_bonus_points,
           se.id::text as se_bonus_event_id,
           se.created_at as se_bonus_created_at,
           exists(select from bonus2_protocol_queue q where q.match_id=ls.match_id and q.protocol is not null) as has_protocol,
           (select jsonb_build_object('rating',v.source_stats->'rating','minutes',v.source_stats->'minutesPlayed',
              'goals',v.source_stats->'goals','assists',v.source_stats->'assists','shots',v.source_stats->'shotsOnTarget',
              'stable',v.finalizable_now and v.finalized_at is not null)
            from player_performance_evaluations v
            where v.lineup_slot_id=ls.id and v.match_id=ls.match_id and v.profile_id=ls.profile_id
              and v.card_instance_id=ls.card_instance_id and v.season_id=ls.season_id and v.engine_mode in ('shadow','enabled')
            order by (v.engine_mode='enabled') desc,v.last_evaluated_at desc limit 1) as performance_stats,
           ppe.id::text as eval_id,
           ppe.proven_multiplier as eval_proven_multiplier,
           ppe.awarded_points as eval_awarded_points,
           ppe.status as eval_status,
           ppe.finalized_at as eval_finalized_at,
           cpa.multiplier as compensation_multiplier
      from lineup_slots ls
      join card_instances ci on ci.id = ls.card_instance_id
      join cards c on c.id = ci.card_id
      join card_sets cs on cs.id = c.set_id
      left join national_teams nt on nt.id = c.national_team_id
      left join lineup_card_results lcr on lcr.lineup_slot_id = ls.id
      left join lateral (
        select se0.id, se0.points, se0.created_at
          from score_events se0
         where se0.profile_id = ls.profile_id
           and se0.season_id = ls.season_id
           and se0.kind = 'lineup_bonus'
           and se0.ref_table = 'lineup_slot'
           and se0.ref_id = ls.id
         order by se0.created_at desc
         limit 1
      ) se on true
      left join lateral (
        select ppe0.id, case when ppe0.awarded_points=ppe0.proven_points then ppe0.proven_multiplier else ppe0.provisional_multiplier end as proven_multiplier, ppe0.awarded_points, ppe0.status, ppe0.finalized_at
          from player_performance_evaluations ppe0
         where ppe0.lineup_slot_id = ls.id
           and ppe0.match_id = ls.match_id and ppe0.engine_mode = 'enabled'
           and ppe0.profile_id = ls.profile_id and ppe0.season_id = ls.season_id and ppe0.card_instance_id = ls.card_instance_id
         order by ppe0.last_evaluated_at desc
         limit 1
      ) ppe on true
      left join lateral (
        select cpa0.multiplier
          from catchup_points_awards cpa0
         where cpa0.profile_id = ls.profile_id
           and cpa0.season_id = ls.season_id
           and cpa0.source_kind = 'card_bonus' and cpa0.engine_mode = 'enabled' and cpa0.status = 'awarded'
           and cpa0.source_event_key = 'card_bonus:' || ls.id::text
         order by cpa0.created_at desc
         limit 1
      ) cpa on true
     where ls.match_id = ${matchId}
       and ls.profile_id = ${profileId}
       ${seasonId ? sql`and ls.season_id = ${seasonId}` : sql``}
     order by case ls.slot when 'GK' then 1 when 'OF1' then 2 else 3 end
  `;

  if(seasonId && rows.some(r=>r.has_protocol && !r.performance_stats)){
    const forms=await collectionForms(profileId,seasonId,[],sql,matchId);
    for(const row of rows){
      if(row.performance_stats)continue;
      const m=forms.find(f=>f.instanceIds?.includes(row.card_instance_id))?.lastMatches[0];
      if(m)row.performance_stats={rating:m.rating,minutes:m.minutesPlayed,goals:m.goals??null,
        assists:m.assists??null,shots:m.shots??null,stable:m.status==='confirmed'};
    }
  }
  const bySlot = new Map<LineupSlotKind, SlotRow>();
  for (const row of rows) bySlot.set(row.slot as LineupSlotKind, row);

  return LINEUP_SLOTS.map((slot) => {
    const row = bySlot.get(slot);
    if (!row) return { matchId, slot, card: null, bonusPoints: null, bonusAwarded: false, bonusMethod: null, bonusEventId: null, performanceMultiplier: null, compensationMultiplier: null, bonusAwardedAt: null, bonusSource: null };
    const method = row.bonus_method === 'auto' || row.bonus_method === 'manual' ? row.bonus_method : null;
    const lcrAwarded = row.bonus_awarded === true;
    const lcrPoints = row.bonus_points == null ? null : toNumber(row.bonus_points);
    const sePoints = row.se_bonus_points == null ? null : toNumber(row.se_bonus_points);
    const evalPoints = row.eval_awarded_points == null ? null : toNumber(row.eval_awarded_points);
    const perfMult = row.eval_proven_multiplier == null ? null : toNumber(row.eval_proven_multiplier);
    const compMult = row.compensation_multiplier == null ? null : toNumber(row.compensation_multiplier);

    // Unified read: prefer confirmed legacy lineup_card_results; fallback to unified score_event/evaluation.
    const unifiedAwarded = sePoints != null && sePoints > 0 && evalPoints === sePoints;
    const bonusAwarded = lcrAwarded || unifiedAwarded;
    const bonusPoints = lcrAwarded ? lcrPoints : unifiedAwarded ? sePoints : null;
    const bonusEventId = row.bonus_result_id ?? row.se_bonus_event_id ?? (row.eval_id ? `eval:${row.eval_id}` : null);
    const bonusAwardedAt = row.bonus_awarded_at ? toIso(row.bonus_awarded_at) : (row.se_bonus_created_at ? toIso(row.se_bonus_created_at) : (row.eval_finalized_at ? toIso(row.eval_finalized_at) : null));
    const bonusSource = unifiedAwarded ? 'unified' : lcrAwarded ? 'legacy' : null;

    return {
      matchId,
      slot,
      card: mapOwnedCardFromSlot(row),
      bonusAwarded,
      bonusPoints,
      bonusMethod: method ?? (unifiedAwarded ? 'auto' : null),
      bonusEventId,
      performanceStats: row.performance_stats,
      performanceMultiplier: unifiedAwarded ? perfMult : null,
      compensationMultiplier: compMult,
      bonusAwardedAt,
      bonusSource,
    };
  });
}

export async function upsertLineupSlot(
  input: {
    profileId: string;
    matchId: string;
    slot: LineupSlotKind;
    cardInstanceId: string;
    seasonId?: string;
  },
  sql: DbClient = db(),
): Promise<LineupSlotView[]> {
  if (!LINEUP_SLOTS.includes(input.slot)) {
    throw new AppError('INVALID_INPUT', 'Некорректный слот состава');
  }

  await sql.begin(async (tx) => {
    const client = tx as unknown as DbClient;

    const [match] = await client<MatchContextRow[]>`
      select m.id,
             mm.matchday_id,
             md.season_id,
             m.league_code,
             m.kickoff_utc,
             m.status,
             m.home_name,
             m.away_name
        from matches m
        join matchday_matches mm on mm.match_id = m.id and mm.in_scope
        join matchdays md on md.id = mm.matchday_id
       where m.id = ${input.matchId}
         ${input.seasonId ? client`and md.season_id = ${input.seasonId}` : client``}
       order by md.game_date asc, mm.matchday_id asc
       limit 1
       for update of m
    `;
    if (!match) {
      throw new AppError('NOT_FOUND', 'Матч не найден в матчдэе');
    }

    if (isLockedKickoff(match.kickoff_utc)) {
      throw new AppError('INVALID_INPUT', 'Состав заблокирован: матч уже начался');
    }

    const [card] = await client<CardInstanceRow[]>`
      select ci.id,
             ci.owner_id,
             ci.season_id,
             c.id as card_id,
             c.set_id,
             cs.kind as set_kind,
             c.player_name,
             c.nationality,
             c.club_name,
             c.club_id,
             c.role_group,
             c.position,
             c.rating,
             c.photo_url,
             c.rarity,
             c.national_team_id,
             nt.name as national_team_name,
             nt.slug as national_team_slug
        from card_instances ci
        join cards c on c.id = ci.card_id
        join card_sets cs on cs.id = c.set_id
        left join national_teams nt on nt.id = c.national_team_id
       where ci.id = ${input.cardInstanceId}
       for update of ci
    `;
    if (!card) throw new AppError('NOT_FOUND', 'Карточка не найдена');
    if (card.owner_id !== input.profileId) throw new AppError('FORBIDDEN', 'Карточка принадлежит другому игроку');
    if (card.season_id !== match.season_id) {
      throw new AppError('INVALID_INPUT', 'Карточка должна принадлежать тому же сезону, что и матч');
    }
    if (input.seasonId && card.season_id !== input.seasonId) {
      throw new AppError('INVALID_INPUT', 'Карточка не относится к активному сезону');
    }

    const roleGroup = asRoleGroup(card.role_group);
    if (!canSlotCard({ slot: input.slot, roleGroup })) {
      throw new AppError('INVALID_INPUT', 'Карточка не подходит для выбранного слота по роли');
    }

    matchCardToMatchSide({
      homeName: match.home_name,
      awayName: match.away_name,
      leagueCode: match.league_code,
      card: {
        setKind: card.set_kind,
        nationalTeamName: card.national_team_name,
        nationalTeamSlug: card.national_team_slug,
        nationality: card.nationality,
        clubId: card.club_id,
        clubName: card.club_name,
      },
    });

    const [cardUsedElsewhere] = await client<{ slot: LineupSlotKind }[]>`
      select slot
        from lineup_slots
       where match_id = ${match.id}
         and profile_id = ${input.profileId}
         and card_instance_id = ${input.cardInstanceId}
         and slot <> ${input.slot}
       limit 1
       for update
    `;
    if (cardUsedElsewhere) {
      throw new AppError('CONFLICT', 'Эта карточка уже используется в другом слоте этого матча');
    }

    // Replace card in target slot. Removing target slot first avoids unique(card) conflicts
    // when swapping between slots across calls is not attempted (we reject card reuse above).
    await client`
      delete from lineup_slots
       where match_id = ${match.id}
         and profile_id = ${input.profileId}
         and slot = ${input.slot}
    `;

    await client`
      insert into lineup_slots (season_id, matchday_id, match_id, profile_id, card_instance_id, slot, updated_at)
      values (${match.season_id}, ${match.matchday_id}, ${match.id}, ${input.profileId}, ${input.cardInstanceId}, ${input.slot}, now())
    `;
  });

  return await getMyLineup(input.matchId, input.profileId, input.seasonId, sql);
}

export async function removeLineupSlot(
  input: { profileId: string; matchId: string; slot: LineupSlotKind },
  sql: DbClient = db(),
): Promise<LineupSlotView[]> {
  if (!LINEUP_SLOTS.includes(input.slot)) {
    throw new AppError('INVALID_INPUT', 'Недопустимый слот состава');
  }

  await sql.begin(async (tx) => {
    const client = tx as unknown as DbClient;
    const [match] = await client<{ id: string; kickoff_utc: string | Date }[]>`
      select id, kickoff_utc
        from matches
       where id = ${input.matchId}
       for update
    `;
    if (!match) throw new AppError('NOT_FOUND', 'Матч не найден');
    if (isLockedKickoff(match.kickoff_utc)) {
      throw new AppError('INVALID_INPUT', 'Состав заблокирован: матч уже начался');
    }

    await client`
      delete from lineup_slots
       where match_id = ${input.matchId}
         and profile_id = ${input.profileId}
         and slot = ${input.slot}
    `;
  });

  return await getMyLineup(input.matchId, input.profileId, undefined, sql);
}

// Alias matching brief naming style for convenience.
export const getMatchLineupSlots = getMyLineup;
