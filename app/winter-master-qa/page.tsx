import { notFound } from 'next/navigation';
import { isDeferredWinterTrial } from '@/lib/game/winter-presentation-scope';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { WinterVisualQA } from './visual-qa';

export const dynamic = 'force-dynamic';

export default async function LocalWinterVisualQA({ searchParams }: {
  searchParams: Promise<{ trial?: string | string[] }>;
}) {
  if (!winterPresentationEnabled(process.env)) notFound();
  const { trial } = await searchParams;
  return <WinterVisualQA rewardsEnabled={process.env.NODE_ENV !== 'production'} initialTrial={isDeferredWinterTrial(trial) ? trial : undefined} />;
}
