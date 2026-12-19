import { notFound } from 'next/navigation';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { projectOwnedCollection, projectQaCollection } from '@/components/winter-identity/collection-catalog.server';
import { WINTER_EQUIPMENT_IDS, type WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';
import { WinterEquipmentLab } from './winter-equipment-lab';

export const dynamic = 'force-dynamic';

const fixtures = {
  catalog: { ownedIds: ['token-01','token-02','dice-absolute-zero','dice-magma','trail-02','trail-03','aura-02','aura-03','christmas-thief'],
    active: { token:'token-01',dice:'dice-absolute-zero',trail:'trail-02',aura:'aura-03' } },
  empty: { ownedIds: [], active: {} },
  partial: { ownedIds: ['dice-christmas','trail-02','aura-03'], active: { aura:'aura-03' } },
  full: { ownedIds: WINTER_EQUIPMENT_IDS, active: { token:'token-01',dice:'dice-absolute-zero',trail:'trail-02',aura:'aura-03' } },
} as const satisfies Record<string, Omit<WinterEquipmentSnapshot, 'revision'>>;

export default async function WinterEquipmentQA({searchParams}: {
  searchParams: Promise<{ collection?: string }>;
}) {
  if (!winterPresentationEnabled(process.env)) notFound();
  const {collection} = await searchParams;
  const mode = collection === 'empty' || collection === 'partial' || collection === 'full' ? collection : 'catalog';
  const fixture = { revision: 'local-example-0', ...fixtures[mode] };
  return <WinterEquipmentLab key={mode} fixture={fixture} showQaCatalog={mode === 'catalog'}
    catalog={mode === 'catalog' ? projectQaCollection() : projectOwnedCollection(fixture)} />;
}
