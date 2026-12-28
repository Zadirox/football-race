import {describe,it,expect} from 'vitest';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {WINTER_ORDINARY_COSMETIC_CATALOG} from '@/lib/game/winter-cosmetic-catalog';
import {TACTICAL_ITEM_IDS} from '@/lib/game/tactical-inventory';
import {COSMETIC_REWARD_ASSETS,getCosmeticRewardAsset} from '@/components/art12/cosmetic-reward-assets';

describe('ART-12.3 — точные предметы JACKPOT',()=>{
 it('привязаны только все реальные обычные косметические и тактические предметы',()=>{
  const ids=[...WINTER_ORDINARY_COSMETIC_CATALOG.map(x=>x.id),...TACTICAL_ITEM_IDS].sort();
  expect(COSMETIC_REWARD_ASSETS.map(x=>x.id).sort()).toEqual(ids);
  expect(new Set(COSMETIC_REWARD_ASSETS.map(x=>x.poster)).size).toBe(28);
  expect(getCosmeticRewardAsset('christmas-thief')).toBeUndefined();
  expect(getCosmeticRewardAsset('../../private')).toBeUndefined();
 });
 it('каждому предмету соответствует собственный сохранённый постер, GLB или VFX renderer key',()=>{
  for(const a of COSMETIC_REWARD_ASSETS){
   expect(existsSync(join(process.cwd(),'public',a.poster)),a.poster).toBe(true);
   if(a.kind==='model')expect(existsSync(join(process.cwd(),'public',a.url)),a.url).toBe(true);
   else expect(a.id).toBe(a.family.slice(0,-1)+'-'+a.effect);
  }
  expect(COSMETIC_REWARD_ASSETS.filter(x=>x.kind==='model')).toHaveLength(16);
  expect(COSMETIC_REWARD_ASSETS.filter(x=>x.kind==='effect')).toHaveLength(12);
 });
});
