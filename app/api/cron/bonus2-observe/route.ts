import { cronAuthorized } from '@/lib/cron/auth';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { resolveBonus2FeatureFlags } from '@/lib/bonus2/performance/feature_flags';
import { renderRelease } from '@/lib/bonus2/apply/release';
import { runBonusObservationQueue } from '@/lib/bonus2/apply/runner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 150;

// B15: отдельный защищённый контур наблюдения SStats. Только shadow-наблюдение, без начислений.
export async function POST(request: Request) {
  if (new URL(request.url).search || !request.headers.has('authorization') || !cronAuthorized(request))
    return new Response(null, { status: 401 });
  const flags = resolveBonus2FeatureFlags();
  // Наблюдение работает только в shadow: без начислений и без включения полного режима.
  if (flags.mode !== 'shadow' || !flags.allowBackgroundJobs) return new Response(null, { status: 204 });
  try {
    const env = serverEnv();
    if (!renderRelease(env.databaseUrl ?? '') || !flags.allowEngineWrites || !flags.allowApiRequests || !env.sstatsApiKey)
      return new Response(null, { status: 503 });
    const pending = await runBonusObservationQueue(db());
    return Response.json({ pending, observeOnly: true }, { status: pending === null ? 202 : 200, headers: { 'cache-control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
