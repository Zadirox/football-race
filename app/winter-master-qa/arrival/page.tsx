import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { winterBoardCellsForDisplay } from '@/lib/repo/winter-board';
import { ArrivalLab } from './ArrivalLab';

export const dynamic = 'force-dynamic';

export default function WinterArrivalQaPage() {
  if (process.env.NODE_ENV === 'production' || !winterPresentationEnabled(process.env)) notFound();

  // The actual board geometry, but no secret names, no persistent presence, no game action.
  const cells = winterBoardCellsForDisplay(new Set()).map((cell) => cell.mechanicCode === 'secret'
    ? { ...cell, kind: 'plain' as const, mechanicCode: null }
    : cell);

  return <ArrivalLab cells={cells} />;
}
