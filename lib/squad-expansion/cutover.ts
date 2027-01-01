import { randomUUID } from 'node:crypto';
import type { Db } from '@/lib/db';
import { blankDraft, normalizePrimary, type Role, type SquadDraft } from './engine';
import { SQUAD_52_PAID_RULE } from './paid';
import { saveSquad52OnTransaction } from '@/lib/repo/squad-expansion';

type Legacy = { id:string; match_id:string; matchday_id:string; season_id:string;
  profile_id:string; card_instance_id:string; role_group:Role; slot:'GK'|'OF1'|'OF2' };

export function convertLegacyLineup(rows: Legacy[]): SquadDraft {
  const draft=blankDraft();
  for(const row of rows) {
    const role=row.role_group;
    if((row.slot==='GK' && role!=='GK') || (row.slot!=='GK' && !['DEF','MID','FWD'].includes(role))) {
      throw new Error('Старое назначение по позиции не переносится');
    }
    const slot=draft.main[role] ? 'FLEX' : role;
    if(draft.main[slot] || (role==='GK' && slot==='FLEX')) throw new Error('Старый состав не помещается');
    draft.main[slot]=row.card_instance_id;
  }
  return normalizePrimary(draft);
}

export async function activatePaidSquadDay(sql:Db, date:string, expectedMatches:number, dryRun:boolean) {
  let verification:{matches:number;rosters:number;cards:number}|undefined;
  const rollback=new Error('squad52_verified_dry_run');
  try {
    return await sql.begin(async tx=>{
      await tx`set local lock_timeout='3s'`;
      await tx`set local statement_timeout='15000ms'`;
      await tx`select pg_advisory_xact_lock(hashtextextended('squad52:cutover',0))`;
      const fixtures=await tx<{id:string;kickoff_utc:Date;season_id:string;matchday_id:string; status:string; open:boolean}[]>`
        select m.id,m.kickoff_utc,md.season_id,md.id as matchday_id,m.status,m.kickoff_utc>clock_timestamp() as open
        from public.matches m join public.matchday_matches mm on mm.match_id=m.id and mm.in_scope
        join public.matchdays md on md.id=mm.matchday_id join public.seasons s on s.id=md.season_id and s.status='active'
        where (m.kickoff_utc at time zone 'Europe/Moscow')::date=${date}::date
        order by m.id for update of m
      `;
      if(fixtures.length!==expectedMatches || new Set(fixtures.map(m=>m.id)).size!==expectedMatches
        || fixtures.some(m=>m.status!=='NS'||!m.open)) throw new Error('Расписание отличается от согласованного');
      const ids=fixtures.map(m=>m.id);
      const existing=await tx`select 1 from public.match_squad_mode_v2 where match_id=any(${ids}::uuid[])`;
      if(existing.length) throw new Error('На выбранные матчи уже назначена версия');
      const old=await tx<Legacy[]>`
        select l.id,l.match_id,l.matchday_id,l.season_id,l.profile_id,l.card_instance_id,l.slot,c.role_group
        from public.lineup_slots l join public.card_instances ci on ci.id=l.card_instance_id join public.cards c on c.id=ci.card_id
        where l.match_id=any(${ids}::uuid[]) order by l.match_id,l.profile_id,l.slot for update of l
      `;
      const [legacyUse]=await tx<{found:boolean}[]>`
        select exists(select from public.lineup_card_results where match_id=any(${ids}::uuid[]))
          or exists(select from public.player_performance_evaluations where match_id=any(${ids}::uuid[]))
          or exists(select from public.score_events e where e.ref_table='lineup_slot' and e.ref_id=any(${old.map(row=>row.id)}::uuid[]))
          or exists(select from public.bonus2_checks c where c.slot_id=any(${old.map(row=>row.id)}::uuid[])) as found
      `;
      if(legacyUse?.found) throw new Error('Найдены исторические начисления или проверки');
      const grouped=new Map<string,Legacy[]>();
      for(const row of old){
        const fixture=fixtures.find(m=>m.id===row.match_id);
        if(!fixture || fixture.matchday_id!==row.matchday_id || fixture.season_id!==row.season_id)
          throw new Error('Неоднозначная связь старого состава с игровым днём');
        const key=row.match_id+':'+row.profile_id;
        const group=grouped.get(key)??[];
        group.push(row);
        grouped.set(key,group);
      }

      await tx`insert into public.match_squad_legacy_archive_v2(legacy_id,match_id,original)
        select l.id,l.match_id,to_jsonb(l) from public.lineup_slots l where l.match_id=any(${ids}::uuid[])`;
      await tx`delete from public.lineup_slots where match_id=any(${ids}::uuid[])`;
      for(const m of fixtures)
        await tx`insert into public.match_squad_mode_v2(season_id,match_id,rule_version,mode,deadline_at,matchday_id)
          values(${m.season_id},${m.id},${SQUAD_52_PAID_RULE},'enabled',${m.kickoff_utc},${m.matchday_id})`;
      for(const group of grouped.values()) {
        const first=group[0]!;
        const result=await saveSquad52OnTransaction(tx,{ seasonId:first.season_id,matchId:first.match_id,profileId:first.profile_id },
          {requestId:randomUUID(),expectedRevision:0,draft:convertLegacyLineup(group)});
        if(!result.ok) throw new Error('Хотя бы один состав не удалось перенести без потерь');
      }
      const [proof]=await tx<{archived:number;mismatches:number}[]>`
        select count(*)::int as archived,count(*) filter(where not exists(
          select from public.match_squad_rosters_v2 ro join public.match_squad_entries_v2 e
            on e.roster_id=ro.id and e.revision=ro.revision
          where ro.match_id=a.match_id and ro.profile_id=(a.original->>'profile_id')::uuid
            and ro.season_id=(a.original->>'season_id')::uuid and e.card_instance_id=(a.original->>'card_instance_id')::uuid
        ))::int as mismatches
        from public.match_squad_legacy_archive_v2 a where a.match_id=any(${ids}::uuid[])
      `;
      if(!proof||proof.mismatches||proof.archived!==old.length) throw new Error('Сверка старых составов не прошла');
      verification={matches:fixtures.length,rosters:grouped.size,cards:old.length};
      if(dryRun) throw rollback;
      return verification;
    });
  } catch(error) {
    if(error===rollback && verification)return verification;
    throw error;
  }
}
