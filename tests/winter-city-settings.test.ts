import { describe, expect, it } from 'vitest';
import { cityMotionReduced, CITY_EVENT_LAYER, normalizeWinterCitySettings, WINTER_CITY_DEFAULTS } from '@/lib/game/winter-city-settings';
import { CATEGORY } from '@/components/winter-master/map-environment/types';

describe('winter city preferences', () => {
  it('restores the Final Master defaults and all ten layers', () => {
    expect(normalizeWinterCitySettings(null)).toEqual(WINTER_CITY_DEFAULTS);
    expect(Object.keys(WINTER_CITY_DEFAULTS.layers)).toEqual([...CATEGORY]);
    expect(Object.values(WINTER_CITY_DEFAULTS.layers)).toEqual(Array(10).fill(true));
  });
  it('validates persisted data, clamps snow and never restores a paused city', () => {
    const saved = normalizeWinterCitySettings({ quality: 'cinema', snow: 14, layers: { station: false, nope: false, park: 'false' }, motion: 'some', paused: true, automatic: false });
    expect(saved).toMatchObject({ quality: 'high', snow: 2, paused: false, automatic: false, motion: 'system', layers: { station: false, park: true } });
    expect(Object.keys(saved.layers)).toEqual([...CATEGORY]);
    expect(normalizeWinterCitySettings({ snow: -1 }).snow).toBe(0);
    expect(normalizeWinterCitySettings({ snow: Infinity }).snow).toBe(.92);
  });
  it('preserves independent city-only motion, auto-quality, and events controls', () => {
    const saved = normalizeWinterCitySettings({ quality: 'ultra', motion: 'reduced', adaptive: true, automatic: false });
    expect(saved).toMatchObject({ quality: 'ultra', motion: 'reduced', adaptive: true, automatic: false });
    expect(cityMotionReduced('reduced', false)).toBe(true);
    expect(cityMotionReduced('system', true)).toBe(true);
    expect(cityMotionReduced('system', false)).toBe(false);
    expect(cityMotionReduced('full', true)).toBe(false);
    expect(CITY_EVENT_LAYER).toEqual({ plaza: 'plaza', fireworks: 'events', stadium: 'stadium' });
  });
});
