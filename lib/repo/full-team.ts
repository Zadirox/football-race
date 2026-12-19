import type { Sql, TransactionSql } from 'postgres';

type Db = Sql | TransactionSql;

export const FULL_TEAM_MIN_PLAYERS = 11;
export const FULL_TEAM_REQUIRED_ROLES = 4;

export function isFullTeamCount(totalCards: number, totalRoles: number, ownedCards: number, ownedRoles: number): boolean {
  if (totalCards <= 0 || totalRoles <= 0) return false;
  return (totalCards >= FULL_TEAM_MIN_PLAYERS && ownedCards >= FULL_TEAM_MIN_PLAYERS && ownedRoles >= FULL_TEAM_REQUIRED_ROLES)
    || (totalCards < FULL_TEAM_MIN_PLAYERS && ownedCards >= totalCards && ownedRoles >= totalRoles);
}

/**
 * Counts complete teams for a profile (old achievement "full_teams_completed").
 * Team identity: stable ID first (club_id / national_team_id). Legacy club_name-only rows
 * are counted only when the normalized name is unambiguous (no same name bound to a club_id).
 * Player uniqueness: stable key (player_slug/player_id/external_player_id) with name fallback.
 */
export async function countFullTeamsForProfile(sql: Db, profileId: string): Promise<number> {
  const rows = await (sql as Sql)<{ cnt: number | string }[]>`
    with card_base as (
      select
        c.id,
        c.role_group,
        c.club_id,
        c.national_team_id,
        nullif(btrim(c.club_name), '') as club_name_norm,
        case
          when c.club_id is not null then 'club:' || c.club_id::text
          when c.national_team_id is not null then 'national:' || c.national_team_id::text
          when nullif(btrim(c.club_name), '') is not null then 'clubname:' || lower(btrim(c.club_name))
          else null
        end as team_key,
        case
          when c.club_id is not null or c.national_team_id is not null then true
          else false
        end as has_stable_id,
        coalesce(
          nullif(btrim(c.player_slug), ''),
          case when c.player_id is not null then 'pid:' || c.player_id::text end,
          nullif(btrim(c.external_player_id), ''),
          nullif(btrim(c.player_name), '')
        ) as player_key
      from public.cards c
    ),
    ambiguous_legacy_names as (
      -- Name-only rows are ambiguous if same normalized name exists on any club_id-backed card.
      select lower(club_name_norm) as lname
      from card_base
      where club_name_norm is not null
      group by lower(club_name_norm)
      having count(*) filter (where club_id is not null) > 0
         and count(*) filter (where club_id is null and national_team_id is null) > 0
    ),
    eligible_cards as (
      select *
      from card_base
      where team_key is not null
        and player_key is not null
        and (
          has_stable_id
          or not exists (
            select 1 from ambiguous_legacy_names a where a.lname = lower(club_name_norm)
          )
        )
    ),
    owned as (
      select distinct ec.team_key, ec.role_group, ec.player_key
      from public.card_instances ci
      join eligible_cards ec on ec.id = ci.card_id
      where ci.owner_id = ${profileId}
    ),
    owned_agg as (
      select team_key,
             count(*)::int as owned_cards,
             count(distinct role_group) filter (where role_group in ('GK','DEF','MID','FWD'))::int as owned_roles
      from owned
      group by team_key
    ),
    total_agg as (
      select team_key,
             count(distinct player_key)::int as total_cards,
             count(distinct role_group) filter (where role_group in ('GK','DEF','MID','FWD'))::int as total_roles
      from eligible_cards
      group by team_key
    )
    select count(*)::int as cnt
    from owned_agg o
    join total_agg t on t.team_key = o.team_key
    where
      (t.total_cards >= ${FULL_TEAM_MIN_PLAYERS} and o.owned_cards >= ${FULL_TEAM_MIN_PLAYERS} and o.owned_roles >= ${FULL_TEAM_REQUIRED_ROLES})
      or
      (t.total_cards < ${FULL_TEAM_MIN_PLAYERS} and t.total_roles > 0 and o.owned_cards >= t.total_cards and o.owned_roles >= t.total_roles)
  `;
  const n = rows[0]?.cnt ?? 0;
  return typeof n === 'number' ? n : Number(n) || 0;
}

export type TeamFullnessStatus = {
  teamKey: string;
  totalCards: number;
  totalRoles: number;
  ownedCards: number;
  ownedRoles: number;
  ownedCardsBefore: number;
  ownedRolesBefore: number;
  isComplete: boolean;
  wasCompleteBefore: boolean;
};

/**
 * Fullness status for a specific team (used by triumph chest candidate II).
 * Team identity: stable ID first (club_id / national_team_id). Legacy club_name-only is allowed
 * only when the normalized name is unambiguous (no same name bound to a stable ID).
 */
export async function getSpecificTeamFullnessStatus(sql: Db, args: {
  profileId: string;
  clubId?: string | null;
  nationalTeamId?: string | null;
  legacyClubName?: string | null;
  /** Exclude this card_id from "before" snapshot (the just-received card). */
  excludeCardIdForBefore?: string | null;
}): Promise<TeamFullnessStatus | null> {
  const clubId = (args.clubId ?? '').trim() || null;
  const nationalTeamId = (args.nationalTeamId ?? '').trim() || null;
  const legacyClubName = (args.legacyClubName ?? '').trim() || null;

  let teamKey: string | null = null;
  let mode: 'club_id' | 'national_id' | 'legacy_name' | null = null;
  if (clubId) { teamKey = `club:${clubId}`; mode = 'club_id'; }
  else if (nationalTeamId) { teamKey = `national:${nationalTeamId}`; mode = 'national_id'; }
  else if (legacyClubName) {
    // Allow only unambiguous legacy name binding.
    const ambiguous = await (sql as Sql)<{ one: number }[]>`
      select 1 as one
      from public.cards c
      where nullif(btrim(c.club_name), '') is not null
        and lower(btrim(c.club_name)) = lower(${legacyClubName})
        and (c.club_id is not null or c.national_team_id is not null)
      limit 1`;
    if (ambiguous.length === 0) {
      teamKey = `clubname:${legacyClubName.toLowerCase()}`;
      mode = 'legacy_name';
    }
  }
  if (!teamKey || !mode) return null;
  const exclude = (args.excludeCardIdForBefore ?? '').trim() || null;

  const s = sql as Sql;
  const whereTeam =
    mode === 'club_id'
      ? s`c.club_id = ${clubId}::uuid`
      : mode === 'national_id'
        ? s`c.national_team_id = ${nationalTeamId}::uuid`
        : s`c.club_id is null and c.national_team_id is null and nullif(btrim(c.club_name), '') is not null and lower(btrim(c.club_name)) = lower(${legacyClubName})`;

  const rows = await s<Array<{ total_cards: number | string; total_roles: number | string; owned_cards: number | string; owned_roles: number | string; owned_cards_before: number | string; owned_roles_before: number | string }>>`
        with eligible_cards as (
          select
            c.id,
            c.role_group,
            coalesce(
              nullif(btrim(c.player_slug), ''),
              case when c.player_id is not null then 'pid:' || c.player_id::text end,
              nullif(btrim(c.external_player_id), ''),
              nullif(btrim(c.player_name), '')
            ) as player_key
          from public.cards c
          where ${whereTeam}
        ),
        total as (
          select count(distinct player_key)::int as total_cards,
                 count(distinct role_group) filter (where role_group in ('GK','DEF','MID','FWD'))::int as total_roles
          from eligible_cards
          where player_key is not null
        ),
        owned_now as (
          select count(distinct ec.player_key)::int as owned_cards,
                 count(distinct ec.role_group) filter (where ec.role_group in ('GK','DEF','MID','FWD'))::int as owned_roles
          from public.card_instances ci
          join eligible_cards ec on ec.id = ci.card_id
          where ci.owner_id = ${args.profileId}
            and ec.player_key is not null
        ),
        owned_before as (
          select count(distinct ec.player_key)::int as owned_cards,
                 count(distinct ec.role_group) filter (where ec.role_group in ('GK','DEF','MID','FWD'))::int as owned_roles
          from public.card_instances ci
          join eligible_cards ec on ec.id = ci.card_id
          where ci.owner_id = ${args.profileId}
            and ec.player_key is not null
            and (${exclude}::uuid is null or ci.card_id <> ${exclude}::uuid)
        )
        select t.total_cards, t.total_roles,
               n.owned_cards, n.owned_roles,
               b.owned_cards as owned_cards_before, b.owned_roles as owned_roles_before
        from total t, owned_now n, owned_before b`;

  const st = rows[0];
  if (!st) return null;
  const totalCards = Number(st.total_cards) || 0;
  const totalRoles = Number(st.total_roles) || 0;
  const ownedCards = Number(st.owned_cards) || 0;
  const ownedRoles = Number(st.owned_roles) || 0;
  const ownedCardsBefore = Number(st.owned_cards_before) || 0;
  const ownedRolesBefore = Number(st.owned_roles_before) || 0;
  return {
    teamKey,
    totalCards,
    totalRoles,
    ownedCards,
    ownedRoles,
    ownedCardsBefore,
    ownedRolesBefore,
    isComplete: isFullTeamCount(totalCards, totalRoles, ownedCards, ownedRoles),
    wasCompleteBefore: isFullTeamCount(totalCards, totalRoles, ownedCardsBefore, ownedRolesBefore),
  };
}
