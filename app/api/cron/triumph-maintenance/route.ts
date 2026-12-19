import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron/auth';
import { closeDb, db } from '@/lib/db';
import { advanceDueTriumphChestQueues } from '@/lib/repo/triumph-chests';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Stage 04.3.2: explicit repeatable maintenance command for Triumph chests.
 * - finalizes matured day-award candidates for past game dates (no player action / no F5 / no snapshot)
 * - advances already-earned queue rights (F, 7/30/38 UTC)
 * Safe to retry; idempotent by DB constraints/status checks.
 *
 * Automatic schedule is NOT configured here. This route is also invoked best-effort from
 * /api/cron/expire-pending (existing periodic cron). External scheduler may call this route too.
 */
async function run(request: Request): Promise<Response> {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const result = await advanceDueTriumphChestQueues(db());
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[triumph-maintenance] failed', message);
    return NextResponse.json({ ok: false, reason: 'ERROR', error: message }, { status: 500 });
  } finally {
    await closeDb().catch(() => {});
  }
}

export async function GET(request: Request): Promise<Response> {
  return run(request);
}

export async function POST(request: Request): Promise<Response> {
  return run(request);
}
