import { describe, expect, it } from 'vitest';
import { caseFinalPrizes, finalDicePrize } from '@/components/winter-promotions/reward-final-prize-view';

describe('F3 reward result art, read-only projection', () => {
 it('matches each shown actual dice type and count; does not substitute a different tier', () => {
  expect(finalDicePrize('silver',2)).toMatchObject({
   label:'Серебряный кубик',image:'/art/reward/details/dice-silver.webp',tone:'silver',count:2,
  });
  const result=caseFinalPrizes({contentResults:[
   {kind:'dice',tier:'gold',count:1},{kind:'dice',tier:'bronze',count:1},
   {kind:'ordinary_pack',packs:[
    {grantId:'p1',collection:'club',opened:false},
    {grantId:'p2',collection:'club',opened:false},
    {grantId:'p3',collection:'national',opened:false},
   ]},
  ]});
  expect(result?.prizes).toMatchObject([
   {tone:'gold',count:1},{tone:'bronze',count:1},
   {image:'/packs/club-pack.png',note:'Клубная коллекция',count:2},
   {image:'/packs/national-pack.png',note:'Коллекция сборных',count:1},
  ]);
 });

 it('keeps the selection-pending prize ungranted, then reads the actual closed award', () => {
  const box={contentResults:[{kind:'promotion_pack',level:2,pendingCollectionChoice:true}]};
  expect(caseFinalPrizes(box)).toBeNull();
  expect(caseFinalPrizes(box,true)?.prizes[0]).toMatchObject({
   label:'Закрытый пак повышения',note:'Осталось выбрать коллекцию',
   image:'/assets/packs/master-pack.png',
  });
  expect(caseFinalPrizes(box,true)?.prizes[0]).not.toHaveProperty('count');
  const embedded={grantId:'g1',opened:false,collection:'national',level:2,cards:1};
  expect(caseFinalPrizes({...box,embeddedPromotionPack:embedded})?.prizes).toMatchObject([
   {count:1,note:'Коллекция сборных · карт: 1'},
  ]);
  expect(caseFinalPrizes({...box,embeddedPromotionPack:{...embedded,opened:true}})).toBeNull();
 });

 it('shows valid empty results but rejects forged dice, repeated packs and untrusted art', () => {
  expect(caseFinalPrizes({outcome:'unlucky',contentResults:[]})).toMatchObject({prizes:[]});
  expect(caseFinalPrizes({contentResults:[]})).toBeNull();
  expect(caseFinalPrizes({contentResults:[{kind:'dice',tier:'__proto__',count:1}]})).toBeNull();
  expect(caseFinalPrizes({contentResults:[{kind:'dice',tier:'gold',count:Infinity}]})).toBeNull();
  const pack={grantId:'g1',collection:'club',opened:false,photo:'https://example.test/disallowed.png'};
  expect(caseFinalPrizes({contentResults:[{kind:'ordinary_pack',packs:[pack]}]})?.prizes[0]?.image).toBe('/packs/club-pack.png');
  expect(caseFinalPrizes({contentResults:[{kind:'ordinary_pack',packs:[pack,pack]}]})).toBeNull();
 });
});
