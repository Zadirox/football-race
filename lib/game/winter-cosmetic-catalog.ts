import type { WinterEquipmentId } from './winter-equipment-contract';
import { WINTER_EQUIPMENT_IDS, winterEquipmentSlot } from './winter-equipment-contract';

export const WINTER_COSMETIC_CATALOG_VERSION = 'winter-cosmetics-v1' as const;

export type WinterCosmeticRarity = 'rare' | 'epic' | 'legendary' | 'mythic';
export type WinterOrdinaryCosmeticSlot = 'token' | 'dice' | 'trail' | 'aura';

export type WinterOrdinaryCosmeticEntry = Readonly<{
  id: WinterEquipmentId;
  slot: WinterOrdinaryCosmeticSlot;
  rarity: WinterCosmeticRarity;
  nameRu: string;
}>;

/**
 * Owner-approved ordinary cosmetic catalog (Stage 04.2.3).
 * Single versioned source for server selection and display metadata.
 * No weights/RNG/internal config here.
 */
export const WINTER_ORDINARY_COSMETIC_CATALOG = [
  { id: 'token-01', slot: 'token', rarity: 'epic', nameRu: 'Ледяной чемпион' },
  { id: 'token-02', slot: 'token', rarity: 'epic', nameRu: 'Золотой бутс' },
  { id: 'token-03', slot: 'token', rarity: 'rare', nameRu: 'Снежный ультрас' },
  { id: 'token-04', slot: 'token', rarity: 'legendary', nameRu: 'Обсидиановый форвард' },
  { id: 'token-05', slot: 'token', rarity: 'rare', nameRu: 'Киберфутболист' },
  { id: 'token-06', slot: 'token', rarity: 'mythic', nameRu: 'Король футбола' },
  { id: 'dice-absolute-zero', slot: 'dice', rarity: 'epic', nameRu: 'Абсолютный ноль' },
  { id: 'dice-magma', slot: 'dice', rarity: 'epic', nameRu: 'Магма' },
  { id: 'dice-emperor', slot: 'dice', rarity: 'legendary', nameRu: 'Император' },
  { id: 'dice-matrix', slot: 'dice', rarity: 'rare', nameRu: 'Матрица' },
  { id: 'dice-christmas', slot: 'dice', rarity: 'rare', nameRu: 'Рождественский' },
  { id: 'dice-singularity', slot: 'dice', rarity: 'mythic', nameRu: 'Сингулярность' },
  { id: 'trail-01', slot: 'trail', rarity: 'rare', nameRu: 'Метель' },
  { id: 'trail-02', slot: 'trail', rarity: 'rare', nameRu: 'Огненный рывок' },
  { id: 'trail-03', slot: 'trail', rarity: 'epic', nameRu: 'Неоновая трасса' },
  { id: 'trail-04', slot: 'trail', rarity: 'legendary', nameRu: 'Золотая лихорадка' },
  { id: 'trail-05', slot: 'trail', rarity: 'epic', nameRu: 'Призрачный шаг' },
  { id: 'trail-06', slot: 'trail', rarity: 'mythic', nameRu: 'Разлом пространства' },
  { id: 'aura-01', slot: 'aura', rarity: 'rare', nameRu: 'Полярное сияние' },
  { id: 'aura-02', slot: 'aura', rarity: 'rare', nameRu: 'Снежный барьер' },
  { id: 'aura-03', slot: 'aura', rarity: 'epic', nameRu: 'Аура чемпиона' },
  { id: 'aura-04', slot: 'aura', rarity: 'epic', nameRu: 'Грозовой фронт' },
  { id: 'aura-05', slot: 'aura', rarity: 'legendary', nameRu: 'Тёмная материя' },
  { id: 'aura-06', slot: 'aura', rarity: 'mythic', nameRu: 'Божественное превосходство' },
] as const satisfies readonly WinterOrdinaryCosmeticEntry[];

const ORDINARY_IDS = new Set<string>(WINTER_ORDINARY_COSMETIC_CATALOG.map((e) => e.id));

export function isOrdinaryWinterCosmeticId(id: string): id is WinterOrdinaryCosmeticEntry['id'] {
  return ORDINARY_IDS.has(id);
}

export function getWinterOrdinaryCosmeticEntry(id: string): WinterOrdinaryCosmeticEntry | undefined {
  return WINTER_ORDINARY_COSMETIC_CATALOG.find((e) => e.id === id);
}

export function validateWinterOrdinaryCosmeticCatalog(catalog: readonly WinterOrdinaryCosmeticEntry[] = WINTER_ORDINARY_COSMETIC_CATALOG): { ok: true } | { ok: false; error: string } {
  const ids = new Set<string>();
  const perSlot: Record<WinterOrdinaryCosmeticSlot, WinterCosmeticRarity[]> = { token: [], dice: [], trail: [], aura: [] };
  for (const item of catalog) {
    if (ids.has(item.id)) return { ok: false, error: `duplicate cosmetic id ${item.id}` };
    ids.add(item.id);
    if (!WINTER_EQUIPMENT_IDS.includes(item.id as WinterEquipmentId)) return { ok: false, error: `unknown cosmetic id ${item.id}` };
    if (item.id === 'christmas-thief') return { ok: false, error: 'exclusive aura must not be in ordinary catalog' };
    if (winterEquipmentSlot(item.id as WinterEquipmentId) !== item.slot) return { ok: false, error: `slot mismatch for ${item.id}` };
    if (!['rare', 'epic', 'legendary', 'mythic'].includes(item.rarity)) return { ok: false, error: `bad rarity for ${item.id}` };
    if (typeof item.nameRu !== 'string' || !item.nameRu.trim()) return { ok: false, error: `missing nameRu for ${item.id}` };
    perSlot[item.slot].push(item.rarity);
  }
  if (ids.size !== 24) return { ok: false, error: `ordinary cosmetic catalog must have 24 items, got ${ids.size}` };
  const expected = ['epic', 'epic', 'legendary', 'mythic', 'rare', 'rare'].sort().join(',');
  for (const slot of ['token', 'dice', 'trail', 'aura'] as const) {
    const got = [...perSlot[slot]].sort().join(',');
    if (got !== expected) return { ok: false, error: `slot rarity distribution invalid for ${slot}` };
  }
  return { ok: true };
}

export function assertWinterOrdinaryCosmeticCatalog(catalog: readonly WinterOrdinaryCosmeticEntry[] = WINTER_ORDINARY_COSMETIC_CATALOG): void {
  const r = validateWinterOrdinaryCosmeticCatalog(catalog);
  if (!r.ok) throw new Error(r.error);
}

/** Shared player-facing label for canonical inventory and original render assets. */
export function winterCosmeticName(id: WinterEquipmentId): string {
  return id === 'christmas-thief'
    ? 'Похититель Рождества'
    : getWinterOrdinaryCosmeticEntry(id)?.nameRu ?? 'Предмет индивидуальности';
}
