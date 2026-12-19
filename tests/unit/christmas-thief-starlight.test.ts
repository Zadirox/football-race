import { describe, expect, it, vi } from 'vitest';
import { Group, InstancedMesh } from 'three';
import { createChristmasThiefAura } from '../../components/christmas-thief/AuraEngine';

vi.mock("../../components/christmas-thief/Crown", async () => ({
  createChristmasCrown: () => new Group(),
  disposeChristmasCrown: () => undefined,
}));
describe('Christmas Thief map silhouette', () => {
  it('keeps recognizable parcel/star geometry at far zoom without its floor decal', () => {
    const effect = createChristmasThiefAura({ detail: 'map', quality: 'low' });
    try {
      const o = effect.group.getObjectByName('ChristmasThief.StolenStarlight')!;
      const parcels = effect.group.getObjectByName('ChristmasThief.Gifts.Shell') as InstancedMesh;
      const decal = effect.group.getObjectByName('ChristmasThief.GildedSigils')!;
      const camera = (zoom: number) => effect.update({ dt: .016, readability: { enabled: true, zoom } });
      camera(1);
      expect(o.visible).toBe(true);
      expect(parcels.visible).toBe(true);
      expect(decal.visible).toBe(false);
      const farParticles = effect.particleCount;
      camera(2.7);
      expect(o.visible).toBe(true);
      expect(effect.particleCount).toBeGreaterThan(farParticles);
      camera(5.25);
      expect(effect.group.getObjectByName(o.name)).toBe(o);
      expect(effect.particleCount).toBeGreaterThan(farParticles);
      expect(decal.visible).toBe(true);
    } finally { effect.dispose(); }
    expect(effect.group.children).toHaveLength(0);
  });

  it('does not retheme the close reward engine', () => {
    const effect = createChristmasThiefAura({ detail: 'close' });
    try {
      expect(effect.group.getObjectByName('ChristmasThief.StolenStarlight')).toBeUndefined();
      expect(effect.group.getObjectByName('ChristmasThief.GildedSigils')!.visible).toBe(true);
    } finally { effect.dispose(); }
  });
});
