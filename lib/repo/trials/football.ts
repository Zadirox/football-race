import { footballSpec } from './football-master.mjs';

export type FootballTrialId = 'fan' | 'manholeUltra';
export type FootballAction =
  | { type: 'tick' }
  | { type: 'pick'; round: number; id: string }
  | { type: 'order'; round: number; id: string }
  | { type: 'pair'; round: number; row: number; id: string }
  | { type: 'undo'; round: number }
  | { type: 'submit'; round: number };

type FootballQuestion = Record<string, unknown> & { kind?: string; correct?: unknown; source?: unknown };
type FootballState = {
  trial: FootballTrialId;
  phase: 'brief' | 'question' | 'review' | 'done';
  index: number;
  timing: { choose: number; order: number; match: number; brief: number; review: number };
  required: number;
  deadline: number;
  questionAt: number | null;
  questions: FootballQuestion[];
  right: number;
  outcomes: boolean[];
  order: string[];
  pairs: string[];
  last: unknown;
  result: { won: boolean; reason: string; score: string; at: number; timedOut?: boolean } | null;
};

const CONFIG = {
  fan: { time: 1, round: 15000, brief: 2400, rounds: 5, required: 4 },
  manholeUltra: { time: 1, round: 15000, brief: 2400, order: 20000, match: 25000, rounds: 5, required: 5 },
} as const;

export const FOOTBALL_MAX_PLAY_MS: Record<FootballTrialId, number> = {
  fan: 5_000 + 5 * (15_000 + 1_200) + 2_000,
  manholeUltra: 5_000 + 5 * (25_000 + 1_200) + 2_000,
};

function spec(id: FootballTrialId) {
  return footballSpec(id) as {
    start: (rng: () => number, cfg: Record<string, number>) => FootballState;
    step: (state: FootballState, action: FootballAction, t: number) => boolean;
    review: (state: FootballState) => unknown;
    present: (state: FootballState) => boolean;
  };
}

export function createFootballState(id: FootballTrialId, seed: string): FootballState {
  let x = 2166136261;
  for (const c of seed) { x = Math.imul(x ^ c.codePointAt(0)!, 16777619) >>> 0; }
  const rng = () => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return spec(id).start(rng, { ...CONFIG[id] });
}

export function advanceFootballState(id: FootballTrialId, state: FootballState, elapsedMs: number, action?: FootballAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const changed = spec(id).step(state, { type: 'tick' }, elapsedMs);
  const acted = action && action.type !== 'tick' && !state.result
    && (!('round' in action) || action.round === state.index)
    ? spec(id).step(state, action, elapsedMs) : false;
  // Persist the question issued in this response, not rounds traversed while
  // catching up on a stalled or disconnected client.
  return spec(id).present(state) || acted || changed;
}

function redactQuestion(q: FootballQuestion, reveal: boolean): FootballQuestion {
  if (reveal) return q;
  const { correct: _correct, source: _source, ...rest } = q;
  return rest;
}

export function viewFootballState(id: FootballTrialId, state: FootballState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  const time = Math.max(0, now - playAt);
  const terminal = state.phase === 'done' || !!state.result;
  const viewState: FootballState = {
    ...state,
    // Round feedback uses last.ok/last.given, never the answer key.
    questions: state.questions.map(q => redactQuestion(q, terminal)),
    last: state.last,
    result: state.result,
  };
  return {
    phase: state.result ? 'done' as const : state.phase,
    deadlineAt: playAt + (state.deadline ?? 0),
    time,
    state: viewState,
    ...(state.result ? { result: state.result, review: spec(id).review(state) } : {}),
  };
}
