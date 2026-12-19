import { WINTER_MODEL_CATALOG, winterModelUrl, type WinterDiceEntry } from '@/components/winter-cosmetics/catalog';
import { WINTER_EFFECT_CATALOG, type WinterEffectId } from '@/components/winter-cosmetics/effects';

export const LOCKER_FAMILIES = [
  { id: 'tokens', title: 'Фишки', line: 'Силуэт на поле' },
  { id: 'dice', title: 'Кубики', line: 'Характер броска' },
  { id: 'trails', title: 'Трейлы', line: 'След в движении' },
  { id: 'auras', title: 'Ауры', line: 'Свет вокруг фишки' },
] as const;
export type LockerFamily = typeof LOCKER_FAMILIES[number]['id'];

type LockerBase = { id: string; label: string; ink: string; family: LockerFamily };
export type LockerItem = LockerBase & (
  { kind: 'model'; url: string; dice?: WinterDiceEntry }
  | { kind: 'effect'; family: 'trails' | 'auras'; effect: WinterEffectId }
);
export const LOCKER_ITEMS: readonly LockerItem[] = [
  ...WINTER_MODEL_CATALOG.tokens.map(item => ({
    ...item, id: `token-${item.file.split('.')[0]}`, family: 'tokens' as const, kind: 'model' as const, url: winterModelUrl('tokens', item),
  })),
  ...WINTER_MODEL_CATALOG.dice.map(item => ({
    ...item, id: `dice-${item.sound}`, family: 'dice' as const, kind: 'model' as const, url: winterModelUrl('dice', item), dice: item,
  })),
  ...(['trails', 'auras'] as const).flatMap(family => WINTER_EFFECT_CATALOG[family].map(item => ({
    ...item, id: item.id === 'christmas-thief' ? item.id : `${family.slice(0, -1)}-${item.id}`, family, kind: 'effect' as const, effect: item.id,
  }))),
];
export function findLockerItem(id: string | undefined) {
  return LOCKER_ITEMS.find(item => item.id === id);
}

export function firstLockerItem(): LockerItem {
  const item = LOCKER_ITEMS[0];
  if (!item) throw new Error('Empty Captain Locker catalog');
  return item;
}
