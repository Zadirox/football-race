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

test('Snowman 047.5 shootout keeps deterministic schedule and gives enough target margin', () => {
  for (let i=0;i<64;i++) {
    const settings = { round: 40_000, hits: 20, strikes: 3 };
    const current = startSnowman(seeded(String(i)), settings as any);
    expect(current.targets.length).toBeGreaterThanOrEqual(28);
    expect(current.required).toBe(20);
    expect(current.duration).toBe(40_000);
    for (const a of current.attacks as any[]) {
      expect(a.warnAt).toBeGreaterThanOrEqual(3000);
      expect(a.impactAt - a.throwAt).toBeGreaterThanOrEqual(2000);
      expect(a.impactAt - a.throwAt).toBeLessThanOrEqual(2500);
    }
  }
});
