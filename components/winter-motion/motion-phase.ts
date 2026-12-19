export type MovePhase = 'idle' | 'prepare' | 'ride' | 'settle' | 'finish';

/** Decorative phases, never a request to move, retry a roll or award anything. */
export function contactPhase(previousWalking: boolean, walking: boolean): MovePhase {
  if (walking && !previousWalking) return 'prepare';
  if (!walking && previousWalking) return 'settle';
  return walking ? 'ride' : 'idle';
}
