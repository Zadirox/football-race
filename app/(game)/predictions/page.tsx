import { PredictionsClient } from './PredictionsClient';
import { loadCurrentPredictionSnapshot } from '@/lib/repo/season';

export default async function PredictionsPage() {
  const snapshot = await loadCurrentPredictionSnapshot();
  return <PredictionsClient snapshot={snapshot} />;
}
