import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { WinterMechanicLab } from './winter-mechanic-lab';

export const dynamic = 'force-dynamic';

export default function WinterMechanicQA() {
  if (process.env.NODE_ENV === 'production' || !winterPresentationEnabled(process.env)) notFound();
  return <WinterMechanicLab />;
}
