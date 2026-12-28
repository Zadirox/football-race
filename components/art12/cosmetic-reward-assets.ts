/** ART-12.3 — read-only registry of original approved B8.5 winter cosmetics.
 * Never derives a URL from an unverified arbitrary item ID.
 * Thumbnail is the approved individual Locker poster, not a generic icon.
 * The hero uses original native Master ModelStage / EffectStage. */
type EffectKey='01'|'02'|'03'|'04'|'05'|'06';
export type CosmeticRewardAsset = {id:string;poster:string;ink:string}&(
  {kind:'model';url:string;dice:boolean} |
  {kind:'effect';family:'auras'|'trails';effect:EffectKey}
);
const keys=['01','02','03','04','05','06'] as const;
const tokenInks=['#9bdffc','#f0c37a','#9cced8','#c998f0','#9cd8ee','#ecc58c'];
const diceNames=['absolute-zero','magma','emperor','matrix','christmas','singularity'];
const diceInks=['#9bdffc','#f29468','#e8bd79','#9cecbe','#eebc8d','#cbacf2'];
const auraInks=['#9cf5ef','#aeeaff','#efc269','#a5baff','#be89fc','#f0ce94'];
const trailInks=['#9cf5ef','#ffa168','#8af0fb','#f2cb76','#b2ecf6','#bb94ff'];
const tacticalNames=['shield','second-chance','cleanse','trip'] as const;
const tacticalInks=['#8ac8f3','#ecc58c','#9fddc2','#cda8f6'];
const poster=(id:string)=>'/art/cosmetics/locker-posters/'+id+'.webp';
export const COSMETIC_REWARD_ASSETS:readonly CosmeticRewardAsset[]=[
 ...keys.map((key,i)=>({kind:'model' as const,id:'token-'+key,poster:poster('token-'+key),url:'/art/cosmetics/v6/tokens/'+key+'.glb',ink:tokenInks[i]!,dice:false})),
 ...keys.map((key,i)=>({kind:'model' as const,id:'dice-'+diceNames[i],poster:poster('dice-'+diceNames[i]),url:'/art/cosmetics/v6/dice/'+key+'-'+diceNames[i]+'.glb',ink:diceInks[i]!,dice:true})),
 ...keys.map((key,i)=>({kind:'effect' as const,id:'aura-'+key,poster:poster('aura-'+key),family:'auras' as const,effect:key,ink:auraInks[i]!})),
 ...keys.map((key,i)=>({kind:'effect' as const,id:'trail-'+key,poster:poster('trail-'+key),family:'trails' as const,effect:key,ink:trailInks[i]!})),
 ...tacticalNames.map((id,i)=>({kind:'model' as const,id,poster:'/art/reward/tactical-niche/'+id+'.webp',url:'/assets/items/3d/'+id+'.glb',ink:tacticalInks[i]!,dice:false})),
];
export function getCosmeticRewardAsset(id:unknown){return typeof id==='string'?COSMETIC_REWARD_ASSETS.find(item=>item.id===id):undefined}
