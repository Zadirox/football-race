import { seasonMatchArchive } from '@/lib/repo/match-archive';
import { MatchesClient } from './MatchesClient';
import { loadCurrentPredictionSnapshot } from '@/lib/repo/season';
import { getViewer } from '@/lib/auth/session';
import { getMyLineup } from '@/lib/repo/lineups';
import { listPaidSquadAwardEvents, listSquad52Modes } from '@/lib/repo/squad-expansion';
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

export default async function MatchesPage({searchParams}:{searchParams:Promise<{tab?:string;match?:string}>}) {
  const snapshot = await loadCurrentPredictionSnapshot();
  if (process.env.NODE_ENV === 'production' && (snapshot.demo || snapshot.degraded || !hasDatabase())) {
    return <p>Данные сезона временно недоступны.</p>;
  }
  const viewer = await getViewer().catch(() => null);
  const seasonId = snapshot.season?.id ?? await getActiveSeasonId();

  const params=await searchParams;
  const archive=params.tab==='archive';
  const requested=typeof params.match==='string'?params.match:'';
  let matches=snapshot.matches;
  if(seasonId && !snapshot.demo && hasDatabase() && (archive || (requested && !matches.some(m=>m.id===requested)))){
    const extra=await seasonMatchArchive(seasonId,viewer?.profileId??null,archive?undefined:requested);
    matches=archive?extra:[...extra,...matches];
  }
  let lineupsByMatch: Record<string, LineupSlotView[]> = {};
  let squadMatches = new Map<string, 'shadow' | 'enabled'>();
  if (viewer?.profileId && seasonId && hasDatabase() && !archive && matches.length > 0) {
    squadMatches = await listSquad52Modes(seasonId,matches.map(match => match.id));
    const entries = await Promise.all(
      matches.filter(match => !squadMatches.has(match.id)).map(async (m) => {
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

  const paidMatches=[...squadMatches].filter(([,mode])=>mode==='enabled').map(([id])=>id);
  const paidAwards=viewer?.profileId && seasonId ? await listPaidSquadAwardEvents(viewer.profileId,seasonId,paidMatches) : [];
  return (
    <MatchesClient
        matches={matches}
        gameDate={snapshot.matchday?.gameDate}
        lineupsByMatch={lineupsByMatch}
        squadMatchIds={[...squadMatches.keys()]}
        paidSquadMatchIds={paidMatches}
        paidSquadAwards={paidAwards}
        isAuthenticated={Boolean(viewer?.profileId)}
        demo={snapshot.demo && !hasDatabase()}
    />
  );
}
