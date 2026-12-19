import { default as claw } from './gift-master.mjs';

export type GiftAction = { type: 'claw-drop'; x: number; z: number };

export type GiftState = {
  result: { won: boolean; reason: string; score: string; at: number; timedOut?: boolean } | null;
  [key: string]: unknown;
};

export const GIFT_MAX_PLAY_MS = 130_000; // 120s round + settle margin

export function createGiftState(seed: string): GiftState {
  let x = 2166136261;
  for (const c of seed) { x = Math.imul(x ^ c.codePointAt(0)!, 16777619) >>> 0; }
  const rng = () => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return (claw as any).start(rng, { round: 120000, time: 1, precision: true }) as GiftState;
}

export function advanceGiftState(state: GiftState, elapsedMs: number, action?: GiftAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  // Advance time/pending first.
  const ticked = (claw as any).step(state, { type: 'tick' }, elapsedMs) === true;
  if (!action || state.result) return ticked;
  if ((state as any).pending) return ticked;
  if (action.type === 'claw-drop' && Number.isFinite(action.x) && Number.isFinite(action.z)) {
    return (claw as any).step(state, { type: 'claw-drop', x: Number(action.x), z: Number(action.z) }, elapsedMs) === true || ticked;
  }
  return ticked;
}

export function viewGiftState(state: GiftState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  const time = Math.max(0, now - playAt);
  const phase = state.result ? 'done' : ((state as any).pending ? 'pending' : 'play');
  const settle = Number((state as any).pending?.settles);
  const deadline = Number((state as any).deadline ?? 120000);
  const next = Number.isFinite(settle) ? Math.min(deadline, settle) : deadline;
  return {
    phase: phase as 'play' | 'pending' | 'done',
    deadlineAt: playAt + next,
    time,
    state,
    ...(state.result ? { result: state.result, review: (claw as any).review(state, { status: state.result.won ? 'win' : state.result.timedOut ? 'timeout' : 'loss' }) } : {}),
  };
}
