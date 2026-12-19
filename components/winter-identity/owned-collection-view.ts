import type { LockerItem } from './catalog';
import { isWinterEquipmentId, type WinterEquipmentId, type WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';

export type CollectionItem = LockerItem & { poster?: string };
export const COLLECTION_TOTAL = 25;

/** Used both before serialization and at the UI boundary. Catalog data is not proof of ownership. */
export function ownedCollectionItems<T extends { id: string }>(
  items: readonly T[], snapshot: Pick<WinterEquipmentSnapshot, 'ownedIds'> | undefined,
): T[] {
  const owned = new Set(snapshot?.ownedIds);
  return items.filter(({ id }) => isWinterEquipmentId(id) && owned.has(id));
}

/** Explicit choice, cleared choice, and as-yet unset choice have different meanings. */
export function fittingChoice(
  candidates: readonly { id: string }[], chosen: string | undefined, equipped?: string | null, chooseFirst = false,
): string {
  const allowed = (id: string | null | undefined) => Boolean(id && candidates.some(row => row.id === id));
  if (chosen === '') return '';
  if (chosen && allowed(chosen)) return chosen;
  if (equipped && allowed(equipped)) return equipped;
  return chooseFirst ? candidates[0]?.id ?? '' : '';
}

export function asOwnedEquipmentId(
  input: string | null | undefined, items: readonly { id: string }[],
): WinterEquipmentId | undefined {
  return isWinterEquipmentId(input) && items.some(({id}) => id === input) ? input : undefined;
}
