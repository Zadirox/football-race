import { MatchesClient } from './MatchesClient';
import { loadCurrentPredictionSnapshot } from '@/lib/repo/season';

export default async function MatchesPage() {
  const snapshot = await loadCurrentPredictionSnapshot();
  return <MatchesClient matches={snapshot.matches} gameDate={snapshot.matchday?.gameDate} />;
}
