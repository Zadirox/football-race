type Target = {
  id: number;
  key: number;
  begins: number;
  ends: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  phase: number;
  speed: number;
  tone: number;
  motion: number;
};

type Attack = { warn: number; at: number; source: number };
type Warning = Attack & { target: number };
type Shot = { at: number; arrival: number; x: number; y: number; lane: number; id: number; done: boolean };

export type SnowmanState = {
  phase: 'arena' | 'done';
  duration: number;
  required: number;
  maxStrikes: number;
  deadline: number | null;
  targets: Target[];
  attacks: Attack[];
  hits: number;
  hitIds: number[];
  strikes: number;
  lane: number;
  attackIndex: number;
  warning: Warning | null;
  readyAt: number;
  shots: Shot[];
  throwCount: number;
  missCount: number;
  impact: (Shot & { at: number }) | null;
  flash: { kind: 'strike' | 'evaded'; at: number; target: number } | null;
  lastTime: number;
  result: { at: number; won: boolean; reason: string; score: string } | null;
  finishTrigger?: 'time' | 'strikes';
};

export type SnowmanInput = { type: 'move'; lane: number } | { type: 'throw'; id: number | null };

export function start(rng: () => number, settings: { round: number; hits: number; strikes: number; precision?: boolean }): SnowmanState;
export function step(state: SnowmanState, action: SnowmanInput | { type: 'tick' }, elapsedMs: number): boolean;
export function review(state: SnowmanState): {
  version: 1;
  game: 'snowman';
  kind: 'snowman';
  summary: string;
  stats: { label: string; value: string | number }[];
  rows: { title: string; status: 'ok' | 'wrong'; explanation: string }[];
} | null;
