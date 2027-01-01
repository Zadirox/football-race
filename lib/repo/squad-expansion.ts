import { createHash } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import type { SquadMatch, SquadSaveResult, SquadSnapshot } from '@/components/squad-expansion/types';
import approvedIdentities from '@/lib/bonus2/apply/approved-identities.json';
import { db, type Db } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { getLineupCardMatchSide } from '@/lib/game/lineup-eligibility';
import { readDreamTransferIdentityGroups } from '@/lib/repo/dream-transfer-pack-guard';
import { blankDraft, MAIN, validateDraft, type Card, type SquadDraft, type Role } from '@/lib/squad-expansion/engine';
import { confirmedSquadProtocol, describeSquadProtocol, type FrozenCard } from '@/lib/squad-expansion/protocol';
import type { OwnedCardView } from '@/lib/types';

export const SQUAD_52_RULE = 'squad-52-shadow-v1';
export const squadPreviewEnabled = () => process.env.SQUAD_52_PREVIEW_ENABLED === 'true';

type Scope = { profileId: string; seasonId: string };
type MatchScope = Scope & { matchId: string };
type Query = Db | TransactionSql;
type Fixture = {
  id: string; home_name: string; away_name: string; home_logo: string | null; away_logo: string | null;
  league_code: string | null; league_title: string | null; status: string;
  kickoff_utc: Date; deadline_at: Date; rule_version: string;
};
type SquadOption = FrozenCard & { display: OwnedCardView };
type Current = { id: string; revision: number; draft: SquadDraft; cards: SquadOption[] };
type Owned = {
  instance_id: string; obtained_at: Date; card_id: string; set_id: string;
  set_kind: OwnedCardView['setKind']; player_id: string | null; player_name: string;
  role_group: Role | null; position: string | null; rating: number | null;
  rarity: OwnedCardView['rarity']; photo_url: string | null; club_id: string | null; club_name: string | null;
  national_team: string | null; national_team_slug: string | null; nationality: string | null;
  key: string | null; identity: string[] | null;
};

const approved = new Map<string, string[]>(Object.entries(approvedIdentities));

async function hasSquadSchema(sql: Db) {
  const [schema] = await sql<{ installed: boolean }[]>`
    select to_regclass('public.match_squad_mode_v2') is not null as installed
  `;
  return schema?.installed === true;
}

export async function listSquad52Matches(seasonId: string, matchIds: string[], sql = db()) {
  if (!matchIds.length || !await hasSquadSchema(sql)) return new Set<string>();
  const rows = await sql<{ match_id: string }[]>`
    select match_id from public.match_squad_mode_v2
    where season_id=${seasonId} and match_id=any(${matchIds}::uuid[])
  `;
  return new Set(rows.map(({ match_id }) => match_id));
}

export async function findSavedSquadSeason(matchId: string, profileId: string, sql = db()) {
  if (!await hasSquadSchema(sql)) return null;
  const [roster] = await sql<{ season_id: string }[]>`
    select season_id from public.match_squad_rosters_v2 where match_id=${matchId} and profile_id=${profileId}
  `;
  return roster?.season_id ?? null;
}

async function fixtureFor(sql: Query, scope: MatchScope, lock = false): Promise<Fixture> {
  const [fixture] = await sql<Fixture[]>`
    select m.id,m.home_name,m.away_name,m.home_logo,m.away_logo,m.league_code,m.league_title,
      m.status,m.kickoff_utc,v.deadline_at,v.rule_version
    from public.matches m join public.match_squad_mode_v2 v on v.match_id=m.id
    where m.id=${scope.matchId} and v.season_id=${scope.seasonId} and v.rule_version=${SQUAD_52_RULE}
      and exists (select 1 from public.profiles p where p.id=${scope.profileId} and p.role in ('player','admin'))
      and (exists (select 1 from public.season_players sp join public.seasons s on s.id=sp.season_id
        where sp.season_id=v.season_id and sp.profile_id=${scope.profileId} and sp.is_active and s.status='active')
      or exists (select 1 from public.match_squad_rosters_v2 r
        where r.season_id=v.season_id and r.match_id=m.id and r.profile_id=${scope.profileId}))
    ${lock ? sql`for update of m` : sql``}
  `;
  if (!fixture) throw new AppError('NOT_FOUND', 'Состав 5+2 для этого матча недоступен');
  return fixture;
}

async function canEdit(sql: Query, scope: MatchScope, fixture: Fixture) {
  const [row] = await sql<{ editable: boolean }[]>`
    select ${fixture.status}='NS'
      and ${fixture.kickoff_utc}::timestamptz=${fixture.deadline_at}::timestamptz
      and clock_timestamp() < ${fixture.deadline_at}::timestamptz
      and exists(select from public.matchday_matches mm join public.matchdays md on md.id=mm.matchday_id
        where mm.match_id=${scope.matchId} and mm.in_scope and md.season_id=${scope.seasonId})
      and exists(select from public.season_players sp join public.seasons s on s.id=sp.season_id
        join public.profiles p on p.id=sp.profile_id
        where sp.season_id=${scope.seasonId} and sp.profile_id=${scope.profileId}
        and sp.is_active and s.status='active' and p.role in ('player','admin')) as editable
  `;
  return squadPreviewEnabled() && row?.editable === true;
}

async function availableCards(sql: Query, scope: MatchScope, fixture: Fixture, ids?: string[]) {
  if (ids?.length === 0) return [];
  const rows = await sql<Owned[]>`
    select ci.id as instance_id,ci.created_at as obtained_at,c.id as card_id,c.set_id,cs.kind as set_kind,c.player_id,
      c.player_name,c.role_group,c.position,c.rating,c.rarity,c.photo_url,c.club_id,c.club_name,
      nt.name as national_team,nt.slug as national_team_slug,c.nationality,k.internal_player_key as key,
      case when sa.id is not null then array[ls.canonical_player_key,sa.provider_player_id,ls.provider_player_id,
        sa.provider_team_id,coalesce(ls.provider_team_id,''),ls.provider_birth_date::text] end as identity
    from public.card_instances ci join public.cards c on c.id=ci.card_id
    join public.card_sets cs on cs.id=c.set_id and cs.is_active
    left join public.national_teams nt on nt.id=c.national_team_id
    left join public.bonus2_card_player_keys k on k.card_id=c.id
    left join public.player_provider_identities ls on ls.internal_player_key=k.internal_player_key
      and ls.provider='sstats_ls' and ls.status in ('confirmed','auto_confirmed')
    left join public.player_provider_identities sa on sa.internal_player_key=k.internal_player_key
      and sa.provider='sstats_sa' and sa.status in ('confirmed','auto_confirmed')
      and sa.canonical_player_key=ls.canonical_player_key and sa.provider_birth_date=ls.provider_birth_date
    where ci.owner_id=${scope.profileId} and ci.season_id=${scope.seasonId}
    ${ids ? sql`and ci.id=any(${ids}::uuid[])` : sql``}
    order by ci.id
    ${ids ? sql`for update of ci for share of c,cs` : sql``}
  `;
  if (!rows.length) return [];
  const groups = await readDreamTransferIdentityGroups(sql);
  const match = { homeName: fixture.home_name, awayName: fixture.away_name, leagueCode: fixture.league_code };
  return rows.flatMap<SquadOption>((row) => {
    const expected = row.key && approved.get(row.key);
    const confirmed = expected && row.identity && expected.every((value, i) => value === row.identity?.[i]);
    const identity = groups.get(row.card_id);
    if (!identity || !row.role_group || !['GK','DEF','MID','FWD'].includes(row.role_group)
      || (row.key ? !confirmed : !row.player_id)) return [];
    const display: OwnedCardView = {
      id: row.card_id, instanceId: row.instance_id, obtainedAt: row.obtained_at.toISOString(),
      setId: row.set_id, setKind: row.set_kind, playerName: row.player_name,
      roleGroup: row.role_group, position: row.position, rating: row.rating ?? 0, rarity: row.rarity,
      photoUrl: row.photo_url, clubId: row.club_id, clubName: row.club_name,
      nationalTeam: row.national_team ?? row.club_name ?? '', nationalTeamSlug: row.national_team_slug,
    };
    const side = getLineupCardMatchSide({ ...display, nationality: row.nationality }, match);
    const ref = confirmed ? row.identity : null;
    const provider = ref?.[2] && ref[3] ? { player:ref[2], teamSa:ref[3], teamLs:ref[4] || null } : null;
    return side ? [{ ...display, display, side, eligible:true, canonicalPlayerId:identity, provider }] : [];
  });
}

async function current(sql: Query, scope: MatchScope): Promise<Current | undefined> {
  const [row] = await sql<Current[]>`
    select r.id,r.revision::integer as revision,
      jsonb_build_object('main',jsonb_build_object(
        'GK',max(e.card_instance_id::text) filter(where e.slot='GK'),
        'DEF',max(e.card_instance_id::text) filter(where e.slot='DEF'),
        'MID',max(e.card_instance_id::text) filter(where e.slot='MID'),
        'FWD',max(e.card_instance_id::text) filter(where e.slot='FWD'),
        'FLEX',max(e.card_instance_id::text) filter(where e.slot='FLEX')),
        'bench',jsonb_build_array(
          jsonb_build_object('cardId',max(e.card_instance_id::text) filter(where e.slot='B1'),'target',max(e.target_slot) filter(where e.slot='B1')),
          jsonb_build_object('cardId',max(e.card_instance_id::text) filter(where e.slot='B2'),'target',max(e.target_slot) filter(where e.slot='B2'))),
        'primaryOutfield',v.primary_outfield) as draft,
      coalesce(jsonb_agg(e.card_facts) filter(where e.slot is not null),'[]') as cards
    from public.match_squad_rosters_v2 r
    join public.match_squad_revisions_v2 v on v.roster_id=r.id and v.revision=r.revision
    left join public.match_squad_entries_v2 e on e.roster_id=v.roster_id and e.revision=v.revision
    where r.season_id=${scope.seasonId} and r.profile_id=${scope.profileId} and r.match_id=${scope.matchId}
    group by r.id,r.revision,v.primary_outfield
  `;
  return row;
}

export async function readSquad52(scope: MatchScope, sql = db()) {
  const fixture = await fixtureFor(sql, scope);
  const [saved, editable] = await Promise.all([current(sql, scope), canEdit(sql, scope, fixture)]);
  const snapshot: SquadSnapshot = { revision: saved?.revision ?? 0, draft: saved?.draft ?? blankDraft(), locked: !editable };
  const choices = editable ? await availableCards(sql, scope, fixture) : [];
  const cards = new Map((saved?.cards ?? []).map(card => [card.instanceId, { ...card, eligible: false }]));
  for (const card of choices) cards.set(card.instanceId, card);
  const status = (['NS','LIVE','HT','FT','PST','CANC','ABD'] as const).find(s => s === fixture.status) ?? 'ABD';
  const match: SquadMatch = {
    matchId: fixture.id, homeName: fixture.home_name, awayName: fixture.away_name,
    homeLogo: fixture.home_logo, awayLogo: fixture.away_logo, leagueTitle: fixture.league_title ?? undefined,
    kickoffUtc: fixture.kickoff_utc.toISOString(),deadlineUtc: fixture.deadline_at.toISOString(), status, locked: !editable,
  };
  const protocol = status === 'FT' && saved ? describeSquadProtocol(saved.draft,saved.cards,saved.revision,fixture.rule_version,
    await confirmedSquadProtocol(sql,scope.seasonId,scope.matchId)) : undefined;
  return { match, cards: [...cards.values()].map(({provider: _provider,...card}) => card), snapshot, protocol };
}

export async function saveSquad52(scope: MatchScope, request: {
  requestId: string; expectedRevision: number; draft: SquadDraft;
}, sql = db()): Promise<SquadSaveResult> {
  const payload = createHash('sha256').update(JSON.stringify([request.expectedRevision, request.draft])).digest('hex');
  return sql.begin(async tx => {
    const fixture = await fixtureFor(tx, scope, true);
    const saved = await current(tx, scope);
    const revision = saved?.revision ?? 0;
    const serverDraft = saved?.draft ?? blankDraft();
    if (saved) {
      const [receipt] = await tx<{ payload_sha256: string; response: SquadSaveResult }[]>`
        select payload_sha256,response from public.match_squad_mutation_receipts_v2
        where roster_id=${saved.id} and request_id=${request.requestId}
      `;
      if (receipt) return receipt.payload_sha256 === payload ? receipt.response
        : { ok:false, revision, serverDraft, status:'conflict', message:'Этот запрос уже использован для другого состава' };
    }
    const locked: SquadSaveResult = { ok:false, revision, serverDraft, status:'locked', message:'Подача состава закрыта' };
    if (!await canEdit(tx, scope, fixture)) return locked;
    if (revision !== request.expectedRevision) return {
      ok:false,revision,serverDraft,status:'conflict',message:'Состав изменился в другой вкладке',
    };
    const ids = [...Object.values(request.draft.main), ...request.draft.bench.map(b => b.cardId)].filter((id): id is string => id !== null);
    const cards = await availableCards(tx, scope, fixture, ids);
    const facts: Card[] = cards.map(c => ({instanceId:c.instanceId,canonicalId:c.canonicalPlayerId,role:c.roleGroup,eligible:true,owned:true}));
    let draft: SquadDraft;
    try {
      draft = validateDraft(request.draft, facts);
    } catch (error) {
      const message = ({
        CARD_NOT_ELIGIBLE:'Карточка недоступна для этого матча', INVALID_ROLE:'Карточка не подходит по позиции',
        DUPLICATE_PLAYER:'Один футболист уже выбран для другой позиции', RESERVE_TARGET_EMPTY:'Укажи занятую цель замены',
        EMPTY_RESERVE_TARGET:'Выбери карточку запасного', PRIMARY_EMPTY:'Проверь позиции полного зачёта',
      } as Record<string,string>)[(error as Error).message] ?? 'Проверь состав';
      return { ok:false,revision,status:'invalid',message };
    }
    if (!ids.length && !MAIN.some(slot => serverDraft.main[slot])) return {
      ok:false,revision,status:'invalid',message:'Выбери хотя бы одного игрока основы',
    };
    // Read DB time again after ownership locks, before recording the revision.
    if (!await canEdit(tx, scope, fixture)) return locked;
    let rosterId = saved?.id;
    if (!rosterId) {
      const [created] = await tx<{ id: string }[]>`
        insert into public.match_squad_rosters_v2(season_id,match_id,profile_id)
        values(${scope.seasonId},${scope.matchId},${scope.profileId}) returning id
      `;
      if (!created) throw new AppError('CONFLICT_RETRY');
      rosterId = created.id;
      await tx`
        insert into public.match_squad_paid_seats_v2(roster_id,slot)
        select ${rosterId},slot from unnest(${MAIN}::text[]) as slots(slot)
      `;
    }
    const next = revision + 1;
    await tx`insert into public.match_squad_revisions_v2(roster_id,revision,primary_outfield)
      values(${rosterId},${next},${draft.primaryOutfield})`;
    const selections = [
      ...MAIN.map(slot => ({ slot, id:draft.main[slot], target:null })),
      ...draft.bench.map((entry,i) => ({ slot:i === 0 ? 'B1' : 'B2', id:entry.cardId, target:entry.target })),
    ];
    const byId = new Map(cards.map(c => [c.instanceId,c]));
    const entries = selections.flatMap(({slot,id,target}) => {
      const card = id && byId.get(id);
      return card ? [{ roster_id:rosterId, revision:next, slot, card_instance_id:id,
        canonical_player_id:card.canonicalPlayerId, role_group:card.roleGroup, target_slot:target, card_facts:card }] : [];
    });
    if (entries.length) await tx`insert into public.match_squad_entries_v2 ${tx(entries)}`;
    await tx`update public.match_squad_rosters_v2 set revision=${next} where id=${rosterId}`;
    const response: SquadSaveResult = { ok:true, revision:next, serverDraft:draft,
      status:'saved', message:ids.length ? 'Состав подтверждён' : 'Состав снят' };
    await tx`insert into public.match_squad_mutation_receipts_v2(roster_id,request_id,payload_sha256,revision,response)
      values(${rosterId},${request.requestId},${payload},${next},${tx.json({...response})})`;
    return response;
  });
}
