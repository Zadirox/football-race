import { describe, expect, it } from 'vitest';
import { LOCKER_CATEGORIES, LOCKER_STRIDE, LOCKER_TIMING, lockerCategoryStrip, lockerRollPosition } from '@/components/winter-identity/locker-direction';

describe('Captain Locker reward staging only', () => {
  it('ends on the already confirmed category, without exposing catalogue ids or item identities', () => {
    for (const received of LOCKER_CATEGORIES) {
      const strip = lockerCategoryStrip(received);
      expect(strip[LOCKER_STRIDE]).toEqual(received);
      expect(strip).toEqual(lockerCategoryStrip(received));
      expect(strip.every(category => LOCKER_CATEGORIES.includes(category))).toBe(true);
    }
  });
  it('moves smoothly forward without overrun and decelerates near the result', () => {
    const samples = Array.from({ length: 101 }, (_, i) => lockerRollPosition(i / 100));
    expect(samples.every((v, i) => i === 0 || v >= samples[i - 1]!)).toBe(true);
    expect(lockerRollPosition(-1)).toEqual(0);
    expect(lockerRollPosition(2)).toEqual(LOCKER_STRIDE);
    expect(samples[99]! - samples[98]!).toBeLessThan(samples[55]! - samples[54]!);
  });
  it('keeps the complete unskipped presentation inside the approved duration', () => {
    const ms = Object.values(LOCKER_TIMING).reduce((a, b) => a + b, 0);
    expect(ms).toBeGreaterThanOrEqual(10_000);
    expect(ms).toBeLessThanOrEqual(15_000);
  });
});
