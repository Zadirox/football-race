export type GrinchResult = { won: boolean; reason: string; score: string; at: number };
export type GrinchCard = { id: string; color: string };
export type GrinchQuestion = { text: string; answer: string; options: string[] };
export type GrinchState = {
  phase: 'study' | 'recall' | 'done';
  board: GrinchCard[];
  questions: GrinchQuestion[];
  focus: string[];
  index: number;
  correct: number;
  deadline: number | null;
  answerTime: number;
  recallTimes?: number[];
  result: GrinchResult | null;
};
export type GrinchAction = { type: 'answer'; index: number; value: string } | { type: 'tick' };

export function seeded(seed: string): () => number;
export function start(
  rng: () => number,
  settings: { time: number; study: number; answer: number; expanded?: boolean },
): GrinchState;
export function step(state: GrinchState, action: GrinchAction, elapsedMs: number): boolean;
