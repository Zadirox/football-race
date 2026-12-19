export const RUNES: { name: string; ink: string; slug: string }[];
export const MAGIC_LENGTHS: number[];
export type MagicState = {
  rings: number[][];
  round: number;
  shown: number;
  entered: number;
  reviewRings: { shown: number[]; answers: number[]; input: boolean }[];
  completed: number;
  hits: number;
  time: number;
  phase: 'prepare' | 'show' | 'gap' | 'input' | 'done';
  deadline: number | null;
  durations: { glyph: number; gap: number; prepare: number; input: number[] };
  result: { won: boolean; reason: string; score: string; at: number } | null;
};

export function start(
  rng: () => number,
  settings: { time: number; visible: number; gap: number; prepare: number; answerBase: number; answerPerSymbol: number },
): MagicState;
export function step(state: MagicState, action: { type: 'tick' } | { type: 'rune'; index: number }, elapsedMs: number): boolean;
