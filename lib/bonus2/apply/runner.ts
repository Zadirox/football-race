import { liveImpactEnabled } from '../live-flags';
import { randomUUID } from 'node:crypto';
import type { Db } from '../../db';
import { runDailyBonus } from './daily';
import { runFinishedCardBonuses } from './automation';
import { runnerContext,timeLeft } from './release';
import { refreshAllTeamOfWeekPublications } from '../team-of-week/publish';
import { collectMissingTeamOfWeekSnapshots } from '../team-of-week/collect';

// One runner = one DB lease. No HTTP work is held under the lease.
export async function withRunner<T>(sql:Db, task:()=>Promise<T>): Promise<T | null> {
  const owner=randomUUID();
  const [lease]=await sql`update public.bonus2_runner set owner=${owner},
    expires_at=clock_timestamp()+interval '4 minutes',last_status='running'
    where singleton and expires_at<=clock_timestamp() returning singleton`;
  if (!lease) return null;
  let status='failed';
  try {
    const result=await runnerContext.run({owner,deadline:Date.now()+65000},task);
    const hasPending = typeof result === 'number' ? result > 0 : !!(result as any)?.errors?.length || !!(result as any)?.budgetStopped;
    status=hasPending?'pending':'ok';
    return result;
  } finally {
    await sql`update public.bonus2_runner set owner=null,expires_at='-infinity',
      last_status=${status},last_finished=now() where singleton and owner=${owner}`;
  }
}

export function runBonusQueue(sql:Db) {
  return withRunner(sql,async()=>{
    await runDailyBonus('open');
    await runDailyBonus('settle');
    const errors: string[] = [];
    // B22.1: load stats for already-linked matches FIRST (priority over new-link recovery).
    const liveEnabled=await liveImpactEnabled(sql);
    let totwCollect: unknown = null;
    try {
      if(!liveEnabled)totwCollect = await collectMissingTeamOfWeekSnapshots();
    } catch (e: any) {
      errors.push(`totw_collect:${String(e?.message || e)}`);
    }
    const result=await runFinishedCardBonuses();
    const applyErrors = (result as any).errors ?? [];
    errors.push(...applyErrors);
    if (applyErrors.some((e:string)=>e.startsWith('apply:'))) throw new Error('Bonus 2.0 apply failed for a slot');
    if(liveEnabled && timeLeft()){
      try{totwCollect=await collectMissingTeamOfWeekSnapshots();}
      catch{errors.push('totw_collect:unavailable');}
    }
    let totw: unknown = null;
    try {
      totw = await refreshAllTeamOfWeekPublications();
    } catch (e: any) {
      errors.push(`totw:${String(e?.message || e)}`);
    }
    return { pending: errors.length, errors: errors.slice(0, 10), stopReason: (result as any).stopReason, eligibleSlots: (result as any).eligibleSlots, processedMatches: (result as any).processedMatches, httpRequests: (result as any).httpRequests, skipped: (result as any).skipped, evaluationsStored: (result as any).evaluationsStored, totwCollect, totw, sstatsDiag: (result as any).sstatsDiag ?? null };
  });
}

// B15: separate shadow observation contour (no accruals).
export async function runBonusObservationQueue(sql:Db, opts?: { maxMatches?: number; maxExternalRequests?: number; maxRetries?: number }) {
  return withRunner(sql,async()=>{
    return runFinishedCardBonuses({observeOnly:true, ...opts});
  });
}
