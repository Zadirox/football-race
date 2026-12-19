import { WINTER_COSMETIC_KEYS, type WinterCosmeticKey, type WinterMapCosmeticLoadout } from './winter-cosmetics-map';

export const WINTER_EQUIPMENT_SLOTS = ['token', 'dice', 'trail', 'aura'] as const;
export type WinterEquipmentSlot = typeof WINTER_EQUIPMENT_SLOTS[number];
const DICE_SKINS = ['absolute-zero', 'magma', 'emperor', 'matrix', 'christmas', 'singularity'] as const;
export type WinterEquipmentId = `token-${WinterCosmeticKey}` | `dice-${typeof DICE_SKINS[number]}`
  | `trail-${WinterCosmeticKey}` | `aura-${WinterCosmeticKey}` | 'christmas-thief';
export const WINTER_EQUIPMENT_IDS = [
  ...WINTER_COSMETIC_KEYS.map((key) => `token-${key}` as const),
  ...DICE_SKINS.map((key) => `dice-${key}` as const),
  ...WINTER_COSMETIC_KEYS.map((key) => `trail-${key}` as const),
  ...WINTER_COSMETIC_KEYS.map((key) => `aura-${key}` as const),
  'christmas-thief',
] as const satisfies readonly WinterEquipmentId[];

export type WinterEquipmentSlots = Readonly<Partial<Record<WinterEquipmentSlot, WinterEquipmentId | null>>>;

/** Complete own inventory read projection from the eventual authoritative adapter.
 * Omitted snapshot is unknown ownership, not an empty inventory. Revision is
 * opaque and belongs to the backend; visual preview codes are not grant IDs. */
export type WinterEquipmentSnapshot = Readonly<{
  revision: string;
  ownedIds: readonly WinterEquipmentId[];
  active: WinterEquipmentSlots;
}>;
export type WinterEquipmentSource = 'server' | 'local-preview';
export type WinterEquipmentIntent = {
  revision: string;
  slot: WinterEquipmentSlot;
  op: 'equip' | 'unequip';
  itemId: WinterEquipmentId;
};
export type WinterEquipmentReceipt =
  | { source: WinterEquipmentSource; kind: 'accepted'; snapshot: WinterEquipmentSnapshot }
  | { source: WinterEquipmentSource; kind: 'rejected'; message: string; snapshot?: WinterEquipmentSnapshot };
export type WinterEquipmentTransport = (intent: WinterEquipmentIntent) => Promise<WinterEquipmentReceipt>;

export function isWinterEquipmentId(value: unknown): value is WinterEquipmentId {
  return typeof value === 'string' && WINTER_EQUIPMENT_IDS.includes(value as WinterEquipmentId);
}

export function winterEquipmentSlot(id: WinterEquipmentId): WinterEquipmentSlot {
  return id === 'christmas-thief' ? 'aura' : id.split('-')[0] as WinterEquipmentSlot;
}

export function readWinterEquipment(raw: unknown): WinterEquipmentSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { revision, ownedIds, active } = raw as Record<string, unknown>;
  if (typeof revision !== 'string' || !revision.trim() || revision.length > 128 ||
      !Array.isArray(ownedIds) || !active || typeof active !== 'object' || Array.isArray(active)) return;
  const owned = Array.from(new Set(ownedIds.filter(isWinterEquipmentId)));
  const slots: Partial<Record<WinterEquipmentSlot, WinterEquipmentId>> = {};
  for (const slot of WINTER_EQUIPMENT_SLOTS) {
    const id = (active as Record<string, unknown>)[slot];
    if (isWinterEquipmentId(id) && winterEquipmentSlot(id) === slot && owned.includes(id)) slots[slot] = id;
  }
  return { revision, ownedIds: owned, active: slots };
}

function keyOf(id: WinterEquipmentId | null | undefined): WinterCosmeticKey | undefined {
  const end = id?.slice(-2);
  return WINTER_COSMETIC_KEYS.includes(end as WinterCosmeticKey) ? end as WinterCosmeticKey : undefined;
}

/** Pure display mapping: updates no player and cannot issue or equip anything. */
export function projectWinterEquipment(slots: WinterEquipmentSlots): { ordinary: WinterMapCosmeticLoadout; exclusiveAura: boolean } {
  const take = (slot: WinterEquipmentSlot) => {
    const item = slots[slot];
    return isWinterEquipmentId(item) && winterEquipmentSlot(item) === slot ? item : undefined;
  };
  const dice = DICE_SKINS.findIndex((entry) => take('dice') === `dice-${entry}`);
  const aura = take('aura');
  return {
    ordinary: { token: keyOf(take('token')), dice: dice < 0 ? undefined : WINTER_COSMETIC_KEYS[dice],
      trail: keyOf(take('trail')), aura: aura === 'christmas-thief' ? undefined : keyOf(aura) },
    exclusiveAura: aura === 'christmas-thief',
  };
}

export function observedWinterEquipment(ordinary: WinterMapCosmeticLoadout, exclusiveAura: boolean): WinterEquipmentSlots {
  const dice = ordinary.dice ? DICE_SKINS[WINTER_COSMETIC_KEYS.indexOf(ordinary.dice)] : undefined;
  return { token: ordinary.token ? `token-${ordinary.token}` : undefined, dice: dice ? `dice-${dice}` : undefined,
    trail: ordinary.trail ? `trail-${ordinary.trail}` : undefined,
    aura: exclusiveAura ? 'christmas-thief' : ordinary.aura ? `aura-${ordinary.aura}` : undefined };
}

export function winterEquipmentIntent(view: WinterEquipmentSnapshot, itemId: WinterEquipmentId, op: WinterEquipmentIntent['op']): WinterEquipmentIntent | undefined {
  if (!view.ownedIds.includes(itemId)) return;
  const slot = winterEquipmentSlot(itemId);
  if ((view.active[slot] === itemId) !== (op === 'unequip')) return;
  return { revision: view.revision, slot, itemId, op };
}
