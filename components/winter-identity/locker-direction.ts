/** Pure staging calculations: no reward selection, assets, or ownership data. */
export const LOCKER_TIMING = Object.freeze({ approach: 2400, unlocking: 2100, roulette: 6100, reveal: 1600 });
export const LOCKER_CATEGORIES = ['tokens', 'dice', 'trails', 'auras'] as const;
export type LockerCategory = (typeof LOCKER_CATEGORIES)[number];
export const LOCKER_STRIDE = 16;

/** Each cell is only a generic category. The final cell matches the already-confirmed result. */
export function lockerCategoryStrip(category: LockerCategory): readonly LockerCategory[] {
  const end = LOCKER_CATEGORIES.indexOf(category);
  return Array.from({ length: LOCKER_STRIDE + 5 }, (_, i) =>
    LOCKER_CATEGORIES[(end + i - LOCKER_STRIDE + 4 * (LOCKER_STRIDE + 1)) % 4]!);
}

/** A deterministic ease-in/ease-out trajectory with long deceleration and no overshoot. */
export function lockerRollPosition(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  const eased = 1 - (1 - p) ** 4 * (1 + 4 * p);
  return eased * LOCKER_STRIDE;
}
