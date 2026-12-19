import { describe, expect, test } from 'vitest';
import { advanceSnowmanState, createSnowmanState, viewSnowmanState } from '@/lib/repo/trials/snowman';

describe('Snowman Master rules', () => {
  test('generates rotating layouts with enough reachable targets', () => {
    const signatures = new Set<string>();
    for (let seed = 0; seed < 128; seed++) {
      const state = createSnowmanState(String(seed));
      expect(state.targets).toHaveLength(36);
      expect(state.duration).toBe(35_000);
      expect(state.required).toBe(24);
      expect(state.maxStrikes).toBe(3);
      signatures.add(state.targets.map((target) => target.begins).join(','));
      for (let wave = 0; wave < 9; wave++) {
        const targets = state.targets.slice(wave * 4, wave * 4 + 4);
        expect(targets.map((target) => target.key)).toEqual([1, 2, 3, 4]);
        expect(Math.max(...targets.map((target) => target.begins)) + 3 * 155 + 225)
          .toBeLessThan(Math.min(...targets.map((target) => target.ends)));
      }
    }
    expect(signatures.size).toBe(128);
  });

  test('counts in-flight hits once and shares active targets only', () => {
    const state = createSnowmanState('in-flight');
    const target = state.targets[0]!;
    expect(viewSnowmanState(state, 3000, 0)).toEqual({ phase: 'countdown', playAt: 3000 });
    advanceSnowmanState(state, target.begins, { type: 'throw', id: target.id, sequence: 0 });
    advanceSnowmanState(state, target.begins + 170, { type: 'throw', id: target.id, sequence: 0 });
    expect(state.nextAction).toBe(1);
    expect(state.hits).toBe(0);
    expect(viewSnowmanState(state, 3000, 3000 + target.begins + 170)).toMatchObject({ impact: null, hits: 0 });
    advanceSnowmanState(state, target.begins + 225);
    expect(state.hits).toBe(1);
    expect(state.throwCount).toBe(1);
    const view = viewSnowmanState(state, 3000, 3000 + target.begins + 225);
    expect(view).toMatchObject({ phase: 'arena', hits: 1,
      impact: { id: target.id, x: target.x, y: target.y, at: 3000 + target.begins + 225 } });
    expect(JSON.stringify(view)).not.toMatch(/"(attacks|seed|hitIds|begins)"/);
  });

  test('finalizes a missed round at the third strike even when the player was disconnected', () => {
    const state = createSnowmanState('strikes');
    const first = state.attacks[0]!;
    expect(viewSnowmanState(state, 0, first.warn - 1)).toMatchObject({ warning: null, strikes: 0 });
    advanceSnowmanState(state, first.warn);
    expect(viewSnowmanState(state, 0, first.warn)).toMatchObject({
      warning: { lane: 1, startsAt: first.warn, impactAt: first.at, source: first.source }, strikes: 0,
    });
    advanceSnowmanState(state, 35_000);
    expect(state.result).toMatchObject({ won: false, at: state.attacks[2]?.at });
    const view = viewSnowmanState(state, 0, 35_000);
    expect(view).toMatchObject({ phase: 'done', review: { game: 'snowman' } });
  });
});
