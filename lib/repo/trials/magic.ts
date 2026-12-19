import { seeded } from './grinch-master.mjs';
import { MAGIC_LENGTHS, RUNES, start, step, type MagicState } from './magic-master.mjs';

const SETTINGS = { time: 1, visible: 1200, gap: 300, prepare: 2000, answerBase: 5000, answerPerSymbol: 3000 };
export const MAGIC_MAX_PLAY_MS = MAGIC_LENGTHS.reduce((total, length) =>
  total + SETTINGS.prepare + length * (SETTINGS.visible + SETTINGS.gap + SETTINGS.answerPerSymbol) + SETTINGS.answerBase, 0,
);

export type MagicAction = { round: number; position: number; rune: number };

export function createMagicState(seed: string): MagicState {
  return start(seeded(seed + ':magic'), SETTINGS);
}

export function advanceMagicState(state: MagicState, elapsedMs: number, action?: MagicAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const advanced = step(state, { type: 'tick' }, elapsedMs);
  if (!action || state.phase !== 'input' || state.round !== action.round || state.entered !== action.position) return advanced;
  return step(state, { type: 'rune', index: action.rune }, elapsedMs) || advanced;
}

export function viewMagicState(state: MagicState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  if (state.result) return { phase: 'done' as const, result: state.result };
  const common = {
    round: state.round,
    ringLength: MAGIC_LENGTHS[state.round],
    deadlineAt: playAt + (state.deadline ?? 0),
    // Display metadata only: upcoming symbols stay on the server.
    shown: state.shown,
    glyphMs: state.durations.glyph,
    gapMs: state.durations.gap,
  };
  if (state.phase === 'show') {
    const index = state.rings[state.round]?.[state.shown];
    return { ...common, phase: 'show' as const, rune: index === undefined ? undefined : RUNES[index] };
  }
  if (state.phase === 'input') {
    return { ...common, phase: 'input' as const, position: state.entered, runes: RUNES };
  }
  return { ...common, phase: state.phase === 'gap' ? 'gap' as const : 'prepare' as const };
}
