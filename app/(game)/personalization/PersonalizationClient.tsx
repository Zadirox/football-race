'use client';

import { WinterEquipmentCollection } from '@/components/winter-identity/WinterEquipmentCollection';
import type { CollectionItem } from '@/components/winter-identity/owned-collection-view';
import { equipWinterEquipmentAction, getMyWinterEquipmentAction } from '@/lib/actions/winter-cosmetics';
import type { WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';

async function readOwnEquipment() {
  const result = await getMyWinterEquipmentAction();
  return result.ok ? result.snapshot : undefined;
}

export function PersonalizationClient({ snapshot, catalog }: { snapshot: WinterEquipmentSnapshot; catalog: readonly CollectionItem[] }) {
  return <WinterEquipmentCollection snapshot={snapshot} catalog={catalog} source="server" submit={equipWinterEquipmentAction} read={readOwnEquipment} />;
}
