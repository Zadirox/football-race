import { cronAuthorized } from '@/lib/cron/auth';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { resolveBonus2FeatureFlags } from '@/lib/bonus2/performance/feature_flags';
import { renderRelease } from '@/lib/bonus2/apply/release';
import { runBonusQueue } from '@/lib/bonus2/apply/runner';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=150;

function safeDiag() {
  const env = serverEnv();
  const dbUrl = env.databaseUrl ?? '';
  let dbHost = '';
  try { dbHost = dbUrl ? new URL(dbUrl).hostname : ''; } catch { dbHost = 'invalid'; }
  const hostOk = dbHost.endsWith('.supabase.co') || dbHost.endsWith('.pooler.supabase.com');
  const activationAt = process.env.BONUS2_ACTIVATION_AT ?? '';
  return {
    render: process.env.RENDER === 'true',
    nodeProd: process.env.NODE_ENV === 'production',
    hasRenderServiceId: !!process.env.RENDER_SERVICE_ID,
    hasBonus2RenderService: !!process.env.BONUS2_RENDER_SERVICE,
    renderServiceMatch: !!process.env.RENDER_SERVICE_ID && process.env.BONUS2_RENDER_SERVICE === process.env.RENDER_SERVICE_ID,
    hasBonus2DbHost: !!process.env.BONUS2_DB_HOST,
    dbHostMatch: !!process.env.BONUS2_DB_HOST && dbHost === process.env.BONUS2_DB_HOST,
    dbHostAllowed: hostOk,
    hasSstatsApiKey: !!env.sstatsApiKey,
    hasDatabaseUrl: !!dbUrl,
    hasActivationAt: !!activationAt,
    activationAtIsoValid: Number.isFinite(Date.parse(activationAt)),
    bonus2CronEnabled: process.env.BONUS2_CRON_ENABLED === 'true',
  };
}

function safeErrorReason(e: unknown) {
  const msg = e instanceof Error ? e.message : '';
  if (/Нет допуска|release gate/i.test(msg)) return 'release_gate_denied';
  if (/границ|activation boundary/i.test(msg)) return 'missing_or_invalid_activation_boundary';
  if (/Выборка Bonus 2\.0 выключена|disabled/i.test(msg)) return 'bonus2_selection_disabled';
  if (/apply failed/i.test(msg)) return 'apply_failed';
  if (/lock|runner/i.test(msg)) return 'runner_lock';
  return 'internal_error';
}

export async function POST(request:Request) {
  if (new URL(request.url).search || !request.headers.has('authorization') || !cronAuthorized(request))
    return new Response(null,{status:401});
  const flags=resolveBonus2FeatureFlags();
  if (flags.mode==='disabled'||!flags.allowBackgroundJobs) {
    return Response.json({ ok: false, reason: 'mode_or_background_disabled', mode: flags.mode, allowBackgroundJobs: flags.allowBackgroundJobs }, { status: 204, headers: { 'cache-control': 'no-store' } });
  }
  try {
    const env=serverEnv();
    const releaseOk = renderRelease(env.databaseUrl ?? '');
    const guards = {
      releaseOk,
      allowEngineWrites: flags.allowEngineWrites,
      allowApiRequests: flags.allowApiRequests,
      allowAccrualIntegration: flags.allowAccrualIntegration,
      hasSstatsApiKey: !!env.sstatsApiKey,
      mode: flags.mode,
    };
    if (!releaseOk || !flags.allowEngineWrites || (flags.allowApiRequests && !env.sstatsApiKey)) {
      return Response.json({ ok: false, reason: 'guard_blocked', guards, diag: safeDiag() }, { status: 503, headers: { 'cache-control': 'no-store' } });
    }
    const result=await runBonusQueue(db());
    const pending = typeof result === 'number' ? result : (result as any)?.pending ?? 0;
    const body = typeof result === 'object' && result !== null ? { ok:true, ...result } : { ok:true, pending };
    return Response.json(body,{status:pending===null?202:200,headers:{'cache-control':'no-store'}});
  } catch (e) {
    return Response.json({ ok: false, reason: 'exception', error: safeErrorReason(e), diag: safeDiag() }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
