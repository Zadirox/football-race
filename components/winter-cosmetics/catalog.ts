import { winterCosmeticName } from '@/lib/game/winter-cosmetic-catalog';

/**
 * Preview-only allowlist from the frozen Final Master collection.
 * Display names mirror the owner-approved Winter cosmetic catalog (Stage 04.2.3).
 */
export const WINTER_MODEL_CATALOG = {
  tokens: [
    { file: '01.glb', label: winterCosmeticName('token-01'), ink: '#9bdffc' },
    { file: '02.glb', label: winterCosmeticName('token-02'), ink: '#f0c37a' },
    { file: '03.glb', label: winterCosmeticName('token-03'), ink: '#9cced8' },
    { file: '04.glb', label: winterCosmeticName('token-04'), ink: '#c998f0' },
    { file: '05.glb', label: winterCosmeticName('token-05'), ink: '#9cd8ee' },
    { file: '06.glb', label: winterCosmeticName('token-06'), ink: '#ecc58c' },
  ],
  dice: [
    { file: '01-absolute-zero.glb', label: winterCosmeticName('dice-absolute-zero'), ink: '#9bdffc', sound: 'absolute-zero' },
    { file: '02-magma.glb', label: winterCosmeticName('dice-magma'), ink: '#f29468', sound: 'magma' },
    { file: '03-emperor.glb', label: winterCosmeticName('dice-emperor'), ink: '#e8bd79', sound: 'emperor' },
    { file: '04-matrix.glb', label: winterCosmeticName('dice-matrix'), ink: '#9cecbe', sound: 'matrix' },
    { file: '05-christmas.glb', label: winterCosmeticName('dice-christmas'), ink: '#eebc8d', sound: 'christmas' },
    { file: '06-singularity.glb', label: winterCosmeticName('dice-singularity'), ink: '#cbacf2', sound: 'singularity' },
  ],
} as const;

export type WinterModelCategory = keyof typeof WINTER_MODEL_CATALOG;
export type WinterDiceEntry = (typeof WINTER_MODEL_CATALOG)['dice'][number];
export type WinterModelEntry = (typeof WINTER_MODEL_CATALOG)[WinterModelCategory][number];

export function winterModelUrl(category: WinterModelCategory, item: WinterModelEntry) {
  return `/art/cosmetics/v6/${category}/${item.file}`;
}
