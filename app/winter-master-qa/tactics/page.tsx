import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { TacticalPreviewLab } from './tactical-lab';

export const dynamic = 'force-dynamic';

export default function TacticalQA() {
  if (!winterPresentationEnabled(process.env)) notFound();
  return <TacticalPreviewLab />;
}
