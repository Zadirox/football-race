import { NextResponse } from 'next/server';
import { loadSeasonSnapshot } from '@/lib/repo/season';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get('k') !== 'dbg1') {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const snap = await loadSeasonSnapshot();
    return NextResponse.json({ ok: true, season: snap.season?.title, players: snap.players?.length, demo: snap.demo });
  } catch (e) {
    const err = e as any;
    return NextResponse.json({ ok: false, message: err?.message, code: err?.code, stack: String(err?.stack || '').slice(0, 800) });
  }
}
