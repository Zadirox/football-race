import { cronAuthorized } from '@/lib/cron/auth';
import { liveImpactEnabled } from '@/lib/bonus2/live-flags';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { canCollectLiveImpact, collectLiveImpact } from '@/lib/bonus2/live-impact';

export const dynamic='force-dynamic';
export const maxDuration=30;

export async function POST(request:Request) {
  if (!cronAuthorized(request)) return new Response(null,{status:401});
  if (!canCollectLiveImpact(serverEnv().databaseUrl??'')) return new Response(null,{status:204});
  try {
    const sql=db();
    if (!await liveImpactEnabled(sql)) return new Response(null,{status:204});
    const result=await collectLiveImpact(sql);
    const sha=process.env.RENDER_GIT_COMMIT;
    return Response.json({...result,revision:sha&&/^[a-f0-9]{40}$/.test(sha)?sha:null});
  }
  catch { return Response.json({status:'unavailable'},{status:503}); }
}
