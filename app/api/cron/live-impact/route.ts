import { cronAuthorized } from '@/lib/cron/auth';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { canCollectLiveImpact, collectLiveImpact } from '@/lib/bonus2/live-impact';

export const dynamic='force-dynamic';
export const maxDuration=30;

export async function POST(request:Request) {
  if (!cronAuthorized(request)) return new Response(null,{status:401});
  if (!canCollectLiveImpact(serverEnv().databaseUrl??'')) return new Response(null,{status:204});
  try { return Response.json(await collectLiveImpact(db())); }
  catch { return Response.json({status:'unavailable'},{status:503}); }
}
