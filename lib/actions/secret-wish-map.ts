'use server';
import { getViewer } from '@/lib/auth/session';
import { hasDatabase } from '@/lib/env';
import { db } from '@/lib/db';
import { WISH_EVENT_ID,WISH_OPEN_AT,WISH_CLOSE_AT,WISH_MIDNIGHT_AT } from '@/lib/secret-wish/model';
import { wishMapStage,type WishMapStage } from '@/lib/secret-wish/map-state';
export async function getMySecretWishMapStatusAction():Promise<{ok:true;stage:WishMapStage;nextCheckMs:number}|{ok:false}>{
 if(process.env.ART12_SECRET_WISH_ENABLED!=='true'||!hasDatabase())return {ok:false};
 try{
  const viewer=await getViewer();if(!viewer||viewer.role==='spectator')return {ok:false};
  const [row]=await db()<{now:Date;sent:number;own:boolean;opened:number}[]>`select clock_timestamp() as now,
   (select count(*)::int from public.secret_wish_letters l where l.campaign_id=p.campaign_id and l.profile_id=p.profile_id and l.submitted) as sent,
   exists(select 1 from public.secret_wish_letters l where l.campaign_id=p.campaign_id and l.profile_id=p.profile_id and l.kind='own' and l.submitted) as own,
   (select count(*)::int from public.secret_wish_gifts g where g.campaign_id=p.campaign_id and g.profile_id=p.profile_id and g.delivered_at is not null) as opened
   from public.secret_wish_participants p join public.secret_wish_campaigns c using(campaign_id)
   where p.campaign_id=${WISH_EVENT_ID} and p.profile_id=${viewer.profileId}::uuid and c.enabled and c.roster_locked_at is not null`;
  if(!row)return {ok:false};const now=row.now.getTime();const next=[WISH_OPEN_AT,WISH_CLOSE_AT,WISH_MIDNIGHT_AT].find(at=>at>now);
  return {ok:true,stage:wishMapStage(now,row.sent,row.own,row.opened),nextCheckMs:next?Math.max(500,Math.min(next-now+100,30*60_000)):30*60_000};
 }catch{return {ok:false};}
}
