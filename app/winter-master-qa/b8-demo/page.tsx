import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { B8DemoClient } from './B8DemoClient';

export const dynamic = 'force-dynamic';

export default async function B8DemoPage() {
  // Strict isolated gate: only local loopback stand with explicit QA flag. Never real production.
  if (!winterPresentationEnabled(process.env)) notFound();
  return <B8DemoClient />;
}
