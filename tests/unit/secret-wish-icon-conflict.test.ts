import {describe,it,expect} from 'vitest';
import {buildIconChoicePolicy,planUniqueIconBonusRows} from '@/lib/secret-wish/icon-conflict';
import {formWishGift,sealedGift} from '@/lib/secret-wish/domain';
import type {WishGift,WishLetter,WishPlayer,WishSlot} from '@/lib/secret-wish/model';
const players:WishPlayer[]=['a','b','c','d','e','f','g','h'].map((id,i)=>({id,name:id,club:i<4?'Club A':'Club B',position:'ST',rating:i<4?90:80,rarity:i<4?'legend':'epic'}));
const identity={a:'p1',b:'p2',c:'p3',d:'p4',e:'p5',f:'p6',g:'p7',h:'p8',oldA:'p1'};
const own:WishLetter={category:'icons',playerId:'a',text:'QA',submitted:true};
const profile={id:'qa',nickname:'QA',ownedPlayerIds:['oldA']};
function args(slot:WishSlot,prior?:WishGift,other=own){const policy=buildIconChoicePolicy({slot,own,incoming:other,players,ownedIds:profile.ownedPlayerIds,prior,identities:identity});return {id:slot,slot,letter:slot==='own'?own:other,players,profile,prior,iconPolicy:policy,random:()=>0};}
describe('ART12 optional duplicate policy, domain contract',()=>{
 it.each([['own','incoming'],['incoming','own']] as WishSlot[][])('preserves own in either order (%s first)',(first,second)=>{
  const a=args(first!);const firstPlan=formWishGift({...a,selection:first==='incoming'?{playerId:'b'}:undefined});
  firstPlan.rewards.push(...planUniqueIconBonusRows({mainId:firstPlan.playerId!,policy:a.iconPolicy,players,identities:identity,randomIndex:n=>n-1}));
  const b=args(second!,firstPlan);const secondPlan=formWishGift({...b,selection:second==='incoming'?{playerId:'b'}:undefined});
  const main=[firstPlan,secondPlan].find(g=>g.slot==='own');expect(main?.playerId).toBe('a');expect(main?.alreadyOwned).toBe(true);
  expect([firstPlan,secondPlan].find(g=>g.slot==='incoming')?.playerId).toBe('b');
  secondPlan.rewards.push(...planUniqueIconBonusRows({mainId:secondPlan.playerId!,policy:b.iconPolicy,players,identities:identity,randomIndex:n=>n-1}));
  const ids=[...firstPlan.rewards,...secondPlan.rewards].map(r=>r.playerId);expect(ids).toHaveLength(6);expect(new Set(ids).size).toBe(6);
 });
 it('sealed projection contains allowed ids but no reward result; rejects cross-rarity and spoofed choice',()=>{const a=args('incoming');const sealed=sealedGift(a);expect(sealed).toMatchObject({needsPlayer:true,opened:false,rewards:[],eligiblePlayerIds:['b','c','d'],replacementRarity:'legend'});expect(()=>formWishGift({...a,selection:{playerId:'e'}})).toThrow();expect(()=>formWishGift({...a,selection:{playerId:'a'}})).toThrow();const committed=formWishGift({...a,selection:{playerId:'b'}});expect(committed).not.toHaveProperty('eligiblePlayerIds');expect(committed).not.toHaveProperty('selectionBlocked');expect(committed.playerId).toBe('b');});
 it('distinct legends are unchanged',()=>{expect(formWishGift(args('incoming',undefined,{...own,playerId:'d'})).playerId).toBe('d');});
 it('flag-off call retains legacy behavior',()=>{const a=args('incoming');const {iconPolicy,...old}=a;expect(formWishGift(old).playerId).toBe('a');});
 it('pending reservation is treated as consumed even if opened false',()=>{const plan=formWishGift({...args('own')});plan.opened=false;plan.rewards.push({kind:'player',label:'b',amount:1,playerId:'b'});const x=args('incoming',plan);expect(sealedGift(x).eligiblePlayerIds).toEqual(['c','d']);expect(()=>formWishGift({...x,selection:{playerId:'b'}})).toThrow();});
 it('leaves the incoming gift sealed when all same-rarity alternatives are owned',()=>{
  const x=args('incoming');
  const iconPolicy=buildIconChoicePolicy({slot:'incoming',own,incoming:own,players,ownedIds:['b','c','d'],identities:identity});
  expect(sealedGift({...x,iconPolicy})).toMatchObject({opened:false,needsPlayer:true,selectionBlocked:true,eligiblePlayerIds:[]});
  expect(()=>formWishGift({...x,iconPolicy,selection:{playerId:'e'}})).toThrow();
 });
});
