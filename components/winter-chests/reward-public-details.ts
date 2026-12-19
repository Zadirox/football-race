import { winterBriefcaseArt, winterPromotionPackArt, winterTacticalArt, type WinterRewardArtDivision } from '@/lib/game/winter-approved-art';

const keys = {
 'pack.promotion': (tier:WinterRewardArtDivision) => winterPromotionPackArt(tier),
 'case.mystery': (tier:WinterRewardArtDivision) => winterBriefcaseArt(tier),
 'tactical.shield': () => winterTacticalArt('shield'),
 'tactical.second-chance': () => winterTacticalArt('second-chance'),
 'tactical.cleanse': () => winterTacticalArt('cleanse'),
 'tactical.trip': () => winterTacticalArt('trip'),
 'dice.gold': () => '/art/reward/details/dice-gold.webp',
 'dice.silver': () => '/art/reward/details/dice-silver.webp',
 'dice.bronze': () => '/art/reward/details/dice-bronze.webp',
 'dice.wood': () => '/art/reward/details/dice-wood.webp',
 'scout.dossier': () => '/art/reward/emblems/scout-dossier.webp',
 'cosmetic.token': () => '/art/cosmetics/locker-posters/token-01.webp',
 'cosmetic.dice': () => '/art/cosmetics/locker-posters/dice-absolute-zero.webp',
 'cosmetic.trail': () => '/art/cosmetics/locker-posters/trail-01.webp',
 'cosmetic.new': () => '/art/reward/emblems/captain-casket.webp',
 'tactical.set': () => winterTacticalArt('shield'),
 'cosmetic.aura': () => '/art/cosmetics/locker-posters/aura-01.webp',
} as const;

const aliases = {
 'pack/promotion':'pack.promotion', 'pack/ordinary':'pack.promotion',
 'tactical/set':'tactical.set', 'tactical/random':'tactical.set',
 'tactical/shield':'tactical.shield','tactical/second-chance':'tactical.second-chance',
 'tactical/cleanse':'tactical.cleanse','tactical/trip':'tactical.trip',
 'dice/gold':'dice.gold','dice/silver':'dice.silver','dice/bronze':'dice.bronze','dice/wood':'dice.wood',
 'scout/club':'scout.dossier','scout/national':'scout.dossier','scout/pick':'scout.dossier','scout/options':'scout.dossier',
 'case/unlucky':'case.mystery','case/lucky':'case.mystery','case/big_win':'case.mystery','case/jackpot':'case.mystery','case/random':'case.mystery',
 'cosmetic/token':'cosmetic.token','cosmetic/dice_skin':'cosmetic.dice','cosmetic/frame':'cosmetic.trail','cosmetic/aura':'cosmetic.aura','cosmetic/new-item':'cosmetic.new',
} as const satisfies Record<string,keyof typeof keys>;
export const publicRarityLabels = {common:'Обычный',rare:'Редкий',epic:'Эпический',legendary:'Легендарный',mythic:'Мифический'} as const;
export type RewardArtKey = keyof typeof keys;
export type RewardDetail = {
 text:string;
 imageKey?:RewardArtKey;
 quantity?:number|{min?:number;max:number}|{min:number;max?:number};
 rarity?:keyof typeof publicRarityLabels;
};
export const detailSections = {guaranteed:'Что ты получишь',possible:'Что может выпасть',conditions:'Что важно знать',steps:'Что дальше'} as const;
export type RewardDetails = Partial<Record<keyof typeof detailSections, RewardDetail[]>>;
const has = (table: object, key:string) => Object.hasOwn(table,key);
const record = (x:unknown):Record<string,unknown> => x && typeof x==='object' && !Array.isArray(x)?x as Record<string,unknown>:{};

/** Public text only, not an outcome payload. Never trust raw markup, URLs or odds. */
export function publicRewardText(value:unknown, max=240):string|undefined {
 if(typeof value!=='string')return;
 const result=value.trim();
 if(!result || result.length>max || !/[а-яё]/i.test(result) || /[<>%\u0000-\u001f]|https?:\/\/|(?:^|\W)www\./i.test(result))return;
 return result;
}
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
function quantity(row:Record<string,unknown>):RewardDetail['quantity'] {
 const value=row.quantity;
 if(count(value))return value;
 const legacy=record(value),min=row.quantityMin??legacy.min,max=row.quantityMax??legacy.max;
 if(count(min)&&count(max)&&min<=max)return {min,max};
 if(min===undefined&&count(max))return {max};
 if(max===undefined&&count(min))return {min};
}
export function localRewardArt(value:unknown):RewardArtKey|undefined {
 if(typeof value!=='string')return;
 if(has(keys,value))return value as RewardArtKey;
 if(has(aliases,value))return aliases[value as keyof typeof aliases];
}

export function parsePublicRewardDetails(input:unknown):RewardDetails|undefined {
 const raw=record(input);
 if(raw.version!=='triumph-reward-details-v1'&&raw.version!==1)return;
 const details:RewardDetails={};
 for(const key of Object.keys(detailSections) as (keyof typeof detailSections)[]){
  const group=raw[key];
  if(!Array.isArray(group))continue;
  const rows:RewardDetail[]=[];
  for(const entry of group.slice(0,16)){
   const value=record(entry),text=publicRewardText(value.text,420);
   if(!text)continue;
   // OC03's old copy contradicts the actual tactical queue. Omit only that stale row;
   // corrected public descriptions may use the same key without client-side rewriting.
   if(value.imageKey==='rule/overflow'&&text.includes('лишние предметы не будут добавлены'))continue;
   const rarity=value.rarity==='legend'?'legendary':value.rarity;
   rows.push({text,quantity:quantity(value),imageKey:localRewardArt(value.imageKey),
    rarity:typeof rarity==='string'&&has(publicRarityLabels,rarity)?rarity as keyof typeof publicRarityLabels:undefined});
  }
  if(rows.length)details[key]=rows;
 }
 return Object.keys(details).length?details:undefined;
}
export function rewardDetailArt(key:RewardArtKey,tier:WinterRewardArtDivision):string {
 return keys[key](tier);
}
