import 'server-only';

import { LOCKER_ITEMS } from './catalog';
import { lockerPoster } from './posters';
import { ownedCollectionItems, type CollectionItem } from './owned-collection-view';
import { readWinterEquipment, type WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';

function descriptor(item: typeof LOCKER_ITEMS[number]): CollectionItem {
  const common = { id:item.id, label:item.label, ink:item.ink, poster:lockerPoster(item.id) };
  return item.kind === 'model'
    ? { ...common, family:item.family, kind:'model', url:item.url, dice:item.dice }
    : { ...common, family:item.family, kind:'effect', effect:item.effect };
}

export function projectOwnedCollection(snapshot: WinterEquipmentSnapshot): CollectionItem[] {
  return ownedCollectionItems(LOCKER_ITEMS, readWinterEquipment(snapshot)).map(descriptor);
}

/** Invoked only by the separately guarded visual QA route. */
export function projectQaCollection(): CollectionItem[] {
  return LOCKER_ITEMS.map(descriptor);
}
