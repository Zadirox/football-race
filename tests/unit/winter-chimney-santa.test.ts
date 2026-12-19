import { expect, test } from 'vitest';
import { santaLayouts, solveSanta } from '@/lib/repo/trials/chimney-santa-master.mjs';
import { advanceChimneyState, createChimneyState, viewChimneyState } from '@/lib/repo/trials/chimney-santa';

test('all 23 authored chimney layouts have a legal path out', () => {
  const layouts = santaLayouts();
  expect(layouts).toHaveLength(23);
  for (const { parts, pos } of layouts) {
    const solution = solveSanta(parts, pos);
    expect(solution?.distance).toBeGreaterThan(1);
    expect(solution?.moves.at(-1)?.piece).toBe(0);
  }
  const signatures = new Set(Array.from({ length: 256 }, (_, seed) => createChimneyState(String(seed)).layout));
  expect(signatures.size).toBe(23);
});

test('Chimney rejects a blocked exit, reverses a move once, and seals at the deadline', () => {
  const state = createChimneyState('collision-test');
  expect(viewChimneyState(state, 3000, 0)).toEqual({ phase: 'countdown', playAt: 3000 });
  expect(advanceChimneyState(state, 1, { type: 'move', piece: 0, delta: -state.pos[0]!, sequence: 0 })).toBe(false);
  const move = solveSanta(state.parts, state.pos)!.moves[0]!;
  expect(advanceChimneyState(state, 10, { type: 'move', ...move, sequence: 0 })).toBe(true);
  expect(advanceChimneyState(state, 20, { type: 'undo', sequence: 1 })).toBe(true);
  expect(advanceChimneyState(state, 25, { type: 'undo', sequence: 1 })).toBe(false);
  expect(state.pos).toEqual(state.initialPos);
  expect(state.undos).toBe(1);
  expect(advanceChimneyState(state, 120_000, { type: 'move', ...move, sequence: 2 })).toBe(true);
  expect(viewChimneyState(state, 0, 120_000)).toMatchObject({
    phase: 'done', result: { at: 120_000, won: false }, review: { game: 'chimneySanta' },
  });
});
