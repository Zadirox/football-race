import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { TacticalInventoryLab } from '../tactical-lab';

export const dynamic = 'force-dynamic';

export default function TacticalInventoryQA() {
  if (!winterPresentationEnabled(process.env)) notFound();
  return <TacticalInventoryLab />;
}
