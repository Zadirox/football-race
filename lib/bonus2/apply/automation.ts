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
      l.id as "slotId",l.slot,e.id as "sourceEventKey",e.proven_multiplier::float as multiplier,
      m.kickoff_utc::text as "matchAt",e.finalized_at::text as "finalizedAt",
      (e.status='resolved' and e.finalizable_now and e.finalized_at is not null) as ready
    from lineup_slots l join matches m on m.id=l.match_id
    left join player_performance_evaluations e on e.lineup_slot_id=l.id and e.match_id=m.id and e.engine_mode='enabled'
    where l.profile_id=${profile} and l.season_id=${season} and m.kickoff_utc>=${boundary}::timestamptz
      and (m.status='FT' or (m.kickoff_utc<=now() and m.status in ('NS','LIVE','HT'))) order by m.kickoff_utc,l.id`;
  await recordB6PerformanceAchievementsSafe({profileId:profile,seasonId:season,transaction:sql,
    events:rows.filter(r=>r.ready),activationBoundaryIso:boundary,pendingEarlierMatchBlocksHotHand:rows.some(r=>!r.ready)});
}

export type Bonus2RunResult = {
  progress?: Record<string,number>; errors: string[]; mode: 'enabled'|'shadow'|'disabled'; observeOnly: boolean;
  eligibleSlots: number; processedMatches: number; httpRequests: number; retries: number;
  snapshotsStored: number; evaluationsStored: number; skipped: number;
  budgetStopped: boolean; budgetExhausted: boolean; stopReason: 'completed'|'max_matches'|'max_external_requests'|'global_budget_exhausted'|'time_budget'|'error';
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
  const jobs=opts?.observeOnly ? await dueProtocols(sql,{...leagueIds,FIC:1168}) : [];
  if (opts?.observeOnly) {
    const [budget]=await sql`select b16_reserved, daily_limit,
      (select count(*) from unnest(daily_starts) t where t>extract(epoch from clock_timestamp())*1000-86400000) recent
      from sstats_budget where singleton`;
    if (budget && budget.b16_reserved>=3 && budget.b16_reserved<6) {
      maxExternalRequests=Math.min(maxExternalRequests,6-budget.b16_reserved);
    }
    if (!budget || budget.b16_reserved>=519 || Number(budget.recent)>=budget.daily_limit) {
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
          },onEvaluation:tx=>achievements(tx,slot.profileId,slot.seasonId,boundary),onFirstAward:async tx=>{
            if (!serverEnv().achievementsEnabled) return;
            const scope={profileId:slot.profileId,seasonId:slot.seasonId};
            await recordAchievementProgressInTransaction(tx,{...scope,metric:'lineup_bonuses_received',value:1});
            const [missing]=await tx`select 1 from lineup_slots l where l.match_id=${slot.matchId}
              and l.profile_id=${slot.profileId} and not exists(select from lineup_card_results r
                where r.lineup_slot_id=l.id and r.awarded) limit 1`;
            if (!missing) await recordAchievementProgressInTransaction(tx,{...scope,metric:'max_lineup_bonus_received',value:1});
          }});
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
      },onEvaluation:tx=>achievements(tx,slot.profileId,slot.seasonId,boundary),onFirstAward:async tx=>{
        if (!serverEnv().achievementsEnabled) return;
        const scope={profileId:slot.profileId,seasonId:slot.seasonId};
        await recordAchievementProgressInTransaction(tx,{...scope,metric:'lineup_bonuses_received',value:1});
        const [missing]=await tx`select 1 from lineup_slots l where l.match_id=${slot.matchId}
          and l.profile_id=${slot.profileId} and not exists(select from lineup_card_results r
            where r.lineup_slot_id=l.id and r.awarded) limit 1`;
        if (!missing) await recordAchievementProgressInTransaction(tx,{...scope,metric:'max_lineup_bonus_received',value:1});
      }});
      if (result.warnings.length) errors.push('review:'+id+':'+result.warnings.join('|').slice(0,160));
      evaluationsStored++;
    } catch (e) {
      noteError('apply', id, e);
      if (check) await releaseClaim(sql, check, 'apply_error').catch(()=>{});
      skipped++;
    }
  }
  let progress:Record<string,number>|undefined;
  if(opts?.observeOnly) {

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
  return { transport:client.stats.attempts,progress,errors, mode: mode as any, observeOnly: !!opts?.observeOnly, eligibleSlots: slots.length, processedMatches: processedMatchIds.size, httpRequests: client.stats.requests, retries: client.stats.retries, snapshotsStored, evaluationsStored, skipped, budgetStopped, budgetExhausted, stopReason };
}
