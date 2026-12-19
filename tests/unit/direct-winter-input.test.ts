import { describe, expect, it, vi } from 'vitest';
import { createMagicInput } from '@/components/winter-eggs/trial-adapters/magic-input';
import { createGrinchInput, type GrinchAnswer, type GrinchData } from '@/components/winter-eggs/trial-adapters/grinch-input';
import { createSnowmanInput, type SnowmanArena, type SnowmanData } from '@/components/winter-eggs/trial-adapters/snowman-input';
import type { MagicSnapshot } from '@/components/winter-eggs/trial-adapters/protocol';
import type { MagicAction } from '@/lib/repo/trials/magic';
import { SNOWMAN_THROW_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { advanceSnowmanState, createSnowmanState, type SnowmanAction } from '@/lib/repo/trials/snowman';

const deferred = <T,>() => {
  let resolve!: (value: T) => void, reject!: () => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };

function magic() {
  let now = 100;
  const initial = { phase: 'input' as const, round: 0, ringLength: 4, position: 0, shown: 4,
    deadlineAt: 5000, gapMs: 300, glyphMs: 1200, runes: [] };
  const commands: (MagicAction | undefined)[] = [], responses: ReturnType<typeof deferred<MagicSnapshot>>[] = [];
  const show = vi.fn(), apply = vi.fn(), notice = vi.fn();
  const channel = createMagicInput({ attemptId: 'magic', initial, now: () => now, stamp: () => now, show, apply, notice,
    write(action) { commands.push(action); const task = deferred<MagicSnapshot>(); responses.push(task); return task.promise; } });
  return { channel, show, apply, notice, commands, responses, initial,
    time: (value: number) => { now = value; }, state: (position: number) => ({ attemptId: 'magic',
      serverTime: now, trial: { ...initial, position } } as MagicSnapshot) };
}

describe('Magic same-ring input', () => {
  it('shows all fast intents before the first reply and writes only the next confirmed position', async () => {
    const t = magic();
    [1, 0, 3, 5].forEach(t.channel.send);
    t.channel.send(2);
    expect(t.show).toHaveBeenLastCalledWith([1, 0, 3, 5]);
    expect(t.commands).toEqual([{ position: 0, round: 0, rune: 1 }]);
    for (let i = 0; i < 3; i++) { t.responses[i]!.resolve(t.state(i + 1)); await settle(); }
    expect(t.commands.map(command => command?.position)).toEqual([0, 1, 2, 3]);
    expect(t.commands.map(command => command?.rune)).toEqual([1, 0, 3, 5]);
  });

  it('keeps new input entered during an unchanged read', async () => {
    const t = magic();
    t.channel.refresh();
    t.channel.send(4);
    expect(t.show).toHaveBeenLastCalledWith([4]);
    t.responses[0]!.resolve(t.state(0)); await settle();
    expect(t.commands).toEqual([undefined, { position: 0, round: 0, rune: 4 }]);
  });

  it('never retransmits a possibly committed rune or the dependent input on connection loss', async () => {
    const t = magic();
    t.channel.send(2); t.channel.send(4);
    t.responses[0]!.reject(); await settle();
    expect(t.commands).toEqual([{ position: 0, round: 0, rune: 2 }, undefined]);
    t.responses[1]!.resolve(t.state(1)); await settle();
    expect(t.notice.mock.calls.flat()).toEqual(['lost', 'recovered']);
    expect(t.show).toHaveBeenLastCalledWith([]);
  });

  it('sends a read, not the queued input, at the same deadline', async () => {
    const t = magic();
    t.channel.send(2); t.channel.send(4);
    t.time(5000);
    t.responses[0]!.resolve(t.state(1)); await settle();
    expect(t.commands).toEqual([{ position: 0, round: 0, rune: 2 }, undefined]);
  });

  it('does not send the remaining ring input on hide or after remount', async () => {
    const t = magic();
    t.channel.send(2); t.channel.send(4);
    t.channel.setHidden(true);
    t.responses[0]!.resolve(t.state(1)); await settle();
    expect(t.commands).toEqual([{ position: 0, round: 0, rune: 2 }]);
    t.channel.setHidden(false);
    expect(t.commands[1]).toBeUndefined();
    t.channel.dispose();
    t.responses[1]!.resolve(t.state(1)); await settle();
    expect(t.apply).toHaveBeenCalledTimes(1);
  });
});

function grinch() {
  const question = (index: number, serverTime: number): GrinchData & { attemptId: string } => ({
    attemptId: 'grinch', serverTime, trial: { phase: 'recall', deadlineAt: 10000, question: { index, text: '?', options: ['A', 'B'] } },
  });
  const commands: (GrinchAnswer | undefined)[] = [], responses: ReturnType<typeof deferred<GrinchData>>[] = [];
  const show = vi.fn(), apply = vi.fn(), notice = vi.fn();
  const channel = createGrinchInput({ initial: question(0, 10), now: () => 100, show, apply, notice,
    call(action) { commands.push(action); const task = deferred<GrinchData>(); responses.push(task); return task.promise; } });
  return { channel, commands, responses, question, show, apply, notice };
}
describe('Grinch irreversible answer', () => {
  it('shows exactly one pending answer even before a rerender and never accepts an old question', async () => {
    const t = grinch();
    void t.channel.send({ index: 0, value: 'A' });
    void t.channel.send({ index: 0, value: 'B' });
    expect(t.show).toHaveBeenLastCalledWith({ index: 0, value: 'A' });
    t.responses[0]!.resolve(t.question(1, 20)); await settle();
    void t.channel.send({ index: 0, value: 'B' });
    expect(t.commands).toEqual([{ index: 0, value: 'A' }]);
  });

  it('cannot rewind a committed question with an out-of-order edge read', async () => {
    const t = grinch();
    t.channel.refresh(); void t.channel.send({ index: 0, value: 'A' });
    t.responses[1]!.resolve(t.question(1, 20)); await settle();
    t.responses[0]!.resolve(t.question(0, 15)); await settle();
    expect(t.apply.mock.calls.flat()).toEqual([t.question(1,20)]);
  });

  it('after lost reply reads once and does not issue the answer again', async () => {
    const t = grinch();
    void t.channel.send({ index: 0, value: 'B' });
    t.responses[0]!.reject(); await settle();
    expect(t.commands).toEqual([{ index: 0, value: 'B' }, undefined]);
    t.responses[1]!.resolve(t.question(1, 30)); await settle();
    expect(t.notice.mock.calls.flat()).toEqual(['clear', 'lost', 'recovered']);
  });
});

function snowman() {
  let now = 0;
  const state: SnowmanArena = { phase: 'arena', deadlineAt: 35000, readyAt: 0, nextAction: 0, lane: 1,
    hits: 0, required: 24, strikes: 0, maxStrikes: 3, warning: null, flash: null, targets: [
      { id: 1, key: 1, x: 16, y: 50, tone: 1, endsAt: 2200, inFlight: false },
      { id: 2, key: 2, x: 38, y: 50, tone: 2, endsAt: 2450, inFlight: false },
    ] };
  const view = (trial: Partial<SnowmanArena> = {}) => ({ attemptId: 'snow', serverTime: now, trial: { ...state, ...trial } });
  const writes: (SnowmanAction | undefined)[] = [], responses: ReturnType<typeof deferred<SnowmanData>>[] = [];
  const show = vi.fn(), apply = vi.fn(), notice = vi.fn(), launch = vi.fn(), wait = vi.fn(() => () => {});
  const channel = createSnowmanInput({ initial: view(), now: () => now, show, apply, notice, wait, launch,
    call(action) { writes.push(action); const task = deferred<SnowmanData>(); responses.push(task); return task.promise; } });
  return { channel, state, view, writes, show, apply, notice, responses, wait, launch, time: (v: number) => { now = v; } };
}
describe('Snowman lane and throw intents', () => {
  it('keeps current lane and pending shot painted under a slow poll, replaces only adjacent lane intents', async () => {
    const t = snowman();
    t.channel.refresh();
    t.channel.send({ type: 'move', lane: 0 });
    t.channel.send({ type: 'move', lane: 2 });
    t.channel.send({ type: 'throw', id: 1 });
    t.channel.send({ type: 'move', lane: 0 });
    expect(t.show).toHaveBeenLastCalledWith({ lane: 0, readyAt: SNOWMAN_THROW_COOLDOWN_MS, targets: [1] });
    expect(t.apply).not.toHaveBeenCalled();
    expect(t.launch).toHaveBeenCalledExactlyOnceWith({ id: 1, x: 16, y: 50, lane: 2, at: 0 });
    t.responses[0]!.resolve(t.view()); await settle();
    t.responses[1]!.resolve(t.view({ lane: 2, nextAction: 1 })); await settle();
    t.responses[2]!.resolve(t.view({ lane: 2, nextAction: 2, readyAt: 200 })); await settle();
    expect(t.writes).toEqual([undefined, { type: 'move', lane: 2, sequence: 0 },
      { type: 'throw', id: 1, sequence: 1 }, { type: 'move', lane: 0, sequence: 2 }]);
  });

  it('rejects duplicate throws and does not send a disappeared target', async () => {
    const t = snowman();
    t.channel.refresh();
    t.channel.send({ type: 'throw', id: 1 });
    t.channel.send({ type: 'throw', id: 1 });
    expect(t.launch).toHaveBeenCalledTimes(1);
    t.time(2300);
    t.responses[0]!.resolve(t.view({ targets: [t.state.targets[1]!] })); await settle();
    expect(t.notice).toHaveBeenLastCalledWith('expired');
    expect(t.writes).toEqual([undefined]);
  });

  it('does not replay a throw after a lost response, even if it had already counted', async () => {
    const t = snowman();
    t.channel.send({ type: 'throw', id: 1 });
    t.channel.send({ type: 'move', lane: 0 });
    t.responses[0]!.reject(); await settle();
    t.responses[1]!.resolve(t.view({ nextAction: 1, hits: 1 })); await settle();
    expect(t.writes).toEqual([{ type: 'throw', id: 1, sequence: 0 }, undefined]);
    expect(t.apply.mock.calls[0]?.[0].trial.hits).toBe(1);
  });

  it('applies the same cooldown to feedback as the real server rule', () => {
    const state = createSnowmanState('immutable-qa');
    const target = state.targets[0]!;
    expect(advanceSnowmanState(state, target.begins, { type: 'throw', id: target.id, sequence: 0 })).toBe(true);
    expect(state.readyAt - target.begins).toBe(SNOWMAN_THROW_COOLDOWN_MS);
  });
});
