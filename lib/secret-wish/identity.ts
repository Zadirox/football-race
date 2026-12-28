import type { WishCollection } from './model';
export const CHRISTMAS_SLOTS=['aura','frame','background','emblem'] as const;
export type ChristmasSlot=typeof CHRISTMAS_SLOTS[number];
export type ChristmasEquipment=Partial<Record<ChristmasSlot,WishCollection>>;
/** Only server-projected, owned+equipped collection identifiers are legal. */
export function christmasIdentityAssets(value:unknown){
 if(value!=='divinity'&&value!=='singularity'&&value!=='rebirth')return null;
 const id=value as WishCollection;const base=`/art/secret-wish/${id}`;
 return {id,aura:`${base}-aura.webp`,frame:`${base}-frame.webp`,background:`${base}-profile.webp`,emblem:`${base}-emblem.webp`,label:id.toUpperCase()};
}
