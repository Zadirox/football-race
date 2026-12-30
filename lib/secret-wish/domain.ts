import { chooseIconPlayer, type IconChoicePolicy } from './icon-conflict';
import { WISH_CATEGORIES, WISH_MIDNIGHT_AT, wishPhase, type WishCategory, type WishCollection, type WishGift, type WishGiftOverride, type WishJackpot, type WishLetter, type WishMiracle, type WishMultiplier, type WishPlayer, type WishProfile, type WishRewardKind, type WishRewardLine, type WishSelection, type WishSlot } from './model';

export const COLLECTIONS = ['divinity','singularity','rebirth'] as const;
export const MIRACLES = ['collector','manager','aesthete'] as const;
export const JACKPOTS = ['premium','elite','jackpot'] as const;
export const MULTIPLIERS = [1,1.5,2,3] as const;
export const MAX_WISH_TEXT = 4000;
export type WishDraw = Record<string,string>;
const categories = Object.keys(WISH_CATEGORIES) as WishCategory[];
const rewardLabels:Record<WishRewardKind,string>={scout:'Наборы скаута',pack:'Футбольные паки',player:'Новые футболисты',points:'Игровые очки',dice:'Золотые D6',tactical:'Тактические предметы',cosmetic:'Персонализация',icon:'CHRISTMAS ICONS 2027',collection:'Коллекция персонализации'};
type Counts = Partial<Record<WishRewardKind,number>>;
export const JACKPOT_COUNTS:Readonly<Record<WishJackpot,Counts>>={premium:{scout:1,pack:2,player:1,points:250,dice:2,tactical:1,cosmetic:1},elite:{scout:2,pack:3,player:2,points:500,dice:4,tactical:2,cosmetic:2},jackpot:{scout:3,pack:5,player:3,points:1000,dice:7,tactical:3,cosmetic:3}};
export const MIRACLE_COUNTS:Readonly<Record<WishMiracle,Counts>>={collector:{player:3,scout:2,pack:3,points:300,dice:2,tactical:1,cosmetic:1},manager:{player:2,scout:3,pack:2,points:500,dice:2,tactical:1,cosmetic:1},aesthete:{player:1,scout:1,pack:2,points:300,dice:2,tactical:1,cosmetic:3}};
export function jackpotTier(roll:number):WishJackpot { return roll<.6?'premium':roll<.9?'elite':'jackpot'; }
export function goldMultiplier(roll:number):WishMultiplier{return roll<.5?1:roll<.8?1.5:roll<.95?2:3;}
/** Fixed single directed cycle, every person has one recipient and one sender. */
export function createWishDraw(ids:readonly string[],random:()=>number):WishDraw {
 if(ids.length<2||new Set(ids).size!==ids.length)throw Error('Для жеребьёвки нужны как минимум два разных участника.');
 const order=[...ids];
 for(let i=order.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[order[i],order[j]]=[order[j]!,order[i]!];}
 return Object.fromEntries(order.map((id,i)=>[id,order[(i+1)%order.length]!]));
}
export function senderId(draw:WishDraw,recipientId:string):string|undefined{return Object.keys(draw).find(id=>draw[id]===recipientId)}
export function assertWriting(now:number){ if(wishPhase(now)!=='writing')throw Error('Приём писем сейчас закрыт.'); }
export function assertMidnight(now:number){if(now<WISH_MIDNIGHT_AT)throw Error('Подарки откроются в полночь по Москве.');}
export function validateWishLetter(raw: WishLetter,players:readonly WishPlayer[]):WishLetter {
 if(!raw||!categories.includes(raw.category)||typeof raw.text!=='string'||typeof raw.submitted!=='boolean')throw Error('Проверь данные письма.');
 const text=raw.text.trim();if(text.length>MAX_WISH_TEXT)throw Error(`Письмо не должно превышать ${MAX_WISH_TEXT} символов.`);
 if(raw.submitted&&!text)throw Error('Напиши хотя бы одну строку пожелания.');
 if(raw.playerId!==undefined&&!players.some(p=>p.id===raw.playerId))throw Error('Футболист недоступен.');
 if(raw.collection!==undefined&&!COLLECTIONS.includes(raw.collection))throw Error('Выбери доступную коллекцию.');
 if(raw.submitted&&raw.category==='icons'&&!raw.playerId)throw Error('Выбери футболиста.');
 return {category:raw.category,text,submitted:raw.submitted,...(raw.category==='icons'&&raw.playerId?{playerId:raw.playerId}:{}),...(raw.category==='collection'&&raw.collection?{collection:raw.collection}:{})};
}
/** Hash-based demo PRNG only. Production roll seed generated/held by server. */
export function seededWishRandom(seed:string):()=>number {let n=2166136261;for(let i=0;i<seed.length;i++){n^=seed.charCodeAt(i);n=Math.imul(n,16777619);}return ()=>{n=(n+0x6D2B79F5)|0;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
/** Uses only authoritative counts provided by caller; absent statistics deterministically use collector. */
export function chooseMiracle(profile:WishProfile,prior?:WishMiracle):WishMiracle {
 const s=profile.stats;
 const valid=!!s&&[s.players,s.scouting,s.cosmetics].every(x=>Number.isFinite(x)&&x>=0);
 const score=valid&&s?{collector:Math.min(1,s.players/Math.max(1,s.catalogSize??24)),manager:Math.min(1,s.scouting/5),aesthete:Math.min(1,s.cosmetics/24)}:null;
 const stable:WishMiracle[]=score?[...MIRACLES].sort((a,b)=>score[b]-score[a]||MIRACLES.indexOf(a)-MIRACLES.indexOf(b)):[...MIRACLES];
 return stable.find(x=>x!==prior)??'collector';
}
export function rewardLines(counts:Counts):WishRewardLine[]{return Object.entries(counts).filter(([,n])=>Number.isSafeInteger(n)&&n!>0).map(([kind,amount])=>({kind:kind as WishRewardKind,label:rewardLabels[kind as WishRewardKind],amount:amount!}));}
export interface WishGiftParams { id:string;slot:WishSlot;letter?:WishLetter;fallback?:boolean;profile:WishProfile;players:readonly WishPlayer[];prior?:WishGift;iconPolicy?:IconChoicePolicy;selection?:WishSelection;forced?:WishGiftOverride;random:()=>number }
export function sealedGift(args:Omit<WishGiftParams,'random'>):WishGift {
 const category=args.forced?.category??args.letter?.category??'miracle';
 const fixedPlayer=args.forced?.playerId??args.letter?.playerId;
 const fixedCollection=args.forced?.collection??args.letter?.collection;
 const priorPlayer=args.prior?.opened?args.prior.playerId:undefined;
 const ownedCollection=new Set([...(args.profile.collections??[]),...(args.prior?.opened&&args.prior.collection?[args.prior.collection]:[])]);
 const policy=category==='icons'?args.iconPolicy:undefined;
 const projectedPlayer=policy?policy.fixedPlayerId:fixedPlayer;
 const needsPlayer=category==='icons'&&(policy?!policy.fixedPlayerId:(!fixedPlayer||fixedPlayer===priorPlayer||!args.players.some(p=>p.id===fixedPlayer)));
 const needsCollection=category==='collection'&&(!fixedCollection||ownedCollection.has(fixedCollection));
 return {id:args.id,slot:args.slot,category,rewards:[],opened:false,fallback:!!(args.forced?.fallback??args.fallback),...(category==='icons'&&projectedPlayer&&!needsPlayer?{playerId:projectedPlayer}:{}),...(category==='collection'&&fixedCollection&&!needsCollection?{collection:fixedCollection}:{}),...(needsPlayer?{needsPlayer:true,...(policy?{eligiblePlayerIds:policy.eligiblePlayerIds,replacementRarity:policy.replacementRarity,selectionBlocked:!!policy.block}:{})}:{}),...(needsCollection?{needsCollection:true}:{})};
}
export function formWishGift(args:WishGiftParams):WishGift {
 const basic=sealedGift(args); const base={...basic,opened:true};const r=args.random;
 if(basic.category==='icons'){
  const fixed=basic.needsPlayer?undefined:basic.playerId;
  if(fixed&&args.selection?.playerId&&args.selection.playerId!==fixed)throw Error('Выбранного в письме футболиста нельзя заменить без конфликта.');
  const playerId=args.iconPolicy?chooseIconPlayer(args.iconPolicy,args.selection?.playerId):fixed??args.selection?.playerId;if(!playerId||!args.players.some(p=>p.id===playerId)||args.prior?.playerId===playerId)throw Error('Выбери другого доступного футболиста.');
  const alreadyOwned=args.iconPolicy?args.iconPolicy.ownedTemplateIds.includes(playerId):!!args.profile.ownedPlayerIds?.includes(playerId);
  // Keep the original icon-only plan contract here. The production adapter adds
  // the approved two bonus players through planUniqueIconBonusRows before commit.
  const {eligiblePlayerIds: _eligible,replacementRarity: _rarity,selectionBlocked: _blocked,...committed}=base;
  return {...committed,playerId,needsPlayer:false,alreadyOwned,rewards:[{kind:'icon',label:alreadyOwned?'Оформление существующей карточки':'Карточка CHRISTMAS ICONS 2027',amount:1,playerId}]};
 }
 if(basic.category==='collection'){
  const fixed=basic.needsCollection?undefined:basic.collection;
  if(fixed&&args.selection?.collection&&args.selection.collection!==fixed)throw Error('Коллекция уже выбрана в письме.');
  const owned=new Set([...(args.profile.collections??[]),...(args.prior?.collection?[args.prior.collection]:[])]);
  const collection=fixed??args.selection?.collection;
  if(!collection||!COLLECTIONS.includes(collection)||owned.has(collection))throw Error('Выбери другую ещё не полученную коллекцию.');
  return {...base,collection,needsCollection:false,rewards:[{kind:'collection',label:collection.toUpperCase()+' · аура, рамка, фон и эмблема',amount:1,collection}]};
 }
 if(basic.category==='gold'){const multiplier=args.forced?.multiplier??goldMultiplier(r());return {...base,multiplier,rewards:rewardLines({points:1000*multiplier})};}
 if(basic.category==='jackpot'){const level=args.forced?.level??jackpotTier(r());return {...base,level,rewards:rewardLines(JACKPOT_COUNTS[level])};}
 const miracle=args.forced?.miracle??chooseMiracle(args.profile,args.prior?.miracle);return {...base,miracle,rewards:rewardLines(MIRACLE_COUNTS[miracle])};
}
