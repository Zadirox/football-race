import { describe, expect, it } from 'vitest';
import { LOCKER_ITEMS } from '@/components/winter-identity/catalog';
import { WINTER_EQUIPMENT_IDS, observedWinterEquipment, projectWinterEquipment, readWinterEquipment,
  winterEquipmentIntent } from '@/lib/game/winter-equipment-contract';
import { WINTER_COSMETIC_KEYS } from '@/lib/game/winter-cosmetics-map';

describe('winter equipment display contract', () => {
  it('covers exactly the approved 25 visuals without adding or renaming any item', () => {
    expect(WINTER_EQUIPMENT_IDS.length).toBe(25);
    expect(new Set(LOCKER_ITEMS.map(item => item.id))).toEqual(new Set(WINTER_EQUIPMENT_IDS));
  });

  it('has a reversible ordinary rendering projection and a separate exclusive aura', () => {
    for (const key of WINTER_COSMETIC_KEYS) {
      const ordinary = { token: key, dice: key, trail: key, aura: key };
      expect(projectWinterEquipment(observedWinterEquipment(ordinary, false))).toEqual({ ordinary, exclusiveAura: false });
    }
    expect(projectWinterEquipment({ aura: 'christmas-thief', dice: 'aura-05' })).toEqual({
      ordinary: { aura: undefined, dice: undefined, token: undefined, trail: undefined }, exclusiveAura: true,
    });
  });

  it('treats a missing read model as unknown and rejects ownership or slot mismatches', () => {
    expect(readWinterEquipment(undefined)).toBeUndefined();
    expect(readWinterEquipment({ revision: 'r', active: {} })).toBeUndefined();
    expect(readWinterEquipment({
      revision: 'r1', ownedIds: ['token-01', 'token-01', 'unknown', 'aura-04'],
      active: { token: 'token-02', dice: 'token-01', aura: 'aura-04' },
    })).toEqual({ revision: 'r1', ownedIds: ['token-01', 'aura-04'], active: { aura: 'aura-04' } });
  });

  it('produces requests only for owned items and distinguishes equip from removal', () => {
    const view = readWinterEquipment({ revision: 'r2', ownedIds: ['token-01', 'token-02'],
      active: { token: 'token-01' } })!;
    expect(winterEquipmentIntent(view, 'token-01', 'equip')).toBeUndefined();
    expect(winterEquipmentIntent(view, 'token-02', 'unequip')).toBeUndefined();
    expect(winterEquipmentIntent(view, 'christmas-thief', 'equip')).toBeUndefined();
    expect(winterEquipmentIntent(view, 'token-02', 'equip')).toEqual({
      revision: 'r2', itemId: 'token-02', slot: 'token', op: 'equip',
    });
    expect(winterEquipmentIntent(view, 'token-01', 'unequip')).toEqual({
      revision: 'r2', itemId: 'token-01', slot: 'token', op: 'unequip',
    });
    expect(view.active.token).toBe('token-01');
  });
});
