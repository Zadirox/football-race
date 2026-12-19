import { seeded } from './grinch-master.mjs';
import { review, start, step, type ChimneyInput, type ChimneyState } from './chimney-santa-master.mjs';

const SETTINGS = { round: 120_000, advancedRate: 0.45 };
export const CHIMNEY_MAX_PLAY_MS = SETTINGS.round;

type AttemptState = ChimneyState & { nextAction: number };
export type ChimneyAction = ChimneyInput & { sequence: number };

export function createChimneyState(seed: string): AttemptState {
  return { ...start(seeded(seed + ':chimneySanta'), SETTINGS), nextAction: 0 };
}

export function advanceChimneyState(state: AttemptState, elapsedMs: number, action?: ChimneyAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const advanced = step(state, { type: 'tick' }, elapsedMs);
  if (!action || state.result || action.sequence !== state.nextAction) return advanced;
  if (!step(state, action, elapsedMs)) return advanced;
  state.nextAction++;
  return true;
}

export function viewChimneyState(state: AttemptState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  if (state.result) return { phase: 'done' as const, result: state.result, review: review(state) };
  return {
    phase: 'board' as const,
    deadlineAt: playAt + state.deadline,
    parts: state.parts,
    positions: state.pos,
    selected: state.selected,
    moves: state.moves,
    undos: state.undos,
    canUndo: state.history.length > 0,
    nextAction: state.nextAction,
  };
}
