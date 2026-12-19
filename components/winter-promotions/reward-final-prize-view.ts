import type { RewardContentRow,TacticalRewardRow } from '@/lib/game/winter-reward-receipt';
import { winterPromotionPackArt } from '@/lib/game/winter-approved-art';
import { DICE_SIDES, DICE_TIER_LABEL, type DiceTier } from '@/lib/game/dice';
import { TACTICAL_ITEMS, type TacticalItem } from '@/lib/game/tactical-inventory';
import { winterTacticalArt } from '@/lib/game/winter-approved-art';

type Tone = DiceTier | 'pack' | 'tactical';
export type FinalPrize = Readonly<{
 key:string; label:string; image:string; tone:Tone; count?:number; note?:string;
}>;

export function finalDicePrize(tier:DiceTier,count:number,key:string=tier):FinalPrize {
 const label=DICE_TIER_LABEL[tier];
 return {key,label:`${label.charAt(0).toUpperCase()+label.slice(1)} кубик`,image:`/art/reward/details/dice-${tier}.webp`,tone:tier,count,note:`1–${DICE_SIDES[tier]} на гранях`};
}

export function finalTacticalPrize(item:TacticalItem,count:number,note?:string,key:string=item):FinalPrize {
 return {key,label:TACTICAL_ITEMS[item].label,image:winterTacticalArt(item),tone:'tactical',count,note};
}

const divisions=['professional','master','elite','legend'] as const;
export const record=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
export const count=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=1000;
export const tier=(x:unknown):x is DiceTier=>typeof x==='string'&&Object.hasOwn(DICE_TIER_LABEL,x);
const item=(x:unknown):x is TacticalItem=>typeof x==='string'&&Object.hasOwn(TACTICAL_ITEMS,x);
const collection=(x:unknown)=>x==='club'?'Клубная коллекция':x==='national'?'Коллекция сборных':null;
export const id=(x:unknown):x is string=>typeof x==='string'&&/^[a-z0-9_-]{1,120}$/i.test(x);
export function tactics(value:unknown){
 if(!Array.isArray(value)||!value.every(item)||value.length>100)return null;
 const names=[...new Set(value)];return names.map(name=>({item:name,count:value.filter(x=>x===name).length})) satisfies TacticalRewardRow[];
}
export function packData(raw:unknown) {
 const p=record(raw);const name=collection(p.collection);
 return name&&id(p.grantId)&&p.opened===false&&count(p.level)&&p.level<=4&&count(p.cards)?{name,cards:p.cards,level:p.level}:null;
}

export function caseFinalPrizes(d:Record<string,unknown>,pending=false): {rows:RewardContentRow[];prizes:FinalPrize[];empty?:string}|null {
 if(!Array.isArray(d.contentResults)||d.contentResults.length>100)return null;
 if(!d.contentResults.length){
  if(d.caseOutcome!=='unlucky'&&d.outcome!=='unlucky')return null;
  const empty='В чемодане не оказалось дополнительных наград.';
  return {rows:[{key:'empty',label:empty}],prizes:[],empty};
 }
 const rows:RewardContentRow[]=[],prizes:FinalPrize[]=[];
 const seenGrants=new Set<string>();
 for(const [i,raw] of d.contentResults.entries()){
  const x=record(raw),key=String(i);
  if(x.kind==='dice'){
   if(!tier(x.tier)||!count(x.count))return null;
   rows.push({key,label:`${x.count} × ${DICE_TIER_LABEL[x.tier]} кубик`});
   prizes.push(finalDicePrize(x.tier,x.count,key));
  }else if(x.kind==='ordinary_pack'){
   if(!Array.isArray(x.packs)||!x.packs.length)return null;
   let selected:string|null=null,quantity=0;
   const flush=()=>{if(selected){
    prizes.push({key:`${key}:packs:${prizes.length}`,label:'Закрытый футбольный пак',
      image:`/packs/${selected==='club'?'club':'national'}-pack.png`,tone:'pack',count:quantity,note:collection(selected)??undefined});
   }};
   for(const [j,rawPack] of x.packs.entries()){
    const pack=record(rawPack),name=collection(pack.collection);
    if(!name||!id(pack.grantId)||pack.opened!==false||typeof pack.collection!=='string'||seenGrants.has(pack.grantId))return null;
    seenGrants.add(pack.grantId);
    rows.push({key:`${key}:${j}`,label:'Закрытый футбольный пак',note:name});
    // Combine neighbouring grants of one collection, keeping the receipt's ordering.
    if(selected!==pack.collection){flush();selected=pack.collection;quantity=0;}
    quantity++;
   }
   flush();
  }else if(x.kind==='tactical'){
   const t=tactics(x.items);if(!t?.length)return null;
   const immediate=tactics(x.deliveredNow),queued=tactics(x.queued);
   for(const r of t){
    const a=immediate?.find(e=>e.item===r.item)?.count??0,b=queued?.find(e=>e.item===r.item)?.count??0;
    const note=immediate&&queued&&a+b===r.count?`Доставлено: ${a}. В очереди: ${b}.`:undefined;
    rows.push({key:`${i}:${r.item}`,label:`${TACTICAL_ITEMS[r.item].label} ×${r.count}`,note});
    prizes.push(finalTacticalPrize(r.item,r.count,note,`${i}:${r.item}`));
   }
  }else if(x.kind==='promotion_pack'){
   if(x.pendingCollectionChoice!==true||rows.some(r=>r.key==='inside'))return null;
   if(pending){
    if(!count(x.level)||x.level>4)return null;
    const note='Осталось выбрать коллекцию';
    rows.push({key:'inside',label:'Закрытый пак повышения',note});
    prizes.push({key:'inside',label:'Закрытый пак повышения',image:winterPromotionPackArt(divisions[x.level-1]!),tone:'pack',note});
   }else{
    const pack=packData(d.embeddedPromotionPack);
    const grantId=record(d.embeddedPromotionPack).grantId;
    if(!pack||!id(grantId)||seenGrants.has(grantId))return null;
    seenGrants.add(grantId);
    const note=`${pack.name} · карт: ${pack.cards}`;
    rows.push({key:'inside',label:'Закрытый пак повышения',note});
    prizes.push({key:'inside',label:'Закрытый пак повышения',image:winterPromotionPackArt(divisions[pack.level-1]!),tone:'pack',count:1,note});
   }
  }else return null;
 }
 return {rows,prizes};
}
