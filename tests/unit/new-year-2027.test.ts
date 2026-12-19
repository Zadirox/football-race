import { describe, expect, it } from 'vitest';
import { isWithinCurfewWindow, isWithinHolidayWindow, mskDateString } from '@/lib/repo/new-year-2027';

describe('New Year 2027 campaign windows (MSK)', () => {
  it('curfew battle window includes 2026-12-31 00:00 MSK and 2027-01-02 23:59:59 MSK', () => {
    expect(isWithinCurfewWindow(new Date('2026-12-30T20:59:59Z'))).toBe(false); // 2026-12-30 23:59:59 MSK
    expect(isWithinCurfewWindow(new Date('2026-12-30T21:00:00Z'))).toBe(true);  // 2026-12-31 00:00:00 MSK
    expect(isWithinCurfewWindow(new Date('2027-01-02T20:59:59Z'))).toBe(true);  // 2027-01-02 23:59:59 MSK
    expect(isWithinCurfewWindow(new Date('2027-01-02T21:00:00Z'))).toBe(false); // 2027-01-03 00:00:00 MSK
  });

  it('holiday week window includes 2027-01-01 00:00 MSK and 2027-01-10 23:59:59 MSK', () => {
    expect(isWithinHolidayWindow(new Date('2026-12-31T20:59:59Z'))).toBe(false); // 2026-12-31 23:59:59 MSK
    expect(isWithinHolidayWindow(new Date('2026-12-31T21:00:00Z'))).toBe(true);  // 2027-01-01 00:00:00 MSK
    expect(isWithinHolidayWindow(new Date('2027-01-10T20:59:59Z'))).toBe(true);  // 2027-01-10 23:59:59 MSK
    expect(isWithinHolidayWindow(new Date('2027-01-10T21:00:00Z'))).toBe(false); // 2027-01-11 00:00:00 MSK
  });

  it('formats MSK calendar date (not UTC date)', () => {
    expect(mskDateString(new Date('2026-12-31T21:30:00Z'))).toBe('2027-01-01');
    expect(mskDateString(new Date('2026-12-31T20:59:59Z'))).toBe('2026-12-31');
  });
});
