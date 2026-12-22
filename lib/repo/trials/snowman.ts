import { seeded } from './grinch-master.mjs';
import { review, start, step, SNOWMAN_CONFIG } from './snowman-master.mjs';

export { SNOWMAN_CONFIG };

const SETTINGS = { round: SNOWMAN_CONFIG.durationMs, hits: SNOWMAN_CONFIG.requiredHits, strikes: SNOWMAN_CONFIG.maxStrikes };
export const SNOWMAN_MAX_PLAY_MS = SETTINGS.round;

export type SnowmanAction = { type: 'hit'; id: number } | { type: 'intercept'; id: number };

export type SnowmanTarget = { id: number; x: number; y: number; spawnAt: number; expiresAt: number; tone: number };
export type SnowmanAttack = { id: number; warnAt: number; throwAt: number; impactAt: number; x: number; y: number };
export type SnowmanResult = { won: boolean; reason: string; score: string; at: number };

export type SnowmanState = any;
export type AttemptState = any;

export function isLegacySnowmanState(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Record<string, unknown>;
  return 'lane' in s || 'attackIndex' in s || 'shots' in s || ('warning' in s && !!s.warning && typeof (s.warning as any).target !== 'undefined' && !('attacks' in s && Array.isArray(s.attacks) && ((s.attacks[0] == null) || ('warnAt' in ((s.attacks as any)[0] as any)))));
}

export function createSnowmanState(seed: string): AttemptState {
  return start(seeded(seed + ':snowman'), SETTINGS) as AttemptState;
}

export function advanceSnowmanState(state: AttemptState, elapsedMs: number, action?: SnowmanAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const advanced = step(state, undefined, elapsedMs);
  if (!action || state.result) return advanced;
  const acted = step(state, action, elapsedMs);
  return Boolean(advanced || acted);
}

export function viewSnowmanState(state: AttemptState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  if (state.result) return { phase: 'done' as const, result: state.result, review: review(state) };
  const time = Math.max(state.lastTime, Math.min(state.duration, now - playAt));

  const targets = (state.targets as SnowmanTarget[])
    .filter((target: SnowmanTarget) => target.spawnAt <= time && time < target.expiresAt && !state.hitIds.includes(target.id))
    .map((target: SnowmanTarget) => ({ id: target.id, x: target.x, y: target.y, spawnAt: playAt + target.spawnAt, expiresAt: playAt + target.expiresAt, tone: target.tone }));

  const activeAttack = (state.attacks as SnowmanAttack[]).find((attack: SnowmanAttack) => {
    const unresolved = !state.interceptedIds.includes(attack.id) && !state.missedAttackIds.includes(attack.id);
    if (unresolved) return time < attack.impactAt && time >= attack.warnAt - 0;
    return time >= attack.throwAt && time < attack.impactAt + 700;
  }) ?? null;
  const nextAttack = !activeAttack ? ((state.attacks as SnowmanAttack[]).find((attack: SnowmanAttack) => attack.warnAt > time && isUnresolvedId(state, attack.id)) ?? null) : null;
  const enemySource = activeAttack ?? nextAttack;

  const enemy = enemySource ? {
    id: enemySource.id,
    warnAt: playAt + enemySource.warnAt,
    throwAt: playAt + enemySource.throwAt,
    impactAt: playAt + enemySource.impactAt,
    x: enemySource.x,
    y: enemySource.y,
    intercepted: state.interceptedIds.includes(enemySource.id),
    missed: state.missedAttackIds.includes(enemySource.id),
  } : null;

  return {
    phase: 'arena' as const,
    deadlineAt: playAt + state.duration,
    hits: state.hits,
    required: state.required,
    strikes: state.strikes,
    maxStrikes: state.maxStrikes,
    targets,
    enemy,
    schedule: {
      targets: (state.targets as SnowmanTarget[]).map((t: SnowmanTarget) => ({ id: t.id, x: t.x, y: t.y, spawnAt: playAt + t.spawnAt, expiresAt: playAt + t.expiresAt, tone: t.tone })),
      attacks: (state.attacks as SnowmanAttack[]).map((a: SnowmanAttack) => ({ id: a.id, warnAt: playAt + a.warnAt, throwAt: playAt + a.throwAt, impactAt: playAt + a.impactAt, x: a.x, y: a.y })),
      hitIds: state.hitIds as number[],
      interceptedIds: state.interceptedIds as number[],
      missedAttackIds: state.missedAttackIds as number[],
    },
  };
}

function isUnresolvedId(state: any, id: number) {
  return !state.interceptedIds.includes(id) && !state.missedAttackIds.includes(id);
}
