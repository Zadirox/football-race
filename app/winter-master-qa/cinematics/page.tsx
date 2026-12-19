import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { CinematicLab, type LabScene } from './cinematic-lab';

export const dynamic = 'force-dynamic';

export default async function CinematicQA({ searchParams }: { searchParams: Promise<{ scene?: string | string[] }> }) {
  if (process.env.NODE_ENV === 'production' || !winterPresentationEnabled(process.env)) notFound();
  const { scene } = await searchParams;
  const initial: LabScene = scene === 'tactical' || scene === 'draft' || scene === 'identity' || scene === 'racer' || scene === 'art' ? scene : 'menu';
  return <CinematicLab initial={initial} />;
}
