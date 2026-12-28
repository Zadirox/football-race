import {describe,it,expect} from 'vitest';
import {WISH_OPEN_AT,WISH_CLOSE_AT,WISH_MIDNIGHT_AT} from '@/lib/secret-wish/model';
import {wishMapStage} from '@/lib/secret-wish/map-state';
import {christmasIdentityAssets} from '@/lib/secret-wish/identity';
import geometry from '@/public/art/map/environment/chapter-02/chapter-02-geometry-v2.json';
import secretConfig from '@/public/art/map/easter-eggs/config.json';
import catalog from '@/lib/secret-wish/demo-catalog.json';
import master from '@/data/club-cards.master.json';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
describe('ART-12 native surface and original catalogue',()=>{
 it('map stages from authoritative phase/letters/opened gifts',()=>{
  expect(wishMapStage(WISH_OPEN_AT-1,0,false,0)).toBe('closed');
  expect(wishMapStage(WISH_OPEN_AT,0,false,0)).toBe('writing');
  expect(wishMapStage(WISH_OPEN_AT,1,true,0)).toBe('one-sent');
  expect(wishMapStage(WISH_CLOSE_AT-1,2,true,0)).toBe('both-sent');
  expect(wishMapStage(WISH_CLOSE_AT,2,true,0)).toBe('waiting');
  expect(wishMapStage(WISH_MIDNIGHT_AT-1,2,true,0)).toBe('waiting');
  expect(wishMapStage(WISH_MIDNIGHT_AT,2,true,0)).toBe('midnight');
  expect(wishMapStage(WISH_MIDNIGHT_AT,2,true,1)).toBe('one-opened');
  expect(wishMapStage(WISH_MIDNIGHT_AT,2,true,2)).toBe('received');
  expect(wishMapStage(WISH_MIDNIGHT_AT,0,false,1)).toBe('received');
 });
 it('map placement clears original cells and secrets',()=>{
  const dist=(x:number,y:number)=>Math.hypot((x-.59)*geometry.worldWidth,(y-.78)*geometry.worldHeight);
  expect(Math.min(...geometry.points.map(p=>dist(p.x,p.y)))).toBeGreaterThan(220);
  expect(Math.min(...secretConfig.eggs.map(p=>dist(p.u,p.v)))).toBeGreaterThan(420);
 });
 it('allowlisted identity paths exist and unsafe keys rejected',()=>{
  expect(christmasIdentityAssets('../bad')).toBeNull();
  for(const id of ['divinity','singularity','rebirth']){const a=christmasIdentityAssets(id)!;for(const p of [a.aura,a.frame,a.background,a.emblem])expect(existsSync(join(process.cwd(),'public',p))).toBe(true);}
 });
 it('all 491 original catalogue templates match exact roster metadata and local assets',()=>{
  expect(catalog).toHaveLength(master.players.length);expect(new Set(catalog.map(p=>p.id)).size).toBe(catalog.length);
  const source=new Map(master.players.map(p=>[`${p.clubSlug}:${p.playerSlug}`,p]));
  for(const p of catalog){const s=source.get(p.id)!;expect([p.name,p.club,p.rating,p.rarity,p.position,p.roleGroup,p.portrait]).toEqual([s.playerName,s.clubNameRu,s.overall,s.rarity,s.mainPos,s.roleGroup,`/${s.photoPath}`]);expect(existsSync(join(process.cwd(),'public',p.portrait))).toBe(true);}
 });
});
