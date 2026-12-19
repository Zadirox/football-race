import { describe, expect, it, vi } from 'vitest';
import { createChimneyInput } from '@/components/winter-eggs/trial-adapters/chimney-input';
import type { ChimneySnapshot } from '@/components/winter-eggs/trial-adapters/protocol';

type Board = Extract<ChimneySnapshot['trial'], { phase: 'board' }>;
const initial: Board = {
  phase: 'board', deadlineAt: 120000, selected: 0, positions: [3, 1],
  parts: [{ type: 'santa', axis: 'V', fixed: 2, size: 2 }, { type: 'gift', axis: 'H', fixed: 1, size: 2 }],
  moves: 0, undos: 0, canUndo: false, nextAction: 0,
};

function setup(board = initial) {
  let time = 0;
  let resolve!: (value: ChimneySnapshot) => void;
  let reject!: () => void;
  const write = vi.fn(() => new Promise<ChimneySnapshot>((done, fail) => { resolve = done; reject = fail; }));
  const paint = vi.fn(), terminal = vi.fn(), failed = vi.fn();
  const controller = createChimneyInput({ initial: board, now: () => time, paint, write, terminal, failed });
  const reply = async (trial: ChimneySnapshot['trial']) => {
    resolve({ trial, attemptId: 'fixture', serverTime: time } as ChimneySnapshot);
    await Promise.resolve();
  };
  return { write, paint, terminal, failed, controller, reply, reject: () => reject(), setTime: (t: number) => { time = t; } };
}

describe('Santa local input queue', () => {
  it('does not erase a legal gesture or rebuild its DOM on a slow unchanged read', async () => {
    const { controller, paint, write, reply } = setup();
    controller.refresh();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    expect(paint.mock.calls.map(([frame]) => frame.pos)).toEqual([[3, 3]]);
    await reply(initial);
    expect(write.mock.calls).toEqual([[0, undefined], [0, { type: 'move', piece: 1, delta: 2 }]]);
    expect(paint.mock.calls.map(([frame]) => frame.pos)).toEqual([[3, 3]]);
  });

  it('paints two legal moves synchronously, writes them separately in order, never announces a local win', async () => {
    const { controller, paint, write, reply, terminal } = setup();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    controller.send({ type: 'move', piece: 0, delta: -3 });
    expect(paint.mock.calls.map(([frame]) => frame.pos)).toEqual([[3, 3], [0, 3]]);
    expect(write.mock.calls).toEqual([[0, { type: 'move', piece: 1, delta: 2 }]]);
    expect(terminal).not.toHaveBeenCalled();
    await reply({ ...initial, positions: [3, 3], selected: 1, canUndo: true, moves: 1, nextAction: 1 });
    expect(write).toHaveBeenNthCalledWith(2, 1, { type: 'move', piece: 0, delta: -3 });
    expect(paint).toHaveBeenCalledTimes(2);
    expect(terminal).not.toHaveBeenCalled();
    await reply({ phase: 'done', result: { at: 100, won: true, score: '', reason: '' }, review: null });
    expect(terminal).toHaveBeenCalledOnce();
  });

  it('reconciles an unaccepted sequence and drops later dependent commands', async () => {
    const { controller, paint, write, reply } = setup();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    controller.send({ type: 'move', piece: 0, delta: -3 });
    await reply(initial);
    expect(paint.mock.lastCall?.[0].pos).toEqual(initial.positions);
    expect(write).toHaveBeenCalledOnce();
  });

  it('collisions send nothing and a transport failure cannot resend uncertain commands', async () => {
    const { controller, paint, write, reject, failed } = setup();
    controller.send({ type: 'move', piece: 0, delta: -3 });
    expect(write).not.toHaveBeenCalled();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    reject();
    await Promise.resolve();
    controller.refresh();
    controller.send({ type: 'undo' });
    expect(write).toHaveBeenCalledOnce();
    expect(paint.mock.lastCall?.[0].pos).toEqual(initial.positions);
    expect(failed).toHaveBeenCalledOnce();
  });

  it('discards unsent expired actions, querying only the server for expiry', async () => {
    const { controller, write, reply, setTime } = setup();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    controller.send({ type: 'move', piece: 0, delta: -3 });
    setTime(initial.deadlineAt);
    await reply({ ...initial, positions: [3, 3], selected: 1, canUndo: true, moves: 1, nextAction: 1 });
    expect(write).toHaveBeenNthCalledWith(2, 1, undefined);
  });

  it('does not rewind on an older reply or send dependent moves', async () => {
    const { controller, write, paint, reply, failed } = setup({ ...initial, nextAction: 2 });
    controller.send({ type: 'move', piece: 1, delta: 2 });
    controller.send({ type: 'move', piece: 0, delta: -3 });
    await reply({ ...initial, positions: [3, 3], nextAction: 1 });
    expect(paint.mock.lastCall?.[0].pos).toEqual(initial.positions);
    expect(failed).toHaveBeenCalledOnce();
    expect(write).toHaveBeenCalledOnce();
  });

  it('reconciles a duplicate acknowledgement without replay', async () => {
    const { controller, write, reply, paint } = setup();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    controller.send({ type: 'move', piece: 0, delta: -3 });
    const accepted = { ...initial, positions: [3, 3], selected: 1, canUndo: true, moves: 1, nextAction: 1 };
    await reply(accepted);
    await reply(accepted);
    expect(paint.mock.lastCall?.[0].pos).toEqual(accepted.positions);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('ignores late completion after the dialog closes', async () => {
    const { controller, reply, terminal, failed } = setup();
    controller.send({ type: 'move', piece: 1, delta: 2 });
    controller.dispose();
    await reply({ phase: 'done', result: { at: 100, won: true, score: '', reason: '' }, review: null });
    expect(terminal).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  it('asks the server to resolve a historical undo that was never published', async () => {
    const { controller, write, paint } = setup({ ...initial, canUndo: true, moves: 1, nextAction: 1 });
    controller.send({ type: 'undo' });
    controller.send({ type: 'move', piece: 1, delta: 2 });
    expect(write.mock.calls).toEqual([[1, { type: 'undo' }]]);
    expect(paint).not.toHaveBeenCalled();
  });
});
