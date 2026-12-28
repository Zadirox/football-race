'use server';
import { getViewer } from '@/lib/auth/session';
import { hasDatabase } from '@/lib/env';
import { db } from '@/lib/db';
import { WISH_EVENT_ID,WISH_MIDNIGHT_AT } from '@/lib/secret-wish/model';

/** Read-only seasonal presentation status, independent of the secret-letter roster.
 * The server clock is authoritative; never grants anything and never changes flags. */
export async function getMyNewYearShowStatusAction():Promise<{ok:true;profileId:string;serverNow:number;nextCheckMs:number}|{ok:false}>{
 if(process.env.ART12_SECRET_WISH_ENABLED!=='true'||!hasDatabase())return {ok:false};
 try{
  const viewer=await getViewer();if(!viewer?.profileId||viewer.role==='spectator')return {ok:false};
  const [row]=await db()<{now:Date;enabled:boolean}[]>`select clock_timestamp() as now,
    exists(select 1 from public.secret_wish_campaigns c where c.campaign_id=${WISH_EVENT_ID} and c.enabled) as enabled`;
  if(!row?.enabled)return {ok:false};const serverNow=row.now.getTime();
  return {ok:true,profileId:viewer.profileId,serverNow,nextCheckMs:serverNow<WISH_MIDNIGHT_AT?Math.max(500,Math.min(WISH_MIDNIGHT_AT-serverNow+100,30*60_000)):30*60_000};
 }catch{return {ok:false};}
}
