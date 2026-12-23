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
import { computeNextRecheck } from '../performance/retry_schedule';
import { applyBonus2Package, assertIsolatedTestDbMarker, assertLocalTestDatabase } from './accrual-apply';
import { isBonus2UnifiedAccrualEnabled } from './service';
import { evaluateSlot } from './evaluate-slot';

import manifest from './approved-identities.json';

// Fail closed even when the historical DB still says auto_confirmed (e.g. Diao).
const approved = new Map<string,string[]>(Object.entries(manifest));
type Slot = Parameters<typeof evaluateSlot>[0] & {
  identity: string[]; key: string; flash: string; player: string; team: string; side: number; previous: string | null;
};

// Repeat under row locks after HTTP. Never infer the country/team from the player name.
async function eligible(sql: Db | TransactionSql, boundary: string, id?: string) {
  const rows = await sql<Slot[]>`
    select l.id as "lineupSlotId",l.profile_id as "profileId",l.season_id as "seasonId",
      l.match_id as "matchId",l.matchday_id as "matchdayId",l.card_instance_id as "cardInstanceId",
      c.role_group as "positionGroup", c.rarity as "cardRarity", d.game_date::text as "gameDate",
      s.id as "snapshotId",s.points_multiplier::float as multiplier, ls.internal_player_key as key,
      array[ls.canonical_player_key,sa.provider_player_id,ls.provider_player_id,sa.provider_team_id,
        coalesce(ls.provider_team_id,''),ls.provider_birth_date::text] as identity,
      m.raw->>'flashId' as flash,ls.provider_player_id as player,
      t.team->>'flashId' as team,t.side,e.evaluation_hash as previous
    from lineup_slots l join matches m on m.id=l.match_id
    join matchdays d on d.id=l.matchday_id and d.season_id=l.season_id
    join matchday_matches mm on mm.match_id=m.id and mm.matchday_id=d.id and mm.in_scope
    join card_instances ci on ci.id=l.card_instance_id
    join cards c on c.id=ci.card_id join card_sets cs on cs.id=c.set_id
    left join clubs cl on cl.id=c.club_id left join national_teams nt on nt.id=c.national_team_id
    join player_provider_identities ls on ls.internal_player_key=
        (case cs.kind when 'club' then 'club:'||cl.slug else 'nation:'||nt.slug end)||':'||c.player_slug
      and ls.provider='sstats_ls' and ls.status in ('confirmed','auto_confirmed')
    join player_provider_identities sa on sa.internal_player_key=ls.internal_player_key
      and sa.provider='sstats_sa' and sa.status in ('confirmed','auto_confirmed')
      and sa.canonical_player_key=ls.canonical_player_key and sa.provider_birth_date=ls.provider_birth_date
    join lateral (values (1,m.raw->'homeTeam'),(2,m.raw->'awayTeam')) t(side,team)
      on t.team->>'id'=sa.provider_team_id and (ls.provider_team_id is null or ls.provider_team_id=t.team->>'flashId')
    join catchup_daily_snapshots s on s.season_id=l.season_id and s.profile_id=l.profile_id
      and s.game_date=d.game_date and s.engine_mode='enabled'
    left join player_performance_evaluations e on e.lineup_slot_id=l.id and e.engine_mode='enabled'
    where m.status='FT' and m.provider='sstats' and m.external_id=m.raw->>'id'
      and m.raw->>'statusName' ilike 'finished' and m.kickoff_utc>=${boundary}::timestamptz
      and m.raw->>'flashId'<>'' and t.team->>'flashId'<>''
      and m.raw#>>'{homeTeam,id}' <> m.raw#>>'{awayTeam,id}'
      and m.raw#>>'{homeTeam,flashId}' <> m.raw#>>'{awayTeam,flashId}'
      and not exists (select from matches duplicate where duplicate.id<>m.id
        and duplicate.provider='sstats' and duplicate.raw->>'flashId'=m.raw->>'flashId')
      and not exists (select from player_provider_identities other
        where other.status in ('confirmed','auto_confirmed')
          and ((other.provider=ls.provider and other.provider_player_id=ls.provider_player_id)
            or (other.provider=sa.provider and other.provider_player_id=sa.provider_player_id))
          and other.canonical_player_key is distinct from ls.canonical_player_key)
      and not exists(select from lineup_card_results r where r.lineup_slot_id=l.id and r.method='manual')
      and (e.id is null or (e.status='resolved' and e.provider_player_id=ls.provider_player_id
        and e.provider_match_id=m.raw->>'flashId' and (e.next_recheck_at<=now() or (e.next_recheck_at is null and e.recheck_attempt=0))))
      ${id ? sql`and l.id=${id} for update of l for share of m,ls,sa,c,ci,s,mm` : sql`order by m.kickoff_utc,l.id`}`;
  return rows.filter(row => {
    const expected = approved.get(row.key);
    return expected && expected.length === row.identity.length && expected.every((v,i) => row.identity[i] === v);
  });
}

function statsFor(slot: Slot, payload: any) {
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
      !Number.isFinite(st.rating) || st.rating<=0 || !Number.isInteger(st.goals) ||
      !Number.isInteger(st.assists) || st.goals<0 || st.assists<0) return;
  // The provider supplies integer counters. Never coerce a flag or string to a goal, save or tackle.
  const counters = ['minutesPlayed','saves','goalsConceded','penaltiesSaved','tacklesWon','interceptions',
    'clearances','keyPasses','dribblesWon','shotsOnTarget','passesTotal','passesAccurate'];
  if (counters.some(key => st[key] != null && (!Number.isSafeInteger(st[key]) || st[key]<0)) ||
      (st.lineupPlayerId!=null && st.lineupPlayerId!==raw.id) ||
      (st.passesTotal!=null && st.passesAccurate!=null && st.passesAccurate>st.passesTotal)) return;
  return normalizeLineupPlayer(raw,{provider:'sstats_ls',providerMatchId:slot.flash,teamId:slot.team});
}

async function achievements(sql: Db, profile: string, season: string, boundary: string) {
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
  await recordB6PerformanceAchievementsSafe({profileId:profile,seasonId:season,sql,
    events:rows.filter(r=>r.ready),activationBoundaryIso:boundary,pendingEarlierMatchBlocksHotHand:rows.some(r=>!r.ready)});
}

// Claim before HTTP, so a crash or concurrent worker cannot restart the schedule.
async function claimCheck(sql: Db, id: string) {
  return sql.begin(async tx=>{
    await tx`insert into sstats_slot_checks(slot_id) values(${id}) on conflict do nothing`;
    const [row]=await tx`select first_at,attempts from sstats_slot_checks
      where slot_id=${id} and next_at<=now() for update`;
    if (!row) return;
    const next=computeNextRecheck(row.first_at,row.attempts);
    await tx`update sstats_slot_checks set attempts=attempts+1,
      next_at=${next.nextRecheckAt},reason='incomplete' where slot_id=${id}`;
    return row.attempts+1;
  });
}

export async function runFinishedCardBonuses() {
  const flags=resolveBonus2FeatureFlags();
  if (flags.mode!=='enabled' || !flags.allowBackgroundJobs || !flags.allowApiRequests ||
      !flags.allowEngineWrites || !flags.allowAccrualIntegration || !isBonus2UnifiedAccrualEnabled()) return [];
  const databaseUrl=serverEnv().databaseUrl ?? '';
  const {dbName}=assertLocalTestDatabase(databaseUrl);
  const boundary=process.env.BONUS2_ACTIVATION_AT ?? '';
  if (!Number.isFinite(Date.parse(boundary))) throw new Error('Missing activation boundary');
  const sql=db();
  await assertIsolatedTestDbMarker(sql);
  const baseUrl=process.env.BONUS2_LOCAL_MOCK;
  if (baseUrl && !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseUrl)) throw new Error('Invalid local mock');
  if (!baseUrl && process.env.SSTATS_ENABLED!=='true') return [];
  const client=new SstatsClient({baseUrl,usePersonalKey:!baseUrl,cacheDir:join(tmpdir(),'fr-b96',dbName)});
  const errors:string[]=[];
  const requests=new Map<string,Promise<unknown>>();
  const profiles=new Map<string,Set<string>>();
  const slots=await eligible(sql,boundary);
  const counts=new Map<string,number>();
  for (const s of slots) counts.set(s.lineupSlotId,(counts.get(s.lineupSlotId)??0)+1);
  const seen=new Set<string>();
  for (const slot of slots) {
    const id=slot.lineupSlotId;
    if (seen.has(id)) continue;
    seen.add(id);
    if (counts.get(id)!==1) { errors.push('snapshot:'+id); continue; }
    try {
      const attempt=await claimCheck(sql,id);
      if (!attempt) continue;
      if (!requests.has(slot.flash)) requests.set(slot.flash,
        client.getJson('/Ls/GameLineups',{id:slot.flash},{cacheTtlMs:300000}).then(r=>r.data));
      const payload=await requests.get(slot.flash);
      const stats=statsFor(slot,payload);
      if (!stats) { errors.push('stats:'+id); continue; }
      const {identity,key,flash,player,team,side,previous,...input}=slot;
      const pkg=evaluateSlot(input,stats);
      const ev=pkg.performanceEvaluations[0]!;
      if (!ev.finalizableNow || ev.status!=='resolved' || !ev.participated) { errors.push('pending:'+id); continue; }
      // FT does not certify player statistics. Only isolated replay fixtures
      // can simulate finality until a real provider guarantee is verified.
      if (!baseUrl || (payload as {fixtureFinal?:boolean})?.fixtureFinal!==true) {
        await sql`update sstats_slot_checks set next_at=null,reason='unverified_finality'
          where slot_id=${id} and attempts=${attempt}`;
        errors.push('review:'+id);
        continue;
      }
      const result=await applyBonus2Package(sql,pkg,{databaseUrl,mode:'enabled',beforeApply:async tx=>{
        const claimed=await tx`delete from sstats_slot_checks where slot_id=${id}
          and attempts=${attempt} returning slot_id`;
        if (!claimed.length) throw new Error('Check expired');
        const current=await eligible(tx,boundary,id);
        if (current.length!==1 || JSON.stringify(current[0])!==JSON.stringify(slot) || !isBonus2UnifiedAccrualEnabled())
          throw new Error('Slot changed');
      },onFirstAward:async tx=>{
        if (!serverEnv().achievementsEnabled) return;
        const scope={profileId:slot.profileId,seasonId:slot.seasonId};
        await recordAchievementProgressInTransaction(tx,{...scope,metric:'lineup_bonuses_received',value:1});
        const [missing]=await tx`select 1 from lineup_slots l where l.match_id=${slot.matchId}
          and l.profile_id=${slot.profileId} and not exists(select from lineup_card_results r
            where r.lineup_slot_id=l.id and r.awarded) limit 1`;
        if (!missing) await recordAchievementProgressInTransaction(tx,{...scope,metric:'max_lineup_bonus_received',value:1});
      }});
      if (result.warnings.length) errors.push('review:'+id);
      const pair=slot.profileId+':'+slot.seasonId;
      if (!profiles.has(pair)) profiles.set(pair,new Set());
      profiles.get(pair)!.add(id);
    } catch { errors.push('apply:'+id); }
  }
  for (const [pair,ids] of profiles) {
    const profile=pair.split(':')[0]!;
    const season=pair.split(':')[1]!;
    await achievements(sql,profile,season,boundary);
    const evaluations=await sql`select id, first_evaluated_at,recheck_attempt from player_performance_evaluations
      where profile_id=${profile} and season_id=${season} and engine_mode='enabled' and provider='sstats_ls' and lineup_slot_id in ${sql([...ids])}
      and (next_recheck_at<=now() or (next_recheck_at is null and recheck_attempt=0))`;
    for (const e of evaluations) {
      const next=computeNextRecheck(e.first_evaluated_at,e.recheck_attempt);
      await sql`update player_performance_evaluations set next_recheck_at=${next.nextRecheckAt},
        recheck_attempt=recheck_attempt+1 where id=${e.id} and recheck_attempt=${e.recheck_attempt}`;
    }
  }
  return errors;
}
