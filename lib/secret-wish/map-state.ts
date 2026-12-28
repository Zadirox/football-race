import { wishPhase, type WishView } from './model';
export type WishMapStage = 'closed'|'writing'|'one-sent'|'both-sent'|'waiting'|'midnight'|'one-opened'|'received';
export function wishMapStage(now:number,sentCount:number,hasOwn:boolean,openedCount:number):WishMapStage{
 const phase=wishPhase(now);
 if(phase==='closed')return 'closed';
 if(phase==='waiting')return 'waiting';
 if(phase==='writing')return sentCount>=2?'both-sent':sentCount===1?'one-sent':'writing';
 return openedCount>=(hasOwn?2:1)?'received':openedCount>0?'one-opened':'midnight';
}
export function wishViewMapStage(view:WishView):WishMapStage{return wishMapStage(view.now,Number(!!view.letters.own?.submitted)+Number(!!view.letters.other?.submitted),!!view.letters.own?.submitted,view.gifts.filter(g=>g.opened).length);}
