import { expect, test } from 'vitest';
import { seeded, start as startMemory, step as stepMemory } from '@/lib/repo/trials/grinch-master.mjs';
import { start as startSnowman } from '@/lib/repo/trials/snowman-master.mjs';
import { createGrinchState } from '@/lib/repo/trials/grinch';

test('new memory keeps all four columns addressable and recorded legacy attempts keep their timings', () => {
  const legacy = startMemory(seeded('legacy'), { study: 18_000, answer: 15_000, time: 1 });
  expect(legacy.board).toHaveLength(12);
  stepMemory(legacy, { type: 'tick' }, 62_999);
  expect(legacy.result).toBeNull();
  stepMemory(legacy, { type: 'tick' }, 63_000);
  expect(legacy.result?.at).toBe(63_000);
  const expanded = createGrinchState('current');
  expect(expanded.board).toHaveLength(16);
  expect(expanded.deadline).toBe(14_400);
  expect(expanded.recallTimes).toEqual([15_000, 13_500, 12_000]);
  stepMemory(expanded, { type: 'tick' }, 54_900);
  expect(expanded.result).toMatchObject({ at: 54_900, won: false });
});

test('Snowman introduces late precision without adding hidden variation or unsolvable waves', () => {
  for (let i=0;i<64;i++) {
    const settings = { round: 35_000, hits: 24, strikes: 3 };
    const previous = startSnowman(seeded(String(i)), settings);
    const current = startSnowman(seeded(String(i)), {...settings, precision: true});
    expect(current.targets.slice(0,12)).toEqual(previous.targets.slice(0,12));
    expect(current.targets[28]!.begins).toBe(previous.targets[28]!.begins);
    expect(current.targets[28]!.ends).toBeLessThan(previous.targets[28]!.ends);
    for(let w=0;w<9;w++){
      const group=current.targets.slice(w*4,w*4+4);
      expect(Math.min(...group.map(x=>x.ends))-Math.max(...group.map(x=>x.begins))).toBeGreaterThan(1_200);
    }
    expect(current.attacks.filter(a => a.warn>19_250).every(a=>a.at-a.warn>=1010&&a.at-a.warn<=1300)).toBe(true);
    expect(current.required).toBe(previous.required);
  }
});
