import { WISH_CATEGORIES, type WishGift, type WishView, type WishRewardLine, type WishPlayer } from '../../lib/secret-wish/model';

/** A sealed plan, an undelivered claim, and the sender's private text never become shareable material. */
export function confirmedWishGifts(view:WishView):WishGift[]{
 return view.phase==='midnight'?view.gifts.filter(g=>g.opened&&!g.deliveryPending):[];
}
export function deliveredIncoming(view:WishView){return confirmedWishGifts(view).find(g=>g.slot==='incoming');}
export function senderEnvelope(view:WishView){
 const gift=deliveredIncoming(view);if(!gift)return null;
 if(gift.fallback)return {state:'fallback' as const};
 if(!view.senderRevealed||!view.sender)return {state:'sealed' as const};
 return {state:'revealed' as const,sender:view.sender,letter:view.receivedLetter};
}
export function postcardRewardName(r:WishRewardLine,players:WishPlayer[]){
 const player=r.playerId?players.find(p=>p.id===r.playerId):undefined;
 if(r.kind==='icon'&&player)return r.label.includes('Оформление')?'Оформление · '+player.name:'CHRISTMAS ICONS · '+player.name;
 return player&&r.kind==='player'&&!r.label.includes(player.name)?r.label+' · '+player.name:r.label;
}
export function postcardRewards(gift:WishGift,players:WishPlayer[]){
 // Aggregate identical, authoritative reward lines only, never different resolved item IDs.
 const lines=new Map<string,{name:string;amount:number}>();
 for(const r of gift.rewards){
  if(!Number.isSafeInteger(r.amount)||r.amount<=0)continue;
  const name=postcardRewardName(r,players);const key=JSON.stringify([r.kind,r.itemId,r.playerId,r.collection,name]);
  const existing=lines.get(key);lines.set(key,{name,amount:(existing?.amount??0)+r.amount});
 }
 return Array.from(lines.values());
}
const rank:Record<WishGift['category'],number>={icons:5,collection:4,jackpot:3,gold:2,miracle:1};
const levels={premium:'Premium',elite:'Elite',jackpot:'Jackpot'};
export function giftHighlight(gift:WishGift,players:WishPlayer[]){
 const player=gift.playerId?players.find(p=>p.id===gift.playerId):undefined;
 if(gift.category==='icons'&&player)return player.name;
 if(gift.category==='collection'&&gift.collection)return gift.collection.toUpperCase();
 if(gift.category==='jackpot'&&gift.level)return 'CHRISTMAS '+levels[gift.level].toUpperCase();
 if(gift.category==='gold'){
  const points=gift.rewards.filter(r=>r.kind==='points').reduce((n,r)=>n+r.amount,0);
  if(points>0)return points.toLocaleString('ru-RU')+' очков';
 }
 return WISH_CATEGORIES[gift.category].name;
}
export function postcardProjection(view:WishView){
 const gifts=confirmedWishGifts(view);
 if(!gifts.length)return null;
 const hero=[...gifts].sort((a,b)=>rank[b.category]-rank[a.category])[0]!;
 return {hero,gifts,nickname:view.profile.nickname,eventDate:'01.01.2027',heroLabel:giftHighlight(hero,view.players),demo:view.demo,
  groups:gifts.map(g=>({id:g.id,title:WISH_CATEGORIES[g.category].name,slot:g.slot,rows:postcardRewards(g,view.players)}))};
}
