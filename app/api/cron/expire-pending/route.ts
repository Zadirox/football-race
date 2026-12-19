/**
 * `GET /api/cron/expire-pending` — авто-закрытие брошенных ожиданий
 * (DECISIONS D7). Vercel Cron раз в 15 минут, pg_cron или руками с секретом.
 *
 * Игрок, закрывший вкладку на VAR, тактике, раздевалке или передаче,
 * не блокирует себе броски навсегда: судья решает за него.
 */

import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron/auth';
import { closeDb, db } from '@/lib/db';
import { expirePending } from '@/lib/repo/pending';
import { advanceDueTriumphChestQueues } from '@/lib/repo/triumph-chests';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function run(request: Request): Promise<Response> {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const report = await expirePending();

    // Stage 04.3.2: periodic maintenance for Triumph (finalize matured day awards + advance due queue F).
    // Best-effort: must not break pending expiry; safe to retry on next cron run.
    let triumphMaintenance: Record<string, unknown> | null = null;
    try {
      triumphMaintenance = await advanceDueTriumphChestQueues(db()) as unknown as Record<string, unknown>;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      triumphMaintenance = { ok: false, error: msg };
      console.warn('[expire-pending] triumph maintenance failed (best-effort):', msg);
    }

    const payload = { ...report, triumphMaintenance };

    if (report.errors.includes('CONFIG_MISSING')) {
      return NextResponse.json(payload, { status: 503 });
    }
    if (!report.ok) {
      return NextResponse.json(payload, { status: 500 });
    }

    return NextResponse.json(payload);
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
