import { describe, expect, it } from 'vitest';
import { parsePublicRewardDetails, publicRewardText, rewardDetailArt } from '../../components/winter-chests/reward-public-details';

describe('public reward detail boundary',()=>{
 it('ignores absent, empty and unknown-version projections',()=>{
  for(const payload of [null,{},[],{version:2,guaranteed:[{text:'Фишка'}]},{version:1,possible:[]}])
   expect(parsePublicRewardDetails(payload)).toBeUndefined();
 });
 it('keeps possible and guaranteed separate and resolves tiered art locally',()=>{
  const parsed=parsePublicRewardDetails({version:1,
   guaranteed:[{text:'Закрытый пак',quantity:1,imageKey:'pack.promotion'}],
   possible:[{text:'Редкий предмет',rarity:'rare',quantity:{min:1,max:4}}],
  })!;
  expect(parsed.guaranteed?.[0]?.quantity).toBe(1);
  expect(parsed.possible?.[0]?.quantity).toEqual({min:1,max:4});
  expect(parsed.possible?.[0]?.rarity).toBe('rare');
  expect(rewardDetailArt('pack.promotion','legend')).toBe('/assets/packs/legend-pack.png');
  expect(rewardDetailArt('pack.promotion','master')).toBe('/assets/packs/master-pack.png');
 });
 it('cannot render raw markup, links, odds or unsolicited metadata',()=>{
  expect(publicRewardText('Добыча: 50%')).toBeUndefined();
  expect(publicRewardText('Сайт https://example.com')).toBeUndefined();
  expect(publicRewardText('а'.repeat(241))).toBeUndefined();
  expect(parsePublicRewardDetails({version:1,private:[{text:'Скрыто'}],guaranteed:[
   {text:'<img> Картинка'},{text:'Тактика',imageKey:'https://example.com/x.png',rarity:'constructor',quantity:{min:4,max:1},weight:100,playerName:'Скрыто'},
   {text:'Закрытый пак',imageKey:'__proto__',quantity:-1},{text:'Возможно',quantity:Infinity},
  ]})).toEqual({guaranteed:[
   {text:'Тактика',quantity:undefined,imageKey:undefined,rarity:undefined},
   {text:'Закрытый пак',quantity:undefined,imageKey:undefined,rarity:undefined},
   {text:'Возможно',quantity:undefined,imageKey:undefined,rarity:undefined},
  ]});
 });
 it('bounds sections without inventing entries or taking an external image',()=>{
  const parsed=parsePublicRewardDetails({version:1,guaranteed:Array.from({length:20},(_,i)=>({text:`Кубик ${i+1}`,imageKey:'dice.gold'}))})!;
  expect(parsed.guaranteed?.length).toBe(16);
  expect(rewardDetailArt(parsed.guaranteed![0]!.imageKey!,'professional')).toBe('/art/reward/details/dice-gold.webp');
 });
});

it('accepts OpenCode v1 ranges and mapped art, without inferring a lower limit',()=>{
 expect(parsePublicRewardDetails({version:'triumph-reward-details-v1',family:'scout_draft',level:4,
  possible:[{text:'Досье игроков клубов',imageKey:'scout/club',quantityMax:5},
   {text:'Другой вариант',imageKey:'cosmetic/frame',quantityMin:1,quantityMax:3,rarity:'legend'},
   {text:'Пример',rarity:'common',imageKey:'rule/internal-not-allowed'},
  ]})).toEqual({possible:[
   {text:'Досье игроков клубов',imageKey:'scout.dossier',quantity:{max:5},rarity:undefined},
   {text:'Другой вариант',imageKey:'cosmetic.trail',quantity:{min:1,max:3},rarity:'legendary'},
   {text:'Пример',imageKey:undefined,quantity:undefined,rarity:'common'},
  ]});
});
