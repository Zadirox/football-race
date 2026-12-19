export const collectionShelves=['cards','rewards','history'] as const;
export type CollectionShelf=typeof collectionShelves[number];

export function asCollectionShelf(value:unknown):CollectionShelf|undefined {
 return typeof value==='string' && (collectionShelves as readonly string[]).includes(value)
  ? value as CollectionShelf : undefined;
}

export function collectionShelfFromHash(hash:string):CollectionShelf|undefined {
 if(hash==='#collection-rewards')return 'rewards';
 if(hash==='#collection-history'||hash==='#reward-history')return 'history';
 return undefined;
}

export function readShelfScroll(value:unknown):Partial<Record<CollectionShelf,number>> {
 const result:Partial<Record<CollectionShelf,number>>={};
 if(!value||typeof value!=='object')return result;
 for(const shelf of collectionShelves){
  const n=(value as Record<string,unknown>)[shelf];
  if(typeof n==='number'&&Number.isFinite(n))result[shelf]=Math.min(100_000,Math.max(0,n));
 }
 return result;
}
