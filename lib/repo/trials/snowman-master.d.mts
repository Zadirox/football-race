export type SnowmanTarget = { id: number; x: number; y: number; spawnAt: number; expiresAt: number; tone: number };
export type SnowmanAttack = { id: number; warnAt: number; throwAt: number; impactAt: number; x: number; y: number };

export type SnowmanState = {
  phase: 'arena' | 'done';
  duration: number;
  required: number;
  maxStrikes: number;
  deadline: number | null;
  targets: SnowmanTarget[];
  attacks: SnowmanAttack[];
  hits: number;
  hitIds: number[];
  interceptedIds: number[];
  missedAttackIds: number[];
  strikes: number;
  lastTime: number;
  throwCount: number;
  interceptCount: number;
  missCount: number;
  result: { at: number; won: boolean; reason: string; score: string } | null;
  finishTrigger?: 'time' | 'strikes';
};

export type SnowmanInput = { type: 'hit'; id: number } | { type: 'intercept'; id: number } | { type: 'tick' };

export const SNOWMAN_CONFIG: {
  durationMs: number;
  requiredHits: number;
  maxStrikes: number;
  targetMaxActive: number;
  targetLifetimeMs: [number, number];
  enemyWarnMs: [number, number];
  enemyFlightMs: [number, number];
  enemyPauseAfterResolveMs: [number, number];
  firstEnemyWarnAtMs: [number, number];
  targetXMin: number;
  targetXMax: number;
  targetYMin: number;
  targetYMax: number;
};

export function start(rng: () => number, settings: { round: number; hits: number; strikes: number; precision?: boolean }): SnowmanState;
export function step(state: SnowmanState, action: SnowmanInput | undefined, elapsedMs: number): boolean;
export function review(state: SnowmanState, context?: unknown): {
  version: number;
  game: 'snowman';
  kind: 'snowman';
  summary: string;
  stats: { label: string; value: string | number }[];
  rows: { title: string; status: 'ok' | 'wrong'; explanation: string }[];
} | null;
