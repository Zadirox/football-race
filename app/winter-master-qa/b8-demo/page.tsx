import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { B8DemoClient } from './B8DemoClient';

export const dynamic = 'force-dynamic';

export default async function B8DemoPage() {
  if (process.env.NODE_ENV === 'production' || !winterPresentationEnabled(process.env)) notFound();
  return <B8DemoClient />;
}
