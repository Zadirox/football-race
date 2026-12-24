import { cronAuthorized } from '@/lib/cron/auth';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { resolveBonus2FeatureFlags } from '@/lib/bonus2/performance/feature_flags';
import { renderRelease } from '@/lib/bonus2/apply/release';
import { runBonusObservationQueue } from '@/lib/bonus2/apply/runner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 150;

function safeDiag() {
  const env = serverEnv();
  const dbUrl = env.databaseUrl ?? '';
  let dbHost = '';
  try { dbHost = dbUrl ? new URL(dbUrl).hostname : ''; } catch { dbHost = 'invalid'; }
  const hostOk = dbHost.endsWith('.supabase.co') || dbHost.endsWith('.pooler.supabase.com');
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
  };
}

// B15: separate shadow observation contour. No accruals, no engine writes outside shadow observation path.
export async function POST(request: Request) {
  if (new URL(request.url).search || !request.headers.has('authorization') || !cronAuthorized(request))
    return new Response(null, { status: 401 });
  const flags = resolveBonus2FeatureFlags();
  // Observation runs only in shadow mode; no accruals.
  if (flags.mode !== 'shadow' || !flags.allowBackgroundJobs) {
    return Response.json({ ok: false, reason: 'mode_or_background_disabled', mode: flags.mode, allowBackgroundJobs: flags.allowBackgroundJobs }, { status: 409, headers: { 'cache-control': 'no-store' } });
  }
  try {
    const env = serverEnv();
    const releaseOk = renderRelease(env.databaseUrl ?? '');
    const guards = {
      releaseOk,
      allowEngineWrites: flags.allowEngineWrites,
      allowApiRequests: flags.allowApiRequests,
      hasSstatsApiKey: !!env.sstatsApiKey,
    };
    if (process.env.SSTATS_ENABLED!=='true' || !releaseOk || !flags.allowEngineWrites || !flags.allowApiRequests || !env.sstatsApiKey) {
      return Response.json({ ok: false, reason: 'guard_blocked', guards, diag: safeDiag() }, { status: 503, headers: { 'cache-control': 'no-store' } });
    }
    const maxMatches = process.env.BONUS2_OBSERVE_MAX_MATCHES ? Number(process.env.BONUS2_OBSERVE_MAX_MATCHES) : undefined;
    const maxExternalRequests = process.env.BONUS2_OBSERVE_MAX_EXTERNAL_REQUESTS ? Number(process.env.BONUS2_OBSERVE_MAX_EXTERNAL_REQUESTS) : undefined;
    const maxRetries = process.env.BONUS2_OBSERVE_MAX_RETRIES ? Number(process.env.BONUS2_OBSERVE_MAX_RETRIES) : 1;
    const result = await runBonusObservationQueue(db(), {
      maxMatches: Number.isFinite(maxMatches as number) ? (maxMatches as number) : undefined,
      maxExternalRequests: Number.isFinite(maxExternalRequests as number) ? (maxExternalRequests as number) : undefined,
      maxRetries: Number.isFinite(maxRetries) ? maxRetries : 1,
    });
    if (result === null) {
      return Response.json({ ok: true, status: 'locked', pending: null, observeOnly: true }, { status: 202, headers: { 'cache-control': 'no-store' } });
    }
    const r: any = result;
    const hasErrors = Array.isArray(r.errors) && r.errors.length > 0;
    const status = r.budgetExhausted ? 'budget_exhausted'
      : (r.budgetStopped && hasErrors) ? 'budget_stopped_with_errors'
      : r.budgetStopped ? 'partial_batch_limit'
      : hasErrors ? 'failed'
      : (r.processedMatches === 0 && r.evaluationsStored === 0 && r.skipped === 0 ? 'skipped' : 'success');
    const ok = !hasErrors && !r.budgetExhausted && (status !== 'skipped' || r.eligibleSlots===0);
    const httpStatus = ok ? 200 : (status === 'budget_exhausted' || status === 'budget_stopped_with_errors' ? 409 : 500);
    const sha=process.env.RENDER_GIT_COMMIT;
    const revision=sha && /^[a-f0-9]{40}$/.test(sha)?sha:null;
    return Response.json({ ok, status, revision, pending: r.progress?.pending ?? null, observeOnly: true, result }, { status: httpStatus, headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    const msg = 'Ошибка серверной обработки';
    return Response.json({ ok: false, reason: 'exception', error: msg.slice(0, 200) }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
