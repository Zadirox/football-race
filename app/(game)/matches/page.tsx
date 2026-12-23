import { MatchesClient } from './MatchesClient';
import { loadCurrentPredictionSnapshot } from '@/lib/repo/season';
import { getViewer } from '@/lib/auth/session';
import { getMyLineup } from '@/lib/repo/lineups';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import type { LineupSlotView } from '@/lib/types';

async function getActiveSeasonId(): Promise<string | null> {
  if (!hasDatabase()) return null;
  try {
    const rows = await db()<{ id: string }[]>`select id from seasons where status='active' order by starts_on desc limit 1`;
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

export default async function MatchesPage() {
  const snapshot = await loadCurrentPredictionSnapshot();
  if (process.env.NODE_ENV === 'production' && (snapshot.demo || snapshot.degraded || !hasDatabase())) {
    return <p>Данные сезона временно недоступны.</p>;
  }
  const viewer = await getViewer().catch(() => null);
  const seasonId = snapshot.season?.id ?? await getActiveSeasonId();

  let lineupsByMatch: Record<string, LineupSlotView[]> = {};
  if (viewer?.profileId && seasonId && hasDatabase() && snapshot.matches.length > 0) {
    const entries = await Promise.all(
      snapshot.matches.map(async (m) => {
        try {
          const slots = await getMyLineup(m.id, viewer.profileId!, seasonId);
          return [m.id, slots] as const;
        } catch {
          return [m.id, [] as LineupSlotView[]] as const;
        }
      }),
    );
    lineupsByMatch = Object.fromEntries(entries);
  }

  return (
    <MatchesClient
        matches={snapshot.matches}
        gameDate={snapshot.matchday?.gameDate}
        lineupsByMatch={lineupsByMatch}
        isAuthenticated={Boolean(viewer?.profileId)}
        demo={snapshot.demo && !hasDatabase()}
    />
  );
}
