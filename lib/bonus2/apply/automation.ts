import { liveImpactEnabled } from '../live-flags';
import { CLUB_COMPETITIONS } from '../../data/club-phase';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TransactionSql } from 'postgres';
import { db, type Db } from '../../db';
import { serverEnv } from '../../env';
import { recordB6PerformanceAchievementsSafe, type B6ConfirmedSlotEvent } from '../../achievements/b6-performance';
import { recordAchievementProgressInTransaction } from '../../repo/achievements';
import { SstatsClient } from '../client';
import { resolveBonus2FeatureFlags } from '../performance/feature_flags';
import { normalizeLineupPlayer } from '../performance/normalize';
import { validateLineupPayload } from '../performance/runtime_validation';
import type { NormalizedPlayerMatchStats } from '../performance/types';
import { intervals, claimCheck, digest, finishCheck, meaningful, observe, releaseClaim, versionStats } from './stability';
import { renderRelease, assertRelease, timeLeft } from './release';
import { applyBonus2Package, assertIsolatedTestDbMarker, assertLocalTestDatabase } from './accrual-apply';
import { isBonus2UnifiedAccrualEnabled } from './service';
import { evaluateSlot } from './evaluate-slot';

import { dueProtocols, processProtocol } from './protocols';
import { projectPaidSquads } from '../../repo/squad-expansion';
import manifest from './approved-identities.json';

// Fail closed even when the historical DB still says auto_confirmed (e.g. Diao).
const approved = new Map<string,string[]>(Object.entries(manifest));
type Slot = Parameters<typeof evaluateSlot>[0] & {
  identity: string[]; key: string; flash: string; player: string; team: string; side: number; previous: string | null;
};

const leagueIds:Record<string,number>={UNL:5,...Object.fromEntries(CLUB_COMPETITIONS.map(c=>[c.leagueCode,c.sstatsLeagueId]))};

// Прямая связь только по исходному идентификатору SStats и полному протоколу.
// Для Football-Data принимается лишь отдельно проверенная межсистемная связь.
async function linkDirect(tx:TransactionSql,_boundary:string) {
  // Business rule: all completed current-season matches not manually counted remain eligible
  // after official activation, regardless of match date. Boundary is release-guard only.
  // SStats-provider local matches: strict direct link from verified local raw.
  await tx`insert into bonus2_match_links(match_id,provider,external_id,league_code,kickoff,home_name,away_name,game,evidence)
    select m.id,m.provider,m.external_id,m.league_code,m.kickoff_utc,m.home_name,m.away_name,m.raw,'sstats:direct'
    from matches m where m.provider='sstats' and m.status='FT'
      and m.raw->>'statusName'='Finished' and m.raw->>'id'=m.external_id
      and m.raw#>>'{season,league,id}'=(${tx.json(leagueIds)}::jsonb->>m.league_code)
      and m.raw->>'homeResult'=m.home_score::text and m.raw->>'awayResult'=m.away_score::text
      and m.raw->>'flashId'<>'' and m.raw#>>'{homeTeam,id}'<>m.raw#>>'{awayTeam,id}'
      and m.raw#>>'{homeTeam,flashId}'<>m.raw#>>'{awayTeam,flashId}'
      and m.raw->>'date' is not null and (m.raw->>'date')::timestamptz=m.kickoff_utc
      and exists(select from seasons s where s.status='active' and
        (m.kickoff_utc at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on)
      and not exists(select from bonus2_match_links b where b.match_id=m.id)
    on conflict do nothing`;

  // Football-Data / other local matches: link only when an unambiguous SStats local match
  // exists for the same tournament+season+teams+start time+final score and that SStats row
  // already has verified SStats game raw. No fuzzy matching (strict normalized equality).
  await tx`insert into bonus2_match_links(match_id,provider,external_id,league_code,kickoff,home_name,away_name,game,evidence)
    select m.id,m.provider,m.external_id,m.league_code,m.kickoff_utc,m.home_name,m.away_name,sm.raw,'sstats:cross_provider_confirmed'
    from matches m
    join matchday_matches mm on mm.match_id=m.id and mm.in_scope
    join matchdays md on md.id=mm.matchday_id
    join seasons s on s.id=md.season_id and s.status='active'
      and (m.kickoff_utc at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on
    join lateral (
      select sm.*
      from matches sm
      where sm.provider='sstats' and sm.status='FT'
        and sm.league_code=m.league_code
        and sm.home_score=m.home_score and sm.away_score=m.away_score
        and abs(extract(epoch from (sm.kickoff_utc - m.kickoff_utc))) <= 120
        and lower(trim(regexp_replace(translate(sm.home_name,'ёЁ','еЕ'), '\s+', ' ', 'g'))) = lower(trim(regexp_replace(translate(m.home_name,'ёЁ','еЕ'), '\s+', ' ', 'g')))
        and lower(trim(regexp_replace(translate(sm.away_name,'ёЁ','еЕ'), '\s+', ' ', 'g'))) = lower(trim(regexp_replace(translate(m.away_name,'ёЁ','еЕ'), '\s+', ' ', 'g')))
        and sm.raw->>'statusName'='Finished' and sm.raw->>'id'=sm.external_id
        and sm.raw#>>'{season,league,id}'=(${tx.json(leagueIds)}::jsonb->>sm.league_code)
        and sm.raw->>'homeResult'=sm.home_score::text and sm.raw->>'awayResult'=sm.away_score::text
        and sm.raw->>'flashId'<>'' and sm.raw#>>'{homeTeam,id}'<>sm.raw#>>'{awayTeam,id}'
        and sm.raw#>>'{homeTeam,flashId}'<>sm.raw#>>'{awayTeam,flashId}'
        and sm.raw->>'date' is not null and (sm.raw->>'date')::timestamptz=sm.kickoff_utc
      limit 2
    ) sm on true
    where m.provider <> 'sstats' and m.status='FT'
      and m.home_score is not null and m.away_score is not null
      and not exists(select from bonus2_match_links b where b.match_id=m.id)
      and not exists (
        select 1 from matches sm2
        where sm2.provider='sstats' and sm2.status='FT'
          and sm2.league_code=m.league_code
          and sm2.home_score=m.home_score and sm2.away_score=m.away_score
          and abs(extract(epoch from (sm2.kickoff_utc - m.kickoff_utc))) <= 120
          and lower(trim(regexp_replace(translate(sm2.home_name,'ёЁ','еЕ'), '\s+', ' ', 'g'))) = lower(trim(regexp_replace(translate(m.home_name,'ёЁ','еЕ'), '\s+', ' ', 'g')))
          and lower(trim(regexp_replace(translate(sm2.away_name,'ёЁ','еЕ'), '\s+', ' ', 'g'))) = lower(trim(regexp_replace(translate(m.away_name,'ёЁ','еЕ'), '\s+', ' ', 'g')))
          and sm2.id <> sm.id
      )
      and not exists(select 1 from bonus2_match_links bx where bx.game->>'id'=sm.raw->>'id')
      and not exists(select 1 from bonus2_match_links bx where bx.game->>'flashId'=sm.raw->>'flashId')
    on conflict do nothing`;
}

function normTeamStrict(s: string | null | undefined) {
  return String(s ?? '')
    .normalize('NFD').replace(/\p{Diacritic}+/gu, '')
    .toLowerCase().replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function sameTeamStrict(a: string | null | undefined, b: string | null | undefined) {
  const na = normTeamStrict(a); const nb = normTeamStrict(b);
  return !!na && !!nb && na === nb;
}

type TeamNameMap = {
  byLeagueName: Map<string, string[]>; // key `${league}::${normLocalName}` -> sstats team ids
  byLeagueId: Map<string, string[]>;   // key `${league}::${teamId}` -> norm local names
};

function teamMapKey(leagueCode: string, name: string) {
  return `${leagueCode}::${normTeamStrict(name)}`;
}
function teamIdKey(leagueCode: string, teamId: string) {
  return `${leagueCode}::${String(teamId)}`;
}

async function loadConfirmedTeamNameMap(sql: Db): Promise<TeamNameMap> {
  const byLeagueName = new Map<string, string[]>();
  const byLeagueId = new Map<string, string[]>();
  try {
    const rows = await sql<Array<{ league_code: string; local_home: string; local_away: string; home_id: string; away_id: string; home_en: string; away_en: string }>>`
      select m.league_code,
             m.home_name as local_home, m.away_name as local_away,
             b.game->'homeTeam'->>'id' as home_id, b.game->'awayTeam'->>'id' as away_id,
             coalesce(b.game->'homeTeam'->>'name','') as home_en, coalesce(b.game->'awayTeam'->>'name','') as away_en
      from bonus2_match_links b
      join matches m on m.id = b.match_id
      where b.revoked_at is null and m.league_code is not null and m.league_code <> ''`;
    const add = (league: string, local: string, id: string) => {
      if (!league || !local || !id) return;
      const k = teamMapKey(league, local);
      const ids = byLeagueName.get(k) ?? [];
      if (!ids.includes(id)) ids.push(id);
      byLeagueName.set(k, ids);
      const ik = teamIdKey(league, id);
      const names = byLeagueId.get(ik) ?? [];
      const nn = normTeamStrict(local);
      if (nn && !names.includes(nn)) names.push(nn);
      byLeagueId.set(ik, names);
    };
    for (const r of rows) {
      add(r.league_code, r.local_home, String(r.home_id ?? ''));
      add(r.league_code, r.local_away, String(r.away_id ?? ''));
      add(r.league_code, r.home_en, String(r.home_id ?? ''));
      add(r.league_code, r.away_en, String(r.away_id ?? ''));
    }
  } catch { /* no links table yet / rollout safe */ }
  return { byLeagueName, byLeagueId };
}

function sameTeamSafe(
  localName: string | null | undefined,
  apiName: string | null | undefined,
  leagueCode: string | null | undefined,
  apiTeamId: string | null | undefined,
  map: TeamNameMap,
): boolean {
  if (sameTeamStrict(localName, apiName)) return true;
  const league = String(leagueCode ?? '');
  const localNorm = normTeamStrict(localName);
  const teamId = String(apiTeamId ?? '');
  if (!league || !localNorm || !teamId) return false;
  const ids = map.byLeagueName.get(teamMapKey(league, String(localName ?? ''))) ?? [];
  if (ids.includes(teamId)) return true;
  const names = map.byLeagueId.get(teamIdKey(league, teamId)) ?? [];
  if (names.includes(localNorm)) return true;
  return false;
}

type LocalMatchCandidate = {
  id:string; provider:string; external_id:string; league_code:string|null; kickoff_utc:Date;
  home_name:string; away_name:string; home_score:number|null; away_score:number|null;
};

async function recoverMissingSstatsLinks(sql:Db, client:SstatsClient, maxExternalRequests:number, errors:string[]) {
  // B22 item 1+2: all completed in-scope active-season matches (any provider) without link.
  // Unambiguous confirmation only: tournament(league_code)+season(active)+both teams+start time+final score.
  // No unsafe fuzzy matching. Problematic matches get bounded backoff (no infinite retries).
  let hasAttemptTable = true;
  try { await sql`select 1 from bonus2_link_recovery_attempts limit 1`; } catch { hasAttemptTable = false; }
  const teamMap = await loadConfirmedTeamNameMap(sql);
  // B22.2: alias-linked rows (same real match already has active link via another provider row)
  // must not be retried as "missing" and must not consume SStats budget.
  // SAFETY: require both team identities to match (case-insensitive normalized) in addition to league/score/kickoff.
  if (hasAttemptTable) {
    try {
      await sql`
        update bonus2_link_recovery_attempts a
        set last_status='skipped', last_reason='alias_already_covered', next_attempt_at='infinity'::timestamptz, last_attempt_at=now()
        where a.last_reason <> 'alias_already_covered'
          and exists (
            select 1
            from matches m
            join matches m2 on m2.id <> m.id and m2.league_code=m.league_code
              and m2.home_score=m.home_score and m2.away_score=m.away_score
              and abs(extract(epoch from (m2.kickoff_utc - m.kickoff_utc))) <= 120
              and lower(trim(m2.home_name)) = lower(trim(m.home_name))
              and lower(trim(m2.away_name)) = lower(trim(m.away_name))
            join bonus2_match_links b2 on b2.match_id=m2.id and b2.revoked_at is null
            where m.id = a.match_id
          )`;
    } catch { /* rollout-safe */ }
  }
  const candidates = hasAttemptTable
    ? await sql<LocalMatchCandidate[]>`
    select m.id::text,m.provider,m.external_id,m.league_code,m.kickoff_utc,m.home_name,m.away_name,m.home_score,m.away_score
    from matches m
    join matchday_matches mm on mm.match_id=m.id and mm.in_scope
    join matchdays md on md.id=mm.matchday_id
    join seasons s on s.id=md.season_id and s.status='active'
      and (m.kickoff_utc at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on
    left join bonus2_link_recovery_attempts a on a.match_id=m.id
    where m.status='FT' and m.home_score is not null and m.away_score is not null
      and m.league_code is not null and m.league_code <> ''
      and not exists(select 1 from bonus2_match_links b where b.match_id=m.id and b.revoked_at is null)
      and (a.next_attempt_at is null or a.next_attempt_at <= now())
      and not exists (
        select 1 from matches m2
        join bonus2_match_links b2 on b2.match_id=m2.id and b2.revoked_at is null
        where m2.id <> m.id and m2.league_code=m.league_code
          and m2.home_score=m.home_score and m2.away_score=m.away_score
          and abs(extract(epoch from (m2.kickoff_utc - m.kickoff_utc))) <= 120
          and lower(trim(m2.home_name)) = lower(trim(m.home_name))
          and lower(trim(m2.away_name)) = lower(trim(m.away_name))
      )
    order by m.kickoff_utc desc, m.id
    limit 80`
    : await sql<LocalMatchCandidate[]>`
    select m.id::text,m.provider,m.external_id,m.league_code,m.kickoff_utc,m.home_name,m.away_name,m.home_score,m.away_score
    from matches m
    join matchday_matches mm on mm.match_id=m.id and mm.in_scope
    join matchdays md on md.id=mm.matchday_id
    join seasons s on s.id=md.season_id and s.status='active'
      and (m.kickoff_utc at time zone 'Europe/Moscow')::date between s.starts_on and s.ends_on
    where m.status='FT' and m.home_score is not null and m.away_score is not null
      and m.league_code is not null and m.league_code <> ''
      and not exists(select 1 from bonus2_match_links b where b.match_id=m.id and b.revoked_at is null)
      and not exists (
        select 1 from matches m2
        join bonus2_match_links b2 on b2.match_id=m2.id and b2.revoked_at is null
        where m2.id <> m.id and m2.league_code=m.league_code
          and m2.home_score=m.home_score and m2.away_score=m.away_score
          and abs(extract(epoch from (m2.kickoff_utc - m.kickoff_utc))) <= 120
          and lower(trim(m2.home_name)) = lower(trim(m.home_name))
          and lower(trim(m2.away_name)) = lower(trim(m.away_name))
      )
    order by m.kickoff_utc desc, m.id
    limit 40`;

  let recovered = 0;
  let attempted = 0;
  for (const row of candidates) {
    if (client.stats.requests >= maxExternalRequests) break;
    attempted++;
    const mark = async (status: string, reason: string, retrySec: number | null) => {
      if (!hasAttemptTable) return;
      try {
        await sql`insert into bonus2_link_recovery_attempts(match_id,attempts,last_attempt_at,next_attempt_at,last_reason,last_status)
          values (${row.id}::uuid,1,now(),${retrySec==null ? sql`'infinity'::timestamptz` : sql`now() + (${retrySec}::int * interval '1 second')`},${reason.slice(0,300)},${status})
          on conflict (match_id) do update set
            attempts=bonus2_link_recovery_attempts.attempts+1,
            last_attempt_at=now(),
            next_attempt_at=${retrySec==null ? sql`'infinity'::timestamptz` : sql`now() + (${retrySec}::int * interval '1 second')`},
            last_reason=excluded.last_reason,
            last_status=excluded.last_status`;
      } catch { /* attempt table may be missing during rollout */ }
    };
    try {
      const expectedLeagueId = String((leagueIds as any)[row.league_code ?? ''] ?? '');
      if (!expectedLeagueId) { await mark('skipped','league_not_mapped',null); errors.push(`link_recover:${row.id}:league_not_mapped`); continue; }

      // 1) Local unambiguous SStats row (no API).
      const local = await sql<any[]>`
        select sm.id::text as local_id, sm.external_id, sm.provider, sm.kickoff_utc, sm.home_name, sm.away_name, sm.home_score, sm.away_score, sm.raw
        from matches sm
        where sm.provider='sstats' and sm.status='FT' and sm.league_code=${row.league_code}
          and sm.home_score=${row.home_score} and sm.away_score=${row.away_score}
          and abs(extract(epoch from (sm.kickoff_utc - ${row.kickoff_utc}::timestamptz))) <= 120
        limit 10`;
      // Identity by local row: same league+score+kickoff+strict local names (Russian-vs-Russian).
      const localNameMatches = local.filter(sm =>
        sameTeamStrict(sm.home_name, row.home_name) && sameTeamStrict(sm.away_name, row.away_name)
      );
      const localFull = localNameMatches.filter(sm =>
        sm.raw && typeof sm.raw === 'object' && String(sm.raw?.statusName ?? '') === 'Finished' &&
        String(sm.raw?.id ?? '') === String(sm.external_id) &&
        String(sm.raw?.homeResult ?? '') === String(row.home_score) &&
        String(sm.raw?.awayResult ?? '') === String(row.away_score) &&
        String(sm.raw?.season?.league?.id ?? '') === expectedLeagueId &&
        String(sm.raw?.flashId ?? '') !== ''
      );
      let game: any = null;
      let evidence = 'sstats:local_unambiguous';
      let localNamesConfirmed = false;
      if (localFull.length === 1) {
        game = localFull[0].raw;
        localNamesConfirmed = true; // names validated against local sstats row above
      } else if (localNameMatches.length === 1 && String(localNameMatches[0].external_id ?? '')) {
        // Identity confirmed by local row (names/score/time/league). Raw incomplete -> fetch canonical game by known id.
        const gid = String(localNameMatches[0].external_id);
        if (client.stats.requests >= maxExternalRequests) { await mark('deferred','budget',600); break; }
        try {
          const det = await client.getJson<any>('/Games/' + gid, {}, { force: true, cacheTtlMs: 0 });
          game = det.data?.data ?? det.data ?? null;
          localNamesConfirmed = true;
          evidence = 'sstats:local_id_confirmed';
        } catch (e:any) {
          errors.push(`link_recover:${row.id}:detail:${String(e?.message||e).slice(0,120)}`);
          if (/429|local_quota|local_wait_limit|global_budget_exhausted/i.test(String(e?.message||e))) { await mark('deferred','budget',600); return {recovered,attempted}; }
          await mark('error', String(e?.code ?? e?.message ?? 'detail_error').slice(0,180), 3600);
          continue;
        }
      } else if (localNameMatches.length > 1 || localFull.length > 1) {
        await mark('ambiguous','local_multiple_candidates',24*3600); errors.push(`link_recover:${row.id}:ambiguous_local`); continue;
      } else {
        // 2) Active SStats API search by tournament+season(year)+date window, then strict confirm.
        const date = new Date(row.kickoff_utc);
        const y = date.getUTCFullYear();
        const day = date.toISOString().slice(0,10);
        const from = day;
        const to = day;
        // Season can span years; try kickoff year then adjacent year (bounded).
        const tryYears = [y, y - 1, y + 1];
        let list: any[] = [];
        for (const yr of tryYears) {
          if (client.stats.requests >= maxExternalRequests) break;
          try {
            const res = await client.getJson<any>('/games/list', { LeagueId: expectedLeagueId, Year: yr, From: from, To: to, TimeZone: 3 }, { force: true, cacheTtlMs: 0 });
            const payload = res.data;
            const games: any[] = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.games) ? payload.games : [];
            if (games.length) { list = games; break; }
          } catch (e:any) {
            errors.push(`link_recover:${row.id}:list:${String(e?.message||e).slice(0,120)}`);
            if (/429|local_quota|local_wait_limit|global_budget_exhausted/i.test(String(e?.message||e))) { await mark('deferred','budget',600); return {recovered,attempted}; }
          }
        }
        if (!list.length && client.stats.requests >= maxExternalRequests) { await mark('deferred','budget',600); break; }
        const matches = list.filter(g => {
          const gd = String(g?.date ?? '');
          const kickoffOk = gd ? Math.abs(new Date(gd).getTime() - new Date(row.kickoff_utc).getTime()) <= 120000 : false;
          return String(g?.statusName ?? '') === 'Finished'
            && String(g?.season?.league?.id ?? '') === expectedLeagueId
            && String(g?.homeResult ?? '') === String(row.home_score)
            && String(g?.awayResult ?? '') === String(row.away_score)
            && kickoffOk
            && sameTeamSafe(row.home_name, g?.homeTeam?.name, row.league_code, g?.homeTeam?.id, teamMap)
            && sameTeamSafe(row.away_name, g?.awayTeam?.name, row.league_code, g?.awayTeam?.id, teamMap)
            && String(g?.flashId ?? '') !== '' && String(g?.id ?? '') !== '';
        });
        if (matches.length === 1) {
          // fetch full game detail for canonical payload when possible
          const gid = String(matches[0].id);
          if (client.stats.requests < maxExternalRequests) {
            try {
              const det = await client.getJson<any>('/Games/' + gid, {}, { force: true, cacheTtlMs: 0 });
              game = det.data?.data ?? det.data ?? matches[0];
            } catch { game = matches[0]; }
          } else {
            game = matches[0];
          }
          evidence = 'sstats:api_unambiguous';
        } else if (matches.length > 1) {
          await mark('ambiguous','api_multiple_candidates',24*3600); errors.push(`link_recover:${row.id}:ambiguous_api`); continue;
        } else {
          // No unambiguous candidate found. Back off to avoid infinite requests.
          await mark('not_found','no_unambiguous_candidate',6*3600); errors.push(`link_recover:${row.id}:no_unambiguous_candidate`); continue;
        }
      }

      if (!game || typeof game !== 'object') { await mark('error','empty_game',3600); continue; }
      const gameId = String((game as any).id ?? '');
      const leagueId = String((game as any)?.season?.league?.id ?? '');
      const flashId = String((game as any).flashId ?? '');
      const homeId = String((game as any)?.homeTeam?.id ?? '');
      const awayId = String((game as any)?.awayTeam?.id ?? '');
      const homeFlash = String((game as any)?.homeTeam?.flashId ?? '');
      const awayFlash = String((game as any)?.awayTeam?.flashId ?? '');
      const statusName = String((game as any).statusName ?? '');
      const dateStr = String((game as any).date ?? '');
      const hs = (game as any).homeResult;
      const as_ = (game as any).awayResult;
      if (!gameId || !leagueId || leagueId !== expectedLeagueId || !flashId || !homeId || !awayId || homeId===awayId || !homeFlash || !awayFlash || homeFlash===awayFlash) { await mark('invalid','invalid_identity',24*3600); continue; }
      if (!/^finished$/i.test(statusName)) { await mark('not_finished','not_finished',3600); continue; }
      if (String(hs) !== String(row.home_score) || String(as_) !== String(row.away_score)) { await mark('mismatch','score_mismatch',24*3600); continue; }
      if (!dateStr || Math.abs(new Date(dateStr).getTime() - new Date(row.kickoff_utc).getTime()) > 120000) { await mark('mismatch','kickoff_mismatch',24*3600); continue; }
      // B22.1: local path already confirmed names against local sstats row (Russian names). Raw game may have English names.
      if (!localNamesConfirmed) {
        const homeNameOk = sameTeamSafe(row.home_name, (game as any)?.homeTeam?.name, row.league_code, homeId, teamMap);
        const awayNameOk = sameTeamSafe(row.away_name, (game as any)?.awayTeam?.name, row.league_code, awayId, teamMap);
        if (!homeNameOk || !awayNameOk) { await mark('mismatch','team_mismatch',24*3600); continue; }
      }

      // Check unique conflicts before insert.
      const conflict = await sql`select match_id::text as match_id from bonus2_match_links where (game->>'id'=${gameId} or game->>'flashId'=${flashId}) and match_id <> ${row.id}::uuid limit 1`;
      if (conflict.length) { await mark('conflict','sstats_game_already_linked',null); errors.push(`link_recover:${row.id}:game_already_linked`); continue; }

      const linkProvider = row.provider === 'sstats' ? 'sstats' : 'football-data';
      const linkExternalId = row.provider === 'sstats' ? String(row.external_id) : String(row.external_id);
      const ev = row.provider === 'sstats' ? evidence : `${evidence}:cross_provider`;
      await sql`insert into bonus2_match_links(match_id,provider,external_id,league_code,kickoff,home_name,away_name,game,evidence)
        values (${row.id}::uuid,${linkProvider},${linkExternalId},${row.league_code},${row.kickoff_utc},${row.home_name},${row.away_name},${sql.json(game)},${ev})
        on conflict do nothing`;
      await mark('linked','linked',null);
      recovered++;
    } catch (e:any) {
      const msg = String(e?.code ?? e?.message ?? 'error').slice(0,180);
      errors.push(`link_recover:${row.id}:${msg}`);
      if (/429|local_quota|local_wait_limit|global_budget_exhausted/i.test(String(e?.message||e))) {
        await mark('deferred','budget',600);
        break;
      }
      await mark('error',msg,3600);
    }
  }
  return { recovered, attempted };
}
// Repeat under row locks after HTTP. Never infer the country/team from the player name.
async function eligible(sql: Db | TransactionSql, boundary: string, mode: "enabled"|"shadow", id?: string) {
  const rows = await sql<Slot[]>`
    select l.id as "lineupSlotId",l.profile_id as "profileId",l.season_id as "seasonId",
      l.match_id as "matchId",l.matchday_id as "matchdayId",l.card_instance_id as "cardInstanceId",
      c.role_group as "positionGroup", c.rarity as "cardRarity", d.game_date::text as "gameDate",
      s.id as "snapshotId",s.points_multiplier::float as multiplier, ls.internal_player_key as key,
      array[ls.canonical_player_key,sa.provider_player_id,ls.provider_player_id,sa.provider_team_id,
        coalesce(ls.provider_team_id,''),ls.provider_birth_date::text] as identity,
      b.game->>'flashId' as flash,ls.provider_player_id as player,
      t.team->>'flashId' as team,t.side,e.evaluation_hash as previous
    from lineup_slots l join matches m on m.id=l.match_id
    join bonus2_match_links b on b.match_id=m.id and b.revoked_at is null and b.provider=m.provider
      and b.game#>>'{season,league,id}'=(${sql.json(leagueIds)}::jsonb->>m.league_code)
      and (m.provider<>'sstats' or m.raw->>'flashId' is null or
        (m.raw->>'flashId'=b.game->>'flashId' and m.raw->>'id'=b.game->>'id'
         and m.raw#>>'{homeTeam,id}'=b.game#>>'{homeTeam,id}' and m.raw#>>'{awayTeam,id}'=b.game#>>'{awayTeam,id}'
         and m.raw#>>'{homeTeam,flashId}'=b.game#>>'{homeTeam,flashId}'
         and m.raw#>>'{awayTeam,flashId}'=b.game#>>'{awayTeam,flashId}'
         and m.raw#>>'{season,league,id}'=b.game#>>'{season,league,id}'))
      and b.external_id=m.external_id and b.kickoff=m.kickoff_utc and b.league_code=m.league_code
      and b.home_name=m.home_name and b.away_name=m.away_name
      and (b.game->>'homeResult')::int=m.home_score and (b.game->>'awayResult')::int=m.away_score
    join matchdays d on d.id=l.matchday_id and d.season_id=l.season_id
    join matchday_matches mm on mm.match_id=m.id and mm.matchday_id=d.id and mm.in_scope
    join card_instances ci on ci.id=l.card_instance_id
    join cards c on c.id=ci.card_id join card_sets cs on cs.id=c.set_id
    left join clubs cl on cl.id=c.club_id left join national_teams nt on nt.id=c.national_team_id
    join bonus2_card_player_keys ck on ck.card_id=c.id
    join player_provider_identities ls on ls.internal_player_key=ck.internal_player_key
      and ls.provider='sstats_ls' and ls.status in ('confirmed','auto_confirmed')
    join player_provider_identities sa on sa.internal_player_key=ls.internal_player_key
      and sa.provider='sstats_sa' and sa.status in ('confirmed','auto_confirmed')
      and sa.canonical_player_key=ls.canonical_player_key and sa.provider_birth_date=ls.provider_birth_date
    join lateral (values (1,b.game->'homeTeam'),(2,b.game->'awayTeam')) t(side,team)
      on t.team->>'id'=sa.provider_team_id and (ls.provider_team_id is null or ls.provider_team_id=t.team->>'flashId')
    ${mode==='shadow'?sql`left join`:sql`join`} catchup_daily_snapshots s on s.season_id=l.season_id and s.profile_id=l.profile_id
      and s.game_date=d.game_date and s.engine_mode=${mode}
    left join player_performance_evaluations e on e.lineup_slot_id=l.id and e.engine_mode='enabled'
    where exists(select 1 from seasons active where active.id=l.season_id and active.status='active') and m.status='FT' and m.kickoff_utc<=now()
      and b.game->>'statusName' ilike 'finished'
      and b.game->>'flashId'<>'' and t.team->>'flashId'<>''
      and b.game#>>'{homeTeam,id}' <> b.game#>>'{awayTeam,id}'
      and b.game#>>'{homeTeam,flashId}' <> b.game#>>'{awayTeam,flashId}'
      and not exists (select from matches duplicate where duplicate.id<>m.id
        and duplicate.provider='sstats' and duplicate.raw->>'flashId'=b.game->>'flashId')
      and not exists (select from player_provider_identities other
        where other.status in ('confirmed','auto_confirmed')
          and ((other.provider=ls.provider and other.provider_player_id=ls.provider_player_id)
            or (other.provider=sa.provider and other.provider_player_id=sa.provider_player_id))
          and other.canonical_player_key is distinct from ls.canonical_player_key)
      ${id ? sql`` : sql`and not exists(select from bonus2_checks bc where bc.slot_id=l.id
        and bc.mode=${mode} and (bc.next_at is null or bc.next_at>now()))`}
      and (${mode}='shadow' or not exists(select from lineup_card_results r where r.lineup_slot_id=l.id and r.method='manual'))
      and (e.id is null or (e.status='resolved' and e.provider_player_id=ls.provider_player_id
        and e.provider_match_id=b.game->>'flashId' ))
      ${id ? sql`and l.id=${id} for update of l for share of m,ls,sa,c,ci,s,mm,b` : sql`order by b.game->>'flashId',l.id`}`;
  return rows.filter(row => {
    const expected = approved.get(row.key);
    return expected && expected.length === row.identity.length && expected.every((v,i) => row.identity[i] === v);
  });
}

export function statsFor(slot: Pick<Slot,'flash'|'player'|'team'|'side'>, payload: any) {
  if (payload?.data?.isPartial===true || payload?.data?.isComplete===false) return;
  if (payload?.status!=='OK' || payload.data?.partial===true || payload.data?.complete===false) return;
  const sides = payload.data?.lineups;
  if (!Array.isArray(sides) || sides.length!==2 || ![1,2].every(n=>sides.some(s=>s?.side===n))) return;
  if (sides[0].teamId===sides[1].teamId || sides.some(s=>s.gameId!==slot.flash || !Array.isArray(s.players) ||
      !validateLineupPayload({data:s.players}).ok)) return;
  const players = sides.flatMap(s=>s.players).filter(p=>p.playerId===slot.player);
  const side = sides.find(s=>s.teamId===slot.team && s.side===slot.side);
  if (players.length!==1 || !side?.players.includes(players[0])) return;
  const raw = players[0];
  const st = raw.statistics;
  if (!st || !Number.isFinite(st.minutesPlayed) || st.minutesPlayed<=0 ||
      (st.rating!=null && (!Number.isFinite(st.rating) || st.rating<=0))) return;
  // The provider supplies integer counters. Never coerce a flag or string to a goal, save or tackle.
  const counters = ['minutesPlayed','goals','assists','saves','goalsConceded','penaltiesSaved','tacklesWon','interceptions',
    'clearances','keyPasses','dribblesWon','shotsOnTarget','passesTotal','passesAccurate'];
  if (counters.some(key => st[key] != null && (!Number.isSafeInteger(st[key]) || st[key]<0)) ||
      (st.lineupPlayerId!=null && st.lineupPlayerId!==raw.id) ||
      (st.passesTotal!=null && st.passesAccurate!=null && st.passesAccurate>st.passesTotal)) return;
  return normalizeLineupPlayer(raw,{provider:'sstats_ls',providerMatchId:slot.flash,teamId:slot.team});
}

async function achievements(sql: TransactionSql, profile: string, season: string, boundary: string) {
  if (!serverEnv().achievementsEnabled) return;

  const rows = await sql<(B6ConfirmedSlotEvent & {ready:boolean})[]>`
    select l.profile_id as "profileId",l.season_id as "seasonId",l.match_id as "matchId",
      l.id as "slotId",case when a.seat_id is null or l.slot='GK' then l.slot
        when l.slot=rev.primary_outfield[1] then 'OF1' else 'OF2' end as slot,
      e.id as "sourceEventKey",e.proven_multiplier::float as multiplier,
      m.kickoff_utc::text as "matchAt",e.finalized_at::text as "finalizedAt",
      (e.status='resolved' and e.finalizable_now and e.finalized_at is not null) as ready
    from lineup_slots l join matches m on m.id=l.match_id
    left join match_squad_award_sources_v2 a on a.seat_id=l.id
    left join match_squad_revisions_v2 rev on rev.roster_id=a.roster_id and rev.revision=a.revision
    left join player_performance_evaluations e on e.lineup_slot_id=l.id and e.match_id=m.id and e.engine_mode='enabled'
    where l.profile_id=${profile} and l.season_id=${season} and m.kickoff_utc>=${boundary}::timestamptz
      and (a.seat_id is null or l.slot='GK' or l.slot=any(rev.primary_outfield))
      and (m.status='FT' or (m.kickoff_utc<=now() and m.status in ('NS','LIVE','HT'))) order by m.kickoff_utc,l.id`;
  await recordB6PerformanceAchievementsSafe({profileId:profile,seasonId:season,transaction:sql,
    events:rows.filter(r=>r.ready),activationBoundaryIso:boundary,pendingEarlierMatchBlocksHotHand:rows.some(r=>!r.ready)});
}

async function firstCardAward(tx: TransactionSql, slot: Slot) {
  if (!serverEnv().achievementsEnabled) return;
  const [paid]=await tx<{counted:boolean;missing:boolean}[]>`
    select p.slot='GK' or p.slot=any(rev.primary_outfield) as counted,
      exists(select from public.match_squad_entries_v2 e
        join public.match_squad_paid_seats_v2 seat on seat.roster_id=e.roster_id and seat.slot=e.slot
        where e.roster_id=a.roster_id and e.revision=a.revision
          and (e.slot='GK' or e.slot=any(rev.primary_outfield))
          and not exists(select from public.lineup_card_results r where r.lineup_slot_id=seat.id and r.awarded)) as missing
    from public.match_squad_award_sources_v2 a join public.match_squad_paid_seats_v2 p on p.id=a.seat_id
    join public.match_squad_revisions_v2 rev on rev.roster_id=a.roster_id and rev.revision=a.revision
    where a.seat_id=${slot.lineupSlotId}
  `;
  if (paid && !paid.counted) return;
  const scope={profileId:slot.profileId,seasonId:slot.seasonId};
  await recordAchievementProgressInTransaction(tx,{...scope,metric:'lineup_bonuses_received',value:1});
  const missing=paid?.missing ?? (await tx`select 1 from lineup_slots l where l.match_id=${slot.matchId}
    and l.profile_id=${slot.profileId} and not exists(select from lineup_card_results r
      where r.lineup_slot_id=l.id and r.awarded) limit 1`).length>0;
  if (!missing) await recordAchievementProgressInTransaction(tx,{...scope,metric:'max_lineup_bonus_received',value:1});
}

export type Bonus2RunResult = {
  progress?: Record<string,number>; errors: string[]; mode: 'enabled'|'shadow'|'disabled'; observeOnly: boolean;
  eligibleSlots: number; processedMatches: number; httpRequests: number; retries: number;
  snapshotsStored: number; evaluationsStored: number; skipped: number;
  budgetStopped: boolean; budgetExhausted: boolean; stopReason: 'completed'|'max_matches'|'max_external_requests'|'global_budget_exhausted'|'time_budget'|'error';
  linksRecovered?: number;
  linksAttempted?: number;
};

export async function runFinishedCardBonuses(opts?: { observeOnly?: boolean; maxMatches?: number; maxExternalRequests?: number; maxRetries?: number }) {
  const flags=resolveBonus2FeatureFlags();
  const mode = opts?.observeOnly ? 'shadow' : flags.mode;
  const empty: Bonus2RunResult = { errors:[], mode: mode as any, observeOnly: !!opts?.observeOnly, eligibleSlots:0, processedMatches:0, httpRequests:0, retries:0, snapshotsStored:0, evaluationsStored:0, skipped:0, budgetStopped:false, budgetExhausted:false, stopReason:'completed' };
  if (!timeLeft()) return { ...empty, stopReason:'time_budget' };
  if (mode==='disabled' || !flags.allowBackgroundJobs || !flags.allowApiRequests ||
      !flags.allowEngineWrites || (!opts?.observeOnly && mode==='enabled' && (!flags.allowAccrualIntegration || !isBonus2UnifiedAccrualEnabled()))) return empty;
  const databaseUrl=serverEnv().databaseUrl ?? '';
  const release=renderRelease(databaseUrl);
  const dbName=release?'release':assertLocalTestDatabase(databaseUrl).dbName;
  const boundary=process.env.BONUS2_ACTIVATION_AT ?? '';
  if (!Number.isFinite(Date.parse(boundary))) throw new Error('Missing activation boundary');
  const sql=db();
  if (release) await assertRelease(sql,mode,boundary);
  else await assertIsolatedTestDbMarker(sql);
  const baseUrl=process.env.BONUS2_LOCAL_MOCK;
  if (baseUrl && !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseUrl)) throw new Error('Invalid local mock');
  if (!baseUrl && process.env.SSTATS_ENABLED!=='true') return empty;
  const maxMatches = Math.max(0, opts?.maxMatches ?? Number.POSITIVE_INFINITY);
  let maxExternalRequests = Math.max(0, opts?.maxExternalRequests ?? Number.POSITIVE_INFINITY);
  const maxRetries = Math.max(0, opts?.maxRetries ?? 2);
  const client=new SstatsClient({baseUrl,usePersonalKey:!baseUrl,cacheDir:join(tmpdir(),'fr-b96',dbName),maxRetries,lane:opts?.observeOnly?'observe':'sync'});
  const errors:string[]=[];
  const requests=new Map<string,Promise<{data:unknown;httpStatus?:number}>>();
  const failedMatches=new Set<string>();
  let evaluationsStored=0, snapshotsStored=0, skipped=0, budgetStopped=false, budgetExhausted=false;
  let stopReason: Bonus2RunResult['stopReason'] = 'completed';
  await sql.begin(async tx=>{
    if (release) await assertRelease(tx,mode,boundary);
    await linkDirect(tx,boundary);
  });
  const liveEnabled=await liveImpactEnabled(sql);
  // B22 (1B+2): bounded unambiguous recovery of missing SStats links (all providers, active season, in-scope).
  let linksRecovered = 0;
  let linksAttempted = 0;
  const recover=async(recoveryClient:SstatsClient,limit:number)=>{
  try {
    const rec = await recoverMissingSstatsLinks(sql, recoveryClient, limit, errors);
    linksRecovered = rec.recovered;
    linksAttempted = rec.attempted;
  } catch (e:any) {
    errors.push(`link_recover:${String((e as any)?.message || e).slice(0,120)}`);
  }
  if (linksRecovered > 0) {
    await sql.begin(async tx=>{ if (release) await assertRelease(tx,mode,boundary); await linkDirect(tx,boundary); });
  }
  };
  if(!liveEnabled)await recover(client,Math.min(30,maxExternalRequests));
  const jobs=opts?.observeOnly || mode==='enabled'
    ? await dueProtocols(sql,{...leagueIds,FIC:1168},!opts?.observeOnly) : [];
  if(mode==='enabled') {
    try { await projectPaidSquads(sql,timeLeft); }
    catch(error) { errors.push('squad52_projection:'+((error as {code?:string})?.code??'processing_failed')); }
  }
  if (opts?.observeOnly) {
    const [budget]=await sql`select singleton from sstats_budget where singleton`;
    if (!budget) {
      const [progress]=await sql`select count(*)::int as total,count(protocol)::int as loaded,
        count(*) filter(where stage=3)::int as stable,count(*) filter(where next_at is not null)::int as pending,
        (select b16_reserved from sstats_budget where singleton) as reserved from bonus2_protocol_queue`;
      return {...empty,progress,budgetStopped:true,budgetExhausted:true,stopReason:'global_budget_exhausted'};
    }
  }
  const slots=await eligible(sql,boundary,mode);
  const counts=new Map<string,number>();
  for (const s of slots) counts.set(s.lineupSlotId,(counts.get(s.lineupSlotId)??0)+1);
  const seen=new Set<string>();
  const processedMatchIds=new Set<string>();

  const noteError = (kind:string, id:string, e:unknown) => {
    const msg = (e as {code?:string})?.code ?? (kind==='http'?'request_failed':'processing_failed');
    const status = (e as any)?.status;
    errors.push(`${kind}:${id}${status?`:http${status}`:''}:${msg.slice(0,180)}`);
    if (status === 429) budgetExhausted = true;
  };

  for (const slot of slots) {
    if (!timeLeft()) { budgetStopped=true; stopReason='time_budget'; break; }
    if (budgetExhausted) { stopReason='global_budget_exhausted'; budgetStopped=true; break; }
    const id=slot.lineupSlotId;
    if (seen.has(id)) continue;
    seen.add(id);
    if (counts.get(id)!==1) { errors.push('snapshot:'+id+':ambiguous_slot_mapping'); skipped++; continue; }
    let check: Awaited<ReturnType<typeof claimCheck>> | undefined;
    try {
      const {identity,key,flash,player,team,side,previous,...input}=slot;
      // Preliminary: store shadow evaluation immediately if missing (no accrual). Does not consume confirmation state.
      const hasShadowEval = mode==='shadow' ? await sql`select 1 from player_performance_evaluations where lineup_slot_id=${id} and match_id=${slot.matchId} and engine_mode='shadow' limit 1` : [];
      const needPreliminary = mode==='shadow' && hasShadowEval.length===0;

      // B20: reuse already-confirmed shadow evaluation (2 independent observations, check done)
      // to avoid re-fetching SStats and re-waiting 6/24 in enabled mode.
      if (mode === 'enabled') {
        const [alreadyEnabled] = await sql<any[]>`select 1 from player_performance_evaluations where lineup_slot_id=${id} and match_id=${slot.matchId} and engine_mode='enabled' and status='resolved' and finalizable_now=true limit 1`;
        if (alreadyEnabled) { skipped++; continue; }
        const [shadowStable] = await sql<any[]>`
          select e.source_stats, e.provider_player_id, e.provider_match_id
          from player_performance_evaluations e
          join bonus2_checks c on c.slot_id=e.lineup_slot_id and c.mode='shadow'
          where e.lineup_slot_id=${id} and e.match_id=${slot.matchId}
            and e.engine_mode='shadow' and e.status='resolved' and e.finalizable_now=true
            and c.phase='done'
          limit 1`;
        if (shadowStable && shadowStable.provider_player_id === slot.player && shadowStable.provider_match_id === slot.flash && shadowStable.source_stats) {
          const pkg = evaluateSlot(input, shadowStable.source_stats as NormalizedPlayerMatchStats, 'enabled');
          const result = await applyBonus2Package(sql,pkg,{databaseUrl,mode,releaseBoundary:boundary,beforeApply:async tx=>{
            const current=await eligible(tx,boundary,mode,id);
            if (current.length!==1 || JSON.stringify(current[0])!==JSON.stringify(slot) || !isBonus2UnifiedAccrualEnabled())
              throw new Error('Slot changed');
          },onEvaluation:tx=>achievements(tx,slot.profileId,slot.seasonId,boundary),onFirstAward:tx=>firstCardAward(tx,slot)});
          if (result.warnings.length) errors.push('review:'+id+':'+result.warnings.join('|').slice(0,160));
          evaluationsStored++;
          continue;
        }
        // No confirmed shadow result: if shadow already marked no_stats/held, don't spend SStats budget.
        const [shadowHeld] = await sql<any[]>`select 1 from bonus2_checks where slot_id=${id} and mode='shadow' and phase='first' and reason in ('no_stats','incomplete_stats') and (next_at='infinity'::timestamptz or next_at is null) limit 1`;
        if (shadowHeld) { skipped++; continue; }
        // Otherwise fall through to normal enabled processing (new/fresh matches).
      }

      if (!requests.has(flash) && (processedMatchIds.size>=maxMatches || client.stats.requests>=maxExternalRequests)) {
        budgetStopped=true;
        stopReason=processedMatchIds.size>=maxMatches?'max_matches':'max_external_requests';
        break;
      }
      check=await claimCheck(sql,id,mode,digest([identity,key,flash,player,team,side,input]),needPreliminary);
      if (!check) { skipped++; continue; }
      const confirmationCheck=check;

      // Budget guard before creating a new external fetch.
      if (!requests.has(slot.flash)) {
        client.maxRetries=Math.min(maxRetries,maxExternalRequests-client.stats.requests-1);
        if (processedMatchIds.size >= maxMatches) { budgetStopped=true; stopReason='max_matches'; if (confirmationCheck) await releaseClaim(sql,confirmationCheck,'max_matches'); break; }
        if (client.stats.requests >= maxExternalRequests) { budgetStopped=true; stopReason='max_external_requests'; if (confirmationCheck) await releaseClaim(sql,confirmationCheck,'max_external_requests'); break; }
        processedMatchIds.add(slot.flash);
        const p = client.getJson('/Ls/GameLineups',{id:slot.flash},{force:true})
          .then(r=>({data:r.fromCache ? null : r.data, httpStatus:200 as const}))
          .catch(e=>{ noteError('http', slot.flash, e); throw e; });
        requests.set(slot.flash, p);
      }

      if (failedMatches.has(slot.flash)) { if (confirmationCheck) await releaseClaim(sql,confirmationCheck,'match_fetch_failed'); skipped++; continue; }
      let payload: unknown;
      try {
        payload = (await requests.get(slot.flash)!).data;
      } catch (e) {
        failedMatches.add(slot.flash);
        if (confirmationCheck) await releaseClaim(sql,confirmationCheck,budgetExhausted?'quota':'http_error');
        skipped++;
        if (budgetExhausted) { stopReason='global_budget_exhausted'; budgetStopped=true; break; }
        continue;
      }
      if (budgetExhausted) { stopReason='global_budget_exhausted'; budgetStopped=true; }
      if (client.stats.requests > maxExternalRequests) { budgetStopped=true; if (stopReason==='completed') stopReason='max_external_requests'; }

      const stats=statsFor(slot,payload);
      if (!stats) { errors.push('stats:'+id+':no_matching_player_stats'); if (confirmationCheck) await releaseClaim(sql,confirmationCheck,'no_stats'); skipped++; continue; }
      const pkg=evaluateSlot(input,stats,mode);
      const ev=pkg.performanceEvaluations[0]!;
      const ready=ev.finalizableNow && ev.status==='resolved' && ev.participated===true;
      const hash=meaningful(stats,input.positionGroup,ready);
      if (!hash || !ready) {
        if (mode!=='shadow') errors.push('pending:'+id+':evaluation_not_finalizable');
        if (mode!=='shadow' || !needPreliminary) {
          await releaseClaim(sql,confirmationCheck,'incomplete_stats');
          skipped++; continue;
        }
      }

      // Confirmation observation (only when check was due).
      const stable = !needPreliminary && ready && hash ? await observe(sql,confirmationCheck,hash,stats,ev.provenMultiplier) : false;

      if (mode==='shadow') {
        // B15.1/B15.3: store preliminary/observed shadow evaluation for display (no accrual, no score events).
        const inserted=await sql.begin(async tx=>{
          if (needPreliminary && !ready) {
            const held=await tx`update bonus2_checks set claim=null,reason='incomplete_stats' where slot_id=${id} and mode='shadow' and claim=${confirmationCheck.token} returning slot_id`;
            if (!held.length) throw new Error('Expired partial claim');
          } else if (needPreliminary) {
            const [locked]=await tx`update bonus2_checks set claim=null,attempt=0,retry_from=null,reason=null,
              next_at=greatest(first_ft+${intervals().first}*interval '1 minute',now()+interval '1 minute')
              where slot_id=${id} and mode='shadow' and claim=${confirmationCheck.token} returning slot_id`;
            if (!locked) throw new Error('Expired preliminary claim');
          }
          const snapshot=await versionStats(tx,confirmationCheck,stats);
          const e = {...ev,snapshotId:snapshot.id,finalizableNow:stable, engineMode:'shadow', awardedPoints:0, topupPoints:0, finalizedAt: stable ? (ev.finalizedAt ?? new Date().toISOString()) : null, manualReviewReason: stable ? null : 'preliminary_observation'};
          await tx`
            insert into public.player_performance_evaluations (
              season_id, match_id, matchday_id, lineup_slot_id, profile_id, card_instance_id, card_rarity, position_group,
              provider, provider_player_id, provider_match_id, snapshot_id, rule_version, status, participated,
              base_eligible_proven, max_proven_level, provisional_level, finalizable_now, possible_higher_blocked_by_unknown,
              blocked_levels, unknown_reasons, matched_criteria, level_evals, source_stats,
              base_points, proven_multiplier, provisional_multiplier, proven_points, provisional_points, awarded_points, topup_points,
              engine_mode, manual_review_reason, finalized_at, next_recheck_at, recheck_attempt, evaluation_hash, first_evaluated_at, last_evaluated_at
            ) values (
              ${e.seasonId}::uuid, ${e.matchId}::uuid, ${e.matchdayId ?? null}, ${e.lineupSlotId}::uuid, ${e.profileId}::uuid, ${e.cardInstanceId}::uuid, ${e.cardRarity}, ${e.positionGroup},
              ${e.provider ?? 'sstats'}, ${e.providerPlayerId ?? null}, ${e.providerMatchId ?? null}, ${e.snapshotId ?? null}, ${e.ruleVersion}, ${e.status}, ${e.participated ?? null},
              ${e.baseEligibleProven}, ${e.maxProvenLevel}, ${e.provisionalLevel}, ${e.finalizableNow}, ${e.possibleHigherBlockedByUnknown},
              ${tx.json((e.blockedLevels ?? []) as any)}, ${tx.json((e.unknownReasons ?? []) as any)}, ${tx.json((e.matchedCriteria ?? []) as any)}, ${tx.json((e.levelEvals ?? []) as any)}, ${tx.json((e.sourceStats ?? {}) as any)},
              ${e.basePoints}, ${e.provenMultiplier}, ${e.provisionalMultiplier}, ${e.provenPoints}, ${e.provisionalPoints}, 0, 0,
              'shadow', ${e.manualReviewReason}, ${e.finalizedAt ?? null}::timestamptz, null, 0, ${e.evaluationHash}, now(), now()
            )
            on conflict (lineup_slot_id, match_id, rule_version, engine_mode) do update set
              snapshot_id=coalesce(excluded.snapshot_id, player_performance_evaluations.snapshot_id),
              status=excluded.status, participated=excluded.participated, base_eligible_proven=excluded.base_eligible_proven,
              max_proven_level=excluded.max_proven_level, provisional_level=excluded.provisional_level, finalizable_now=excluded.finalizable_now,
              possible_higher_blocked_by_unknown=excluded.possible_higher_blocked_by_unknown, blocked_levels=excluded.blocked_levels,
              unknown_reasons=excluded.unknown_reasons, matched_criteria=excluded.matched_criteria, level_evals=excluded.level_evals,
              source_stats=excluded.source_stats, base_points=excluded.base_points, proven_multiplier=excluded.proven_multiplier,
              provisional_multiplier=excluded.provisional_multiplier, proven_points=excluded.proven_points, provisional_points=excluded.provisional_points,
              awarded_points=0, topup_points=0, manual_review_reason=excluded.manual_review_reason,
              evaluation_hash=excluded.evaluation_hash, last_evaluated_at=now(), finalized_at=excluded.finalized_at
          `;
          if (stable && confirmationCheck) await finishCheck(tx,confirmationCheck);
          return snapshot.created;
        });
        if (inserted) snapshotsStored++;
        evaluationsStored++;
        continue;
      }
      if (!stable) { skipped++; continue; }
      const result=await applyBonus2Package(sql,pkg,{databaseUrl,mode,releaseBoundary:boundary,beforeApply:async tx=>{
        if (confirmationCheck) await finishCheck(tx,confirmationCheck);
        const current=await eligible(tx,boundary,mode,id);
        if (current.length!==1 || JSON.stringify(current[0])!==JSON.stringify(slot) || !isBonus2UnifiedAccrualEnabled())
          throw new Error('Slot changed');
        const snapshot=await versionStats(tx,confirmationCheck!,stats);
        ev.snapshotId=snapshot.id;
        if (snapshot.created) snapshotsStored++;
      },onEvaluation:tx=>achievements(tx,slot.profileId,slot.seasonId,boundary),onFirstAward:tx=>firstCardAward(tx,slot)});
      if (result.warnings.length) errors.push('review:'+id+':'+result.warnings.join('|').slice(0,160));
      evaluationsStored++;
    } catch (e) {
      noteError('apply', id, e);
      if (check) await releaseClaim(sql, check, 'apply_error').catch(()=>{});
      skipped++;
    }
  }
  let progress:Record<string,number>|undefined;
  if(opts?.observeOnly || jobs.length>0) {

    // Сначала используем уже полученные ответы слотов. Повторного HTTP в этом запуске нет.
    jobs.sort((a,b)=>Number(requests.has(b.flash))-Number(requests.has(a.flash)));
    for (const job of jobs) {
      if (!timeLeft()) {budgetStopped=true;stopReason='time_budget';break;}
      const existing=requests.get(job.flash);
      if (!existing && (budgetStopped || budgetExhausted || processedMatchIds.size>=maxMatches || client.stats.requests>=maxExternalRequests)) {
        budgetStopped=true;
        if (stopReason==='completed') stopReason=processedMatchIds.size>=maxMatches?'max_matches':'max_external_requests';
        break;
      }
      try {
        snapshotsStored+=await processProtocol(sql,job,async()=>{
          if (existing) return (await existing).data;
          processedMatchIds.add(job.flash);
          client.maxRetries=Math.min(maxRetries,maxExternalRequests-client.stats.requests-1);
          const result=await client.getJson('/Ls/GameLineups',{id:job.flash},{force:true});
          if(result.fromCache) throw new Error('cached_confirmation');
          return result.data;
        },statsFor);
      } catch(e) {
        if (!failedMatches.has(job.flash)) noteError('protocol',job.flash,e);
        if(budgetExhausted){budgetStopped=true;stopReason='global_budget_exhausted';break;}
      }
    }
    [progress]=await sql`select count(*)::int as total,count(protocol)::int as loaded,
      count(*) filter(where stage=3)::int as stable,count(*) filter(where next_at is null and stage<3)::int as review,
      count(*) filter(where next_at is not null)::int as pending,
      (select b16_reserved from sstats_budget where singleton) as reserved
      from bonus2_protocol_queue`;
  }
  if (errors.length && stopReason==='completed') stopReason='error';
  let recoveryRequests=0;
  if(liveEnabled && !budgetExhausted && timeLeft() && client.stats.requests<maxExternalRequests){
    const recovery=new SstatsClient({baseUrl,usePersonalKey:!baseUrl,cacheDir:client.cacheDir,maxRetries:0,timeoutMs:4000,lane:'recovery'});
    await recover(recovery,Math.min(2,maxExternalRequests-client.stats.requests));
    recoveryRequests=recovery.stats.requests;
  }
  return { transport:client.stats.attempts,progress,errors, mode: mode as any, observeOnly: !!opts?.observeOnly, eligibleSlots: slots.length, processedMatches: processedMatchIds.size, httpRequests: client.stats.requests+recoveryRequests, retries: client.stats.retries, snapshotsStored, evaluationsStored, skipped, budgetStopped, budgetExhausted, stopReason, linksRecovered, linksAttempted, sstatsDiag: client.stats.diag };
}
