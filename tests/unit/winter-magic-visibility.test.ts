import { describe, expect, it } from 'vitest';
import { createMagicState, advanceMagicState, viewMagicState, MAGIC_MAX_PLAY_MS } from '@/lib/repo/trials/magic';
import { MAGIC_LENGTHS, start } from '@/lib/repo/trials/magic-master.mjs';

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

describe('HOTFIX 047.6.2 magic visibility invariants', () => {
  it('generates no adjacent duplicate symbols in any round (100 seeds)', () => {
    for (let n = 0; n < 100; n++) {
      const state = start(seeded(`seed-${n}:magic`), { time: 1, visible: 1200, gap: 300, prepare: 2000, answerBase: 5000, answerPerSymbol: 3000 });
      for (const ring of state.rings) {
        for (let i = 1; i < ring.length; i++) {
          expect(ring[i], `seed ${n} adjacent dup at ${i}`).not.toBe(ring[i - 1]);
        }
      }
      expect(state.rings.map((r: number[]) => r.length)).toEqual([...MAGIC_LENGTHS]);
    }
  });

  it('every show symbol is observable with edge+frequent polling (250ms) across 100 seeds', () => {
    for (let n = 0; n < 100; n++) {
      const seed = `vis-${n}:magic`;
      const state = createMagicState(seed);
      const playAt = 1_000_000;
      const seen = new Set<string>();
      let now = playAt - 1;
      for (let guard = 0; guard < 500000 && !state.result; guard++) {
        const elapsed = Math.max(0, now - playAt);
        const viewBefore = viewMagicState(state, playAt, now);
        const action = viewBefore.phase === 'input'
          ? { round: (viewBefore as any).round, position: (viewBefore as any).position, rune: (state as any).rings[(viewBefore as any).round][(viewBefore as any).position] }
          : undefined;
        advanceMagicState(state, elapsed, action);
        const view = viewMagicState(state, playAt, now);
        if (view.phase === 'show') {
          seen.add(`${view.round}:${view.shown}:${(view as any).rune?.slug ?? ''}`);
        }
        if (view.phase === 'done') break;
        if (view.phase === 'countdown') { now = playAt; continue; }
        if (view.phase === 'input') { now += 10; continue; } // answer quickly to reach all rounds
        const deadline = (view as any).deadlineAt;
        if (typeof deadline === 'number') {
          const nextPoll = now + 250;
          const nextEdge = deadline + 1;
          now = Math.min(nextPoll, nextEdge);
        } else {
          now += 250;
        }
      }
      const fresh = createMagicState(seed);
      for (let r = 0; r < fresh.rings.length; r++) {
        const ring = fresh.rings[r]!;
        for (let i = 0; i < ring.length; i++) {
          const found = [...seen].some((s) => s.startsWith(`${r}:${i}:`));
          expect(found, `seed ${seed} missing ${r}:${i}`).toBe(true);
        }
      }
      expect(seen.size).toBe(18);
    }
  });

  it('a single delayed poll can skip a reveal (documents the root cause)', () => {
    const seed = 'late-poll-demo:magic';
    const state = createMagicState(seed);
    const playAt = 0;
    advanceMagicState(state, 2000);
    const v1 = viewMagicState(state, playAt, 2000);
    expect(v1.phase).toBe('show');
    advanceMagicState(state, 2000 + 1200 + 300 + 1200 + 1);
    const vLate = viewMagicState(state, playAt, 2000 + 1200 + 300 + 1200 + 1);
    const missedIndex0 = !(vLate.phase === 'show' && (vLate as any).shown === 0);
    expect(missedIndex0).toBe(true);
  });

  it('schedule guard: MAX_PLAY_MS covers 3 rounds', () => {
    expect(MAGIC_MAX_PLAY_MS).toBeGreaterThan(60_000);
    expect(MAGIC_LENGTHS).toEqual([4, 6, 8]);
  });
});
