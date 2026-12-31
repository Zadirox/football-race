/** ART-12 shared browser-safe contract. Real delivery must stay server-authoritative. */
export const WISH_EVENT_ID = 'secret-wish-2027' as const;
export const WISH_OPEN_AT = Date.parse('2026-12-29T00:00:00+03:00');
export const WISH_CLOSE_AT = Date.parse('2026-12-31T18:00:00+03:00');
export const WISH_MIDNIGHT_AT = Date.parse('2027-01-01T00:00:00+03:00');
export type WishCategory = 'icons'|'jackpot'|'gold'|'collection'|'miracle';
export type WishSlot = 'own'|'incoming';
export type WishLetterKind = 'own'|'other';
export type WishPhase = 'closed'|'writing'|'waiting'|'midnight';
export type WishCollection = 'divinity'|'singularity'|'rebirth';
export type WishMiracle = 'collector'|'manager'|'aesthete';
export type WishJackpot = 'premium'|'elite'|'jackpot';
export type WishMultiplier = 1|1.5|2|3;
export interface WishProfile { id:string; nickname:string; avatar?:string; aura?:string; frame?:string; background?:string; collections?:WishCollection[]; ownedPlayerIds?:string[]; stats?:{ players:number; scouting:number; cosmetics:number; catalogSize?:number } }
export interface WishPlayer { id:string; name:string; club:string; position:string; roleGroup?:string; rating:number; rarity:string; portrait?:string }
export interface WishLetter { category:WishCategory; text:string; playerId?:string; collection?:WishCollection; submitted:boolean }
export type WishRewardKind = 'scout'|'pack'|'player'|'points'|'dice'|'tactical'|'cosmetic'|'icon'|'collection';
export interface WishRewardLine { kind:WishRewardKind; label:string; amount:number; itemId?:string; playerId?:string; collection?:WishCollection }
export interface WishGift { id:string; slot:WishSlot; category:WishCategory; level?:WishJackpot; multiplier?:WishMultiplier; collection?:WishCollection; miracle?:WishMiracle; playerId?:string; rewards:WishRewardLine[]; opened:boolean; fallback:boolean; /** blocked until alternate choice */ needsPlayer?:boolean; eligiblePlayerIds?:string[]; replacementRarity?:string; selectionBlocked?:boolean; needsCollection?:boolean; alreadyOwned?:boolean; deliveryPending?:boolean; confirmedIcon?: {instanceId:string; dreamTransferArt?: {schema:1;assetKey:string;effect:'secret'}}; /** Server-only persisted plan metadata. */ resolvedSeasonId?:string; resolvedPackId?:string; resolutionBlocked?:true }
export interface WishView { now:number; phase:WishPhase; profile:WishProfile; recipient:WishProfile|null; letters:{own:WishLetter|null;other:WishLetter|null}; progress:{sent:number;total:number}; gifts:WishGift[]; receivedLetter?:string; sender?:WishProfile; senderRevealed:boolean; players:WishPlayer[]; enabled:boolean; /** no prod award simulated */ demo:boolean }
export type WishSelection = { playerId?:string; collection?:WishCollection };
export type WishGiftOverride = { category:WishCategory; level?:WishJackpot; multiplier?:WishMultiplier; miracle?:WishMiracle; collection?:WishCollection; playerId?:string; fallback?:boolean };
export interface WishAdapter { read(): WishView; save(kind:WishLetterKind,letter:WishLetter):WishView; claim(slot:WishSlot,selection?:WishSelection):WishView; reveal():WishView; setTime(ms:number):WishView; reset():WishView; switchProfile(id:string):WishView; forceGift(slot:WishSlot,params:WishGiftOverride):WishView; draw():WishView; profiles:WishProfile[] }
export const WISH_CATEGORIES:Record<WishCategory,{name:string;subtitle:string;description:string}> = {
 icons:{name:'Трансфер мечты',subtitle:'CHRISTMAS ICONS',description:'Особая памятная версия карточки выбранного футболиста.'},
 jackpot:{name:'Загадочный подарок',subtitle:'CHRISTMAS JACKPOT',description:'Праздничная упаковка с одним из трёх уровней наград.'},
 gold:{name:'Новогодний капитал',subtitle:'GOLD RUSH',description:'1000 очков и магический множитель ×1–×3.'},
 collection:{name:'Единственный в своём роде',subtitle:'EXCLUSIVE COLLECTION',description:'Одна из трёх уникальных коллекций персонализации.'},
 miracle:{name:'Довериться Деду Морозу',subtitle:'CHRISTMAS MIRACLE',description:'Индивидуальный праздничный набор на основе профиля.'},
};
export function wishPhase(now:number):WishPhase { return now<WISH_OPEN_AT?'closed':now<WISH_CLOSE_AT?'writing':now<WISH_MIDNIGHT_AT?'waiting':'midnight'; }
