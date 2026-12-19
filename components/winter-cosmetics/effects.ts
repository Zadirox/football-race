import { winterCosmeticName } from '@/lib/game/winter-cosmetic-catalog';

/** Frozen Master renderer keys only. These are not persisted inventory IDs. */
export const WINTER_EFFECT_CATALOG = {
  auras: [
    { id: '01', label: winterCosmeticName('aura-01'), ink: '#9cf5ef' },
    { id: '02', label: winterCosmeticName('aura-02'), ink: '#aeeaff' },
    { id: '03', label: winterCosmeticName('aura-03'), ink: '#efc269' },
    { id: '04', label: winterCosmeticName('aura-04'), ink: '#a5baff' },
    { id: '05', label: winterCosmeticName('aura-05'), ink: '#be89fc' },
    { id: '06', label: winterCosmeticName('aura-06'), ink: '#f0ce94' },
    { id: 'christmas-thief', label: winterCosmeticName('christmas-thief'), ink: '#abffea' },
  ],
  trails: [
    { id: '01', label: winterCosmeticName('trail-01'), ink: '#9cf5ef' },
    { id: '02', label: winterCosmeticName('trail-02'), ink: '#ffa168' },
    { id: '03', label: winterCosmeticName('trail-03'), ink: '#8af0fb' },
    { id: '04', label: winterCosmeticName('trail-04'), ink: '#f2cb76' },
    { id: '05', label: winterCosmeticName('trail-05'), ink: '#b2ecf6' },
    { id: '06', label: winterCosmeticName('trail-06'), ink: '#bb94ff' },
  ],
} as const;

export type WinterEffectFamily = keyof typeof WINTER_EFFECT_CATALOG;
export type WinterOrdinaryEffectId = (typeof WINTER_EFFECT_CATALOG.trails)[number]['id'];
export type WinterEffectId = (typeof WINTER_EFFECT_CATALOG)[WinterEffectFamily][number]['id'];
