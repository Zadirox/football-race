import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { buildRatings } from '@/lib/game/scoring';
import { buildRatingsDemo } from '../../app/(game)/ratings/rating-demo';

const rows=buildRatings(Array.from({length:6},(_,i)=>({profileId:`p${i}`,nickname:`Игрок ${i}`,position:12-i,points:50-i,answered:80,correct:40,avatarUrl:null})));
describe('ART-9: демонстрационная адаптация рейтингов',()=>{
  it('использует оригинальный каталог, четыре редкости и реальные локальные изображения',()=>{
    const result=buildRatingsDemo(rows,'p0');
    expect(new Set(result.own.map(c=>c.rarity)).size).toBe(4);
    expect(result.own.every(c=>c.photoUrl && existsSync(`public${c.photoUrl}`))).toBe(true);
    expect(result.collector.find(r=>r.profileId==='p0')?.uniqueOwned).toBe(result.own.length);
  });
  it('воспроизводит разрешённые формулы и маркирует калибровку',()=>{
    const result=buildRatingsDemo(rows,'p0');
    for(const manager of result.manager){
      expect(manager.managerScore).toBe(manager.sumFinalizedMultipliers/(2*manager.finalizedSlots)*100);
      expect(manager.preliminary).toBe(manager.calibration);
    }
    for(const collector of result.collector){
      expect(collector.collectorScore).toBe(collector.uniqueOwned/collector.uniqueCatalog*100);
    }
    expect(result.manager.some(r=>r.calibration)).toBe(true);
  });
  it('не подставляет чужую коллекцию при отсутствии текущего участника',()=>{
    expect(buildRatingsDemo(rows,null).own).toEqual([]);
    expect(buildRatingsDemo(rows,'unknown').own).toEqual([]);
  });
  it('не изменяет серверные исходные строки',()=>{
    const previous=structuredClone(rows);
    buildRatingsDemo(rows,'p0');
    expect(rows).toEqual(previous);
  });
});
