import { describe, expect, it } from 'vitest';
import { createMagicState, advanceMagicState, viewMagicState } from '@/lib/repo/trials/magic';
import { createChimneyState, viewChimneyState } from '@/lib/repo/trials/chimney-santa';
import { chimneyFrame, deadlineFor, isServerWin, magicFrame, makeAttemptCommand } from '@/components/winter-eggs/trial-adapters/protocol';

describe('Master live trial display bridge', () => {
  it('adapts only the currently shown Magic rune; hides all seed and future sequence data', () => {
    const state = createMagicState('unit-display');
    expect(advanceMagicState(state, 3500)).toBe(true);
    const exposed = viewMagicState(state, 5000, 8500);
    if (exposed.phase !== 'show') throw new Error('Expected the second glyph');
    expect(exposed).toMatchObject({ shown: 1, glyphMs: 1200, gapMs: 300, ringLength: 4, round: 0 });
    expect(exposed).not.toHaveProperty('rings');
    expect(exposed).not.toHaveProperty('seed');
    const paint = magicFrame(exposed, null)!;
    expect(paint.rings).toEqual([[-1, state.rings[0]![1], -1, -1], Array(6).fill(-1), Array(8).fill(-1)]);
    expect(makeAttemptCommand(exposed, { type: 'rune', index: 1 })).toBeNull();
    expect(deadlineFor(exposed)).toBe(9700);
    expect(isServerWin(exposed)).toBe(false);
  });

  it('binds only the live Magic input position and never takes it from an event', () => {
    const state = createMagicState('unit-input');
    advanceMagicState(state, 8000);
    const input = viewMagicState(state, 100, 8100);
    if (input.phase !== 'input') throw new Error('Expected input');
    expect(makeAttemptCommand(input, { type: 'rune', index: 5 })).toEqual({ id: 'magic', action: { round: 0, position: 0, rune: 5 } });
    expect(makeAttemptCommand(input, { type: 'rune', index: 6 })).toBeNull();
    expect(makeAttemptCommand(input, { type: 'move', piece: 1, delta: 2 })).toBeNull();
    expect(magicFrame(input, null)?.rings.flat().every((n) => n === -1)).toBe(true);
  });

  it('derives Chimney animation from a confirmed state transition, not client optimism', () => {
    const state = createChimneyState('unit-board');
    const board = viewChimneyState(state, 1000, 1100);
    if (board.phase !== 'board') throw new Error('Expected board');
    expect(chimneyFrame(board).slide).toBeNull();
    expect(makeAttemptCommand(board, { type: 'undo' })).toBeNull();
    expect(makeAttemptCommand(board, { type: 'move', piece: 1, delta: 1 })).toEqual({ id: 'chimneySanta', action: { type: 'move', piece: 1, delta: 1, sequence: 0 } });
    expect(makeAttemptCommand(board, { type: 'move', piece: 1, delta: 5 })).toBeNull();
    expect(makeAttemptCommand(board, { type: 'rune', index: 3 })).toBeNull();
    const [head, ...tail] = board.positions;
    if (head === undefined) throw new Error('Expected Santa');
    const updated = { ...board, nextAction: 1, canUndo: true, positions: [head - 1, ...tail] };
    expect(chimneyFrame(updated, board).slide).toEqual({ piece: 0, delta: -1 });
    expect(makeAttemptCommand(updated, { type: 'undo' })).toEqual({ id: 'chimneySanta', action: { type: 'undo', sequence: 1 } });
    expect(isServerWin(updated)).toBe(false);
  });
});
