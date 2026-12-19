import { default as warehouse, createShift, advanceWarehouse } from './passenger-master.mjs';

export type PassengerAction =
  | { type: 'place'; item: number; to: number | 'defect' | 'return' }
  | { type: 'ship'; order: number };

export type PassengerState = {
  result: { won: boolean; reason: string; score: string; at: number } | null;
  [key: string]: unknown;
};

export const PASSENGER_MAX_PLAY_MS = 130_000;

export function createPassengerState(seed: string): PassengerState {
  let x = 2166136261;
  for (const c of seed) { x = Math.imul(x ^ c.codePointAt(0)!, 16777619) >>> 0; }
  const rng = () => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const starter = (warehouse as any).start ?? createShift;
  return starter(rng, { round: 120000, time: 1 }) as PassengerState;
}

export function advancePassengerState(state: PassengerState, elapsedMs: number, action?: PassengerAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const step = (warehouse as any).step ?? advanceWarehouse;
  const ticked = step(state, { type: 'tick' }, elapsedMs) === true;
  if (!action || state.result) return ticked;
  if (action.type === 'place' && Number.isFinite(action.item) && (action.to === 'defect' || action.to === 'return' || Number.isFinite(action.to as number))) {
    return step(state, { type: 'place', item: action.item, to: action.to }, elapsedMs) === true || ticked;
  }
  if (action.type === 'ship' && Number.isFinite(action.order)) {
    return step(state, { type: 'ship', order: action.order }, elapsedMs) === true || ticked;
  }
  return ticked;
}

export function viewPassengerState(state: PassengerState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  const time = Math.max(0, now - playAt);
  const phase = state.result ? 'done' : 'play';
  return {
    phase: phase as 'play' | 'done',
    deadlineAt: playAt + Number((state as any).deadline ?? 120000),
    time,
    state,
    ...(state.result ? { result: state.result, review: (warehouse as any).review(state) } : {}),
  };
}
