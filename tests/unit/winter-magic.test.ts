import { describe, expect, it } from 'vitest';
import { advanceMagicState, createMagicState, MAGIC_MAX_PLAY_MS, viewMagicState } from '@/lib/repo/trials/magic';

describe('Master rules for City Heart', () => {
  it('uses three reproducible rings with lengths 4, 6, 8 and no consecutive duplicate', () => {
    for (let i = 0; i < 128; i++) {
      const seed = 'city-heart-fixture-' + i;
      const task = createMagicState(seed);
      expect(task).toEqual(createMagicState(seed));
      expect(task.rings.map((ring) => ring.length)).toEqual([4, 6, 8]);
      for (const ring of task.rings) {
        expect(ring.every((rune, i) => rune >= 0 && rune < 6 && (i === 0 || rune !== ring[i - 1]))).toBe(true);
      }
    }
  });

  it('shows only the current clue and verifies a sequence against the server clock', () => {
    const state = createMagicState('city-heart-play');
    expect(viewMagicState(state, 3000, 1000)).toEqual({ phase: 'countdown', playAt: 3000 });
    advanceMagicState(state, 2000);
    const shown = viewMagicState(state, 3000, 5000);
    expect(shown.phase).toBe('show');
    expect(shown).toHaveProperty('rune');
    expect(shown).not.toHaveProperty('rings');

    let at = 0;
    for (const [round, ring] of state.rings.entries()) {
      at += 2000 + ring.length * 1500;
      for (const [position, rune] of ring.entries()) {
        expect(advanceMagicState(state, at, { round, position, rune })).toBe(true);
        expect(advanceMagicState(state, at, { round, position, rune })).toBe(false);
      }
    }
    expect(state.result).toMatchObject({ won: true, score: '3 из 3 колец · 18 из 18 рун' });
  });

  it('rejects the first wrong rune and resolves missed deadlines on reconnect', () => {
    const wrong = createMagicState('city-heart-wrong');
    advanceMagicState(wrong, 8000, { round: 0, position: 0, rune: (wrong.rings[0]![0]! + 1) % 6 });
    expect(wrong.result?.won).toBe(false);
    const timeout = createMagicState('city-heart-timeout');
    advanceMagicState(timeout, MAGIC_MAX_PLAY_MS + 1);
    expect(timeout.result).toMatchObject({ won: false, at: 25_000 });
  });
});
