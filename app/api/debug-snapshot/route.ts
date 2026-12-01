import { NextResponse } from 'next/server';
import { loadSeasonSnapshot } from '@/lib/repo/season';
import { loadClosedMatchdays, loadMatchdayResults } from '@/lib/repo/matchday-results';
import { buildRatings } from '@/lib/game/scoring';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get('k') !== 'dbg1') {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const snap = await loadSeasonSnapshot();
    const rows = buildRatings(snap.ratingsSeed);
    const closedDays = await loadClosedMatchdays(snap.season.id);
    const selectedDayId = closedDays[0]?.id ?? null;
    const dayResults = selectedDayId ? await loadMatchdayResults(snap.season.id, selectedDayId) : [];
    return NextResponse.json({ ok: true, season: snap.season?.title, players: snap.players?.length, rows: rows.length, closedDays: closedDays.length, dayResults: dayResults.length });
  } catch (e) {
    const err = e as any;
    return NextResponse.json({ ok: false, message: err?.message, code: err?.code, stack: String(err?.stack || '').slice(0, 1200) });
  }
}
