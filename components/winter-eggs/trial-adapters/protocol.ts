import type { beginChimneyTrialAction, beginMagicTrialAction } from '@/lib/actions/winter-trials';
import type { ChimneyAction } from '@/lib/repo/trials/chimney-santa';
import type { MagicAction } from '@/lib/repo/trials/magic';

export type TrialId = 'magic' | 'chimneySanta' | 'gift' | 'fan' | 'passenger' | 'manholeUltra';
type Data<T extends (...args: never[]) => Promise<unknown>> = Extract<Awaited<ReturnType<T>>, { ok: true }>['data' & keyof Extract<Awaited<ReturnType<T>>, { ok: true }>];
export type MagicSnapshot = Data<typeof beginMagicTrialAction>;
export type ChimneySnapshot = Data<typeof beginChimneyTrialAction>;
export type Snapshot = MagicSnapshot | ChimneySnapshot;
type MagicPaint = Extract<MagicSnapshot['trial'], { phase: 'show' | 'input' | 'prepare' | 'gap' }>;
type ChimneyPaint = Extract<ChimneySnapshot['trial'], { phase: 'board' }>;
export type AttemptCommand = { id: 'magic'; action: MagicAction } | { id: 'chimneySanta'; action: ChimneyAction };
export type MasterInput = { type: 'rune'; index: number } | { type: 'move'; piece: number; delta: number } | { type: 'select'; piece: number } | { type: 'undo' };
export const magicSlugs = ['frost', 'comet', 'prism', 'tide', 'moon', 'ember'] as const;
const ringLengths = [4, 6, 8] as const;
type Slide = { piece: number; delta: number };
const inside = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

export function makeAttemptCommand(trial: Snapshot['trial'], input: MasterInput): AttemptCommand | null {
  if (trial.phase === 'input' && input.type === 'rune' && inside(input.index, 0, 5)) {
    return { id: 'magic', action: { round: trial.round, position: trial.position, rune: input.index } };
  }
  if (trial.phase === 'board') {
    const sequence = trial.nextAction;
    if (input.type === 'undo' && trial.canUndo) return { id: 'chimneySanta', action: { type: 'undo', sequence } };
    if (input.type === 'select' && inside(input.piece, 0, trial.parts.length - 1)) {
      return { id: 'chimneySanta', action: { type: 'select', piece: input.piece, sequence } };
    }
    if (input.type === 'move' && inside(input.piece, 0, trial.parts.length - 1) && inside(input.delta, -4, 4) && input.delta !== 0) {
      return { id: 'chimneySanta', action: { type: 'move', piece: input.piece, delta: input.delta, sequence } };
    }
  }
  return null;
}

type MagicFrame = {
  rings: number[][]; round: number; shown: number; entered: number; completed: number; hits: number;
  phase: 'prepare' | 'show' | 'gap' | 'input'; deadline: number; durations: { glyph: number; gap: number }; result: null;
  pending?: readonly number[];
};

/** Adapts the redacted projection only. Unknown slots remain -1 and are
 * never sent to the game engine. A show frame is the only source of a rune. */
export function magicFrame(trial: MagicPaint, acceptedRune: number | null, pending: readonly number[] = []): MagicFrame | null {
  const len = ringLengths[trial.round];
  if (!len || trial.ringLength !== len || !inside(trial.shown, 0, len) || trial.glyphMs <= 0 || trial.gapMs <= 0) return null;
  const rings = ringLengths.map(length => Array<number>(length).fill(-1));
  const ring = rings[trial.round]!;
  const entered = trial.phase === 'input' ? trial.position : 0;
  if (trial.phase === 'show') {
    const index = magicSlugs.findIndex(slug => slug === trial.rune?.slug);
    if (index < 0 || trial.shown >= len) return null;
    ring[trial.shown] = index;
  }
  if (acceptedRune !== null && trial.phase === 'input' && entered > 0) ring[entered - 1] = acceptedRune;
  if (acceptedRune !== null && trial.phase === 'prepare' && trial.round > 0) {
    const previous = rings[trial.round - 1]!;
    previous[previous.length - 1] = acceptedRune;
  }
  return {
    rings, round: trial.round, shown: trial.shown, entered, completed: trial.round,
    hits: ringLengths.slice(0, trial.round).reduce<number>((sum, size) => sum + size, 0) + entered,
    phase: trial.phase, deadline: trial.deadlineAt, durations: { glyph: trial.glyphMs, gap: trial.gapMs }, result: null,
    ...(trial.phase === 'input' && pending.length ? { pending: pending.slice(0, len - entered) } : {}),
  };
}

export function chimneyFrame(trial: ChimneyPaint, previous?: ChimneyPaint) {
  let slide: Slide | null = null;
  if (previous && trial.nextAction > previous.nextAction) {
    const changed = trial.positions.flatMap((position, piece) => position === previous.positions[piece] ? [] : [piece]);
    if (changed.length === 1) {
      const piece = changed[0]!;
      const position = trial.positions[piece];
      const prior = previous.positions[piece];
      if (position !== undefined && prior !== undefined) slide = { piece, delta: position - prior };
    }
  }
  return {
    parts: trial.parts, pos: trial.positions, selected: trial.selected, moves: trial.moves, undos: trial.undos,
    history: trial.canUndo ? [true] : [], slide, deadline: trial.deadlineAt, result: null,
  };
}

export function deadlineFor(trial: Snapshot['trial']): number | undefined {
  if (trial.phase === 'countdown') return trial.playAt;
  if ('deadlineAt' in trial) return trial.deadlineAt;
  return undefined;
}

export function isServerWin(trial: Snapshot['trial']): boolean {
  return trial.phase === 'done' && trial.result.won === true;
}
