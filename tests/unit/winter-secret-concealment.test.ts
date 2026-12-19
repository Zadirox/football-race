import { describe, expect, it } from 'vitest';
import geometry from '@/public/art/map/environment/chapter-02/chapter-02-geometry-v2.json';
import artwork from '@/public/art/map/easter-eggs/config.json';
import { normalizeEggs, routeClearance } from '@/components/winter-master/easter-eggs/config';
import { SECRET_ART_HEIGHT, SECRET_ART_WIDTH, WINTER_SECRET_SITES, winterSecretAnchor, winterSecretHitPercent } from '@/components/winter-master/easter-eggs/concealment';

const base = normalizeEggs(artwork);

describe('Привязка секретов к окружению', () => {
  it('сохраняет восемь штатных ID и исходные постановочные точки', () => {
    expect(base.map(row => row.id).sort()).toEqual(Object.keys(WINTER_SECRET_SITES).sort());
    for (const row of base) {
      const idle = winterSecretAnchor(row.animation);
      expect(Math.hypot((idle.u-row.u)*SECRET_ART_WIDTH, (idle.v-row.v)*SECRET_ART_HEIGHT)).toBeGreaterThan(5);
      const original = artwork.eggs.find((item) => item.id === row.id)!;
      expect([row.u, row.v, row.duration, row.condition]).toEqual([original.u, original.v, original.duration, original.condition]);
    }
  });

  it('совмещает точки HTML и мира, не устанавливая находки на маршрут/клетки', () => {
    for (const row of base) {
      const { u,v } = winterSecretAnchor(row.animation);
      const { left,top } = winterSecretHitPercent(row.animation);
      expect(Number.parseFloat(left)/100).toBeCloseTo(u, 7);
      expect(Number.parseFloat(top)/100).toBeCloseTo(v, 7);
      expect(routeClearance(u, v, geometry.points, geometry.routePath)).toBeGreaterThan(row.hit + .12);
      expect(WINTER_SECRET_SITES[row.animation].cover.length).toBeGreaterThan(8);
    }
  });
});
