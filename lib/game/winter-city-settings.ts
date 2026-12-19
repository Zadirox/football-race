import { CATEGORY, type Category, type Quality } from '@/components/winter-master/map-environment/types';

export type CityMotion = 'system' | 'reduced' | 'full';
export type CityEvent = 'plaza' | 'fireworks' | 'stadium';
export type WinterCitySettings = {
  quality: Quality;
  layers: Record<Category, boolean>;
  snow: number;
  adaptive: boolean;
  automatic: boolean;
  paused: boolean;
  motion: CityMotion;
};

export const WINTER_CITY_SETTINGS_KEY = 'footballrace:winter-city:settings-v1';
export const ALL_CITY_LAYERS = Object.freeze(Object.fromEntries(CATEGORY.map(id => [id, true]))) as Record<Category, boolean>;
export const WINTER_CITY_DEFAULTS: WinterCitySettings = {
  quality: 'high', layers: ALL_CITY_LAYERS, snow: .92, adaptive: false, automatic: true, paused: false, motion: 'system',
};
export const CITY_EVENT_LAYER = { plaza: 'plaza', fireworks: 'events', stadium: 'stadium' } as const;

export function normalizeWinterCitySettings(raw: unknown): WinterCitySettings {
  const value = raw && typeof raw === 'object' ? raw as Partial<WinterCitySettings> : {};
  const quality = value.quality;
  const motion = value.motion;
  return {
    quality: quality === 'low' || quality === 'medium' || quality === 'high' || quality === 'ultra' ? quality : 'high',
    layers: Object.fromEntries(CATEGORY.map(key => [key, typeof value.layers?.[key] === 'boolean' ? value.layers[key] : true])) as WinterCitySettings['layers'],
    snow: typeof value.snow === 'number' && Number.isFinite(value.snow) ? Math.min(2, Math.max(0, value.snow)) : .92,
    adaptive: value.adaptive === true,
    automatic: value.automatic !== false,
    // A freeze or interruption belongs to the current tab session, not a persisted world.
    paused: false,
    motion: motion === 'reduced' || motion === 'full' ? motion : 'system',
  };
}

export function cityMotionReduced(mode: CityMotion, systemReduced: boolean) {
  return mode === 'reduced' || (mode === 'system' && systemReduced);
}
