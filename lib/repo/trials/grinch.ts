import { seeded, start, step, type GrinchAction, type GrinchState } from './grinch-master.mjs';

const GRINCH_SETTINGS = { time: 1, study: 14_400, answer: 15_000, expanded: true };
export const GRINCH_MAX_PLAY_MS = 63_000 // Старое окно остаётся допустимым при восстановлении попытки.;

export function createGrinchState(seed: string): GrinchState {
  return start(seeded(seed + ':grinch'), GRINCH_SETTINGS);
}

export function advanceGrinchState(state: GrinchState, elapsedMs: number, action?: GrinchAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const changed = step(state, { type: 'tick' }, elapsedMs);
  if (!action || state.result) return changed;
  return step(state, action, elapsedMs) || changed;
}

/** No phase includes the private seed or the answer key. */
export function viewGrinchState(state: GrinchState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  if (state.result) return { phase: 'done' as const, result: state.result };
  const deadlineAt = playAt + (state.deadline ?? 0);
  if (state.phase === 'study') {
    return { phase: 'study' as const, board: state.board, focus: state.focus, deadlineAt };
  }
  const question = state.questions[state.index]!;
  return {
    phase: 'recall' as const,
    question: { index: state.index, text: question.text, options: question.options },
    deadlineAt,
  };
}
