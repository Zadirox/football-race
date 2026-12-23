import { describe, it, expect } from 'vitest';
import { digest, intervals, meaningful } from '../lib/bonus2/apply/stability';

describe('bonus2 stability', () => {
  it('intervals defaults to 360/1440 and validates', () => {
    const prevF = process.env.BONUS2_FIRST_MINUTES;
    const prevS = process.env.BONUS2_SECOND_MINUTES;
    delete process.env.BONUS2_FIRST_MINUTES;
    delete process.env.BONUS2_SECOND_MINUTES;
    expect(intervals()).toEqual({ first: 360, second: 1440 });
    process.env.BONUS2_FIRST_MINUTES = '0';
    expect(() => intervals()).toThrow();
    if (prevF === undefined) delete process.env.BONUS2_FIRST_MINUTES; else process.env.BONUS2_FIRST_MINUTES = prevF;
    if (prevS === undefined) delete process.env.BONUS2_SECOND_MINUTES; else process.env.BONUS2_SECOND_MINUTES = prevS;
  });

  it('digest is stable for same payload', () => {
    expect(digest({a:1,b:2})).toBe(digest({a:1,b:2}));
    expect(digest({a:1})).not.toBe(digest({a:2}));
  });

  it('meaningful returns null for NaN stats', () => {
    const base: any = { minutesPlayed: Number.NaN, goals: 1 };
    expect(meaningful(base, 'MID' as any)).toBeNull();
  });
});
