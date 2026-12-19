import { notFound } from 'next/navigation';
import { UpdateCenter } from '../../../components/game-updates/UpdateCenter';
import { winterCapitalUpdate } from '../../../lib/game/update-releases';
import { winterPresentationEnabled } from '../../../lib/game/winter-presentation-qa';

export const dynamic = 'force-dynamic';

/** Isolated preview never changes the publication state of the release. */
export default async function GameUpdateQA({ searchParams }: {
  searchParams: Promise<{ firstVisit?: string; viewer?: string }>;
}) {
  if (process.env.NODE_ENV === 'production' || !winterPresentationEnabled(process.env)) notFound();
  const { firstVisit, viewer } = await searchParams;
  const profileId = viewer === 'b' ? 'viewer-b' : 'viewer-a';
  return <main style={{ padding: 24 }}>
    <UpdateCenter profileId={profileId} releases={[winterCapitalUpdate]} automatic={firstVisit === '1'} qa />
    <h1>Проверка презентации обновления</h1>
    <p><a href="/winter-master-qa">К стенду Master</a></p>
    <p>Открой «Обновления» вручную. Для проверки первого входа используй ?firstVisit=1.</p>
  </main>;
}
