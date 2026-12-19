import { describe, expect, it } from 'vitest';
import { isLowTime, isModulePlayClock, nextMasterWarning, type WarningHistory } from '@/components/winter-eggs/trial-adapters/master-timer-warning';

describe('Master primary countdown warning', () => {
  it('distinguishes actionable module time from football review and next-round transitions', () => {
    for (const phase of ['question', 'play', 'pending']) expect(isModulePlayClock(phase)).toBe(true);
    for (const phase of ['brief', 'review', 'countdown', 'done', 'completed', 'cooldown', undefined]) {
      expect(isModulePlayClock(phase)).toBe(false);
    }
  });

  it('fires the exact one-shot and only the currently elapsed quiet second', () => {
    const history: WarningHistory = { seen: new Set() };
    expect(nextMasterWarning(history, 'first', 5001, true)).toBeUndefined();
    expect(nextMasterWarning(history, 'first', 5000, true)).toEqual(['time-low']);
    expect(nextMasterWarning(history, 'first', 4700, true)).toBeUndefined();
    expect(nextMasterWarning(history, 'first', 2800, true)).toEqual(['time-count', 3]);
    expect(nextMasterWarning(history, 'first', 2001, true)).toBeUndefined();
    expect(nextMasterWarning(history, 'first', 3640, true)).toBeUndefined();
    expect(nextMasterWarning(history, 'first', 50, true)).toEqual(['time-count', 1]);
    expect(nextMasterWarning(history, 'first', 0, true)).toBeUndefined();
    expect(isLowTime(undefined)).toBe(false);
    expect(isLowTime(NaN)).toBe(false);
    expect(isLowTime(15_001)).toBe(false);
    expect(isLowTime(15_000)).toBe(true);
    expect(isLowTime(5_001)).toBe(true);
    expect(isLowTime(0)).toBe(false);
  });

  it('ignores background frames and allows a distinct authoritative deadline', () => {
    const history: WarningHistory = { seen: new Set() };
    expect(nextMasterWarning(history, 'first', 4200, false)).toBeUndefined();
    expect(nextMasterWarning(history, 'first', 3200, true)).toEqual(['time-low']);
    expect(nextMasterWarning(history, 'second', 4600, true)).toEqual(['time-low']);
    expect(nextMasterWarning(history, 'first', 800, true)).toBeUndefined();
  });
});
