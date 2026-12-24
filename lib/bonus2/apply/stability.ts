import { createHash, randomUUID } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import type { Db } from '../../db';
import { computeNextRecheck } from '../performance/retry_schedule';
import { getPerformanceRulesV3 } from '../performance/config_v3';
import type { NormalizedPlayerMatchStats, PerformancePosition } from '../performance/types';

type Mode='enabled'|'shadow';
export function intervals() {
  const first=Number(process.env.BONUS2_FIRST_MINUTES??360);
  const second=Number(process.env.BONUS2_SECOND_MINUTES??1440);
  if (!Number.isSafeInteger(first)||!Number.isSafeInteger(second)||first<1||second<=first||second>525600)
    throw new Error('Проверьте интервалы подтверждения Bonus 2.0');
  return {first,second};
}
export function digest(data:unknown) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}
export function meaningful(stats:NormalizedPlayerMatchStats, position:PerformancePosition, resolved=false) {
  const rule=getPerformanceRulesV3().positions[position];
  const fields=new Set(['minutesPlayed',...[...rule.x1,...rule.x1_5,...rule.x2].flatMap(c=>c.fields)]);
  const values=Array.from(fields).sort().map(k=>[k,stats[k as keyof NormalizedPlayerMatchStats]]);
  // Только v3 определяет, может ли неизвестный показатель изменить уровень.
  // null остаётся частью сравнения, появление значения меняет контрольную сумму.
  if (values.some(pair=>!Number.isFinite(pair[1]) && !(resolved && pair[1]===null))) return null;
  return digest(values);
}

export async function claimCheck(sql:Db,id:string,mode:Mode,context:string,preliminary=false) {
  const {first,second}=intervals();
  return sql.begin(async tx=>{
    // First confirmation is due at +first minutes (default 6h). Preliminary analytics is stored separately.
    await tx`insert into bonus2_checks(slot_id,mode,context_key,first_ft,next_at,second_at)
      select ${id},${mode},${context},b.verified_at,
        case when ${preliminary} then now() else b.verified_at+${first}*interval '1 minute' end,
        b.verified_at+${second}*interval '1 minute'
      from lineup_slots l join bonus2_match_links b on b.match_id=l.match_id
      where l.id=${id} and b.revoked_at is null
      on conflict do nothing`;
    const [row]=await tx`select *,clock_timestamp() as stamp from bonus2_checks
      where slot_id=${id} and mode=${mode} and next_at<=now() for update skip locked`;
    if (!row || (preliminary && row.phase!=='first')) return;
    if (row.context_key!==context) {
      await tx`update bonus2_checks set phase='review',next_at=null,claim=null,reason='context'
        where slot_id=${id} and mode=${mode}`;
      return;
    }
    const token=randomUUID();
    // До HTTP резервируем следующую попытку. Авария не сбрасывает лимит.
    const next=computeNextRecheck(row.retry_from??row.stamp,row.attempt);
    const due=next.nextRecheckAt;
    await tx`update bonus2_checks set claim=${token},attempt=attempt+1,
      retry_from=coalesce(retry_from,now()),reason='incomplete',
      next_at=case when ${due}::timestamptz is null then null
        else greatest(${due}::timestamptz,now()+interval '5 minutes') end
      where slot_id=${id} and mode=${mode}`;
    return {token,id,mode,phase:String(row.phase),sample:row.sample as string|null};
  });
}
type Claim=NonNullable<Awaited<ReturnType<typeof claimCheck>>>;

export async function releaseClaim(sql:Db,check:Claim,reason:string) {
  await sql`update public.bonus2_checks set claim=null, reason=${reason},
    attempt=case when ${reason}='quota' then greatest(0,attempt-1) else attempt end,
    next_at=case when ${reason}='quota' then now()+interval '5 minutes' else next_at end
    where slot_id=${check.id} and mode=${check.mode} and claim=${check.token}`;
}

export async function observe(sql:Db,check:Claim,hash:string,stats:NormalizedPlayerMatchStats,multiplier:number) {
  const {id,token,mode,phase}=check;
  return sql.begin(async tx=>{
    const [row]=await tx`select * from bonus2_checks where slot_id=${id} and mode=${mode} and claim=${token} for update`;
    if (!row) return false;
    await tx`insert into bonus2_observations(slot_id,mode,claim,digest,stats,multiplier,phase)
      values(${id},${mode},${token},${hash},${tx.json({...stats})},${multiplier},${phase})`;
    if (phase==='late' || (phase==='second' && check.sample===hash)) return true;
    if (phase==='first') {
      await tx`update bonus2_checks set phase='second',sample=${hash},sampled_at=now(),
        next_at=greatest(second_at,now()+${intervals().second-intervals().first}*interval '1 minute'),attempt=attempt-1,retry_from=null,claim=null,reason=null
        where slot_id=${id} and mode=${mode}`;
    } else {
      await tx`update bonus2_checks set sample=${hash},sampled_at=now(),claim=null,reason='changed'
        where slot_id=${id} and mode=${mode}`;
    }
    return false;
  });
}

// В одной транзакции с проводкой. После выдачи ограниченный цикл поздних проверок.
export async function finishCheck(tx:TransactionSql,check:Claim) {
  const {id,mode,token,phase}=check;
  const late=phase==='late';
  const [row]=await tx`update bonus2_checks set claim=null,reason=null,
    phase=case when mode='shadow' or (${late} and next_at is null) then 'done' else 'late' end,
    next_at=case when mode='shadow' then null when ${late} then next_at else now()+interval '5 minutes' end,
    retry_from=case when ${late} then retry_from else now() end,
    attempt=case when ${late} then attempt else 1 end
    where slot_id=${id} and mode=${mode} and claim=${token} returning slot_id`;
  if (!row) throw new Error('Истёк допуск к начислению');
}

// Отдельный снимок статистики, не путать со снимком компенсации.
// Выполняется после блокировки пакета и повторной проверки привязок.
export async function versionStats(tx:TransactionSql,check:Claim|{matchId:string},stats:NormalizedPlayerMatchStats) {
  const match=stats.providerMatchId,player=stats.providerPlayerId;
  if (!match || !player || !stats.teamId) throw new Error('Нет привязки статистики');
  const hash=digest(stats);
  await tx`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify([stats.provider,match,player])},0))`;
  const [last]=await tx`select id,source_payload_hash,snapshot_version,provider_team_id
    from player_match_stat_snapshots where provider=${stats.provider} and provider_match_id=${match}
    and provider_player_id=${player} and is_latest for update`;
  if (last && last.provider_team_id!==stats.teamId) throw new Error('Изменилась команда');
  if (last?.source_payload_hash===hash) return {id:String(last.id),created:false};
  if (last) await tx`update player_match_stat_snapshots set is_latest=false where id=${last.id}`;
  const [next]=await tx`insert into player_match_stat_snapshots
    (provider,provider_match_id,provider_player_id,provider_team_id,competition_id,match_date,
     home_team_id,away_team_id,position_raw,position_group,played,minutes_played,stats_normalized,
     source_payload_hash,fetched_at,snapshot_version,supersedes_snapshot_id)
    select ${stats.provider},${match},${player},${stats.teamId},b.game#>>'{season,league,id}',
      (b.kickoff at time zone 'Europe/Moscow')::date,b.game#>>'{homeTeam,flashId}',b.game#>>'{awayTeam,flashId}',
      ${stats.positionRaw},${stats.positionGroup},${stats.played},${stats.minutesPlayed},${tx.json({...stats})},${hash},
      clock_timestamp(),${(last?.snapshot_version??0)+1},${last?.id??null}
    from bonus2_match_links b where b.match_id=${'matchId' in check ? tx`${check.matchId}::uuid` : tx`(select match_id from lineup_slots where id=${check.id})`}
      and b.game->>'flashId'=${match}
    and b.revoked_at is null returning id`;
  if (!next) throw new Error('Снимок не сохранён');
  return {id:String(next.id),created:true};
}
