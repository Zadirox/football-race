import { describe, expect, it, vi } from 'vitest';
import { isDeferredWinterTrial } from '@/lib/game/winter-presentation-scope';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { createVisualPractice } from '@/app/winter-master-qa/practice-scope';

describe('winter visual QA gate', () => {
  it('disallows production, unexpected query IDs and non-loopback dependencies', () => {
    expect(winterPresentationEnabled({})).toBe(false);
    expect(winterPresentationEnabled({ FOOTBALLRACE_VISUAL_QA: '1', VERCEL_ENV: 'production' })).toBe(false);
    for (const address of ['https://football.example', 'postgres://operator@production.example/test', 'https://127.0.0.1.evil.example', 'not a URL']) {
      expect(winterPresentationEnabled({ FOOTBALLRACE_VISUAL_QA: '1', DATABASE_URL: address })).toBe(false);
    }
    expect(winterPresentationEnabled({ FOOTBALLRACE_VISUAL_QA: '1', DATABASE_URL: 'postgresql://127.0.0.1:55335/fake', SUPABASE_URL: 'http://localhost:55443' })).toBe(true);
    expect(isDeferredWinterTrial('gift')).toBe(true);
    expect(isDeferredWinterTrial('magic')).toBe(false);
    expect(isDeferredWinterTrial(['gift'])).toBe(false);
  });
});

describe('in-memory Master practice perimeter', () => {
  function demo() {
    const method = () => vi.fn((...args: unknown[]) => ({ args }));
    return {
      labMutation: vi.fn(), discover: vi.fn(), now: () => 1710000000000,
      snapshot: vi.fn(() => ({ progress: { solved: 8 }, christmasEligible: true })),
      status: method(), getAttempt: method(), getLast: method(), prepare: method(),
      start: method(), advance: method(), present: method(), recordDemoFault: method(), reconcile: method(),
    };
  }
  it('exposes only the selected trial methods and never grants progress or persistent storage', () => {
    const internal = demo();
    const factory = vi.fn(() => internal);
    const practice = createVisualPractice(factory, 'gift', 'practice');
    expect(factory).toHaveBeenCalledWith({ storage: null, lab: true });
    expect(internal.discover).toHaveBeenCalledWith('gift');
    expect(internal.labMutation).toHaveBeenCalledWith('practice', true);
    expect(practice.snapshot()).toMatchObject({ progress: { solved: 0, tier: null, complete: false }, christmasEligible: false, collection: [], storageAvailable: false });
    expect(internal.snapshot).not.toHaveBeenCalled();
    expect(practice).not.toHaveProperty('labMutation');
    expect(practice).not.toHaveProperty('importProgress');
    expect(practice).not.toHaveProperty('exportProgress');
    expect(() => practice.start('fan')).toThrow();
    expect(practice.start('gift')).toMatchObject({ args: ['gift'] });
  });

  it('makes the synthetic cooldown panel read-only', () => {
    const internal = demo();
    const fixture = createVisualPractice(() => internal, 'passenger', 'cooldown-fixture');
    expect(internal.labMutation).toHaveBeenCalledWith('cooldown', 'passenger');
    expect(() => fixture.advance('passenger', {})).toThrow();
    expect(() => fixture.start('passenger')).toThrow();
    expect(fixture.getLast('passenger')).toMatchObject({ args: ['passenger'] });
    expect(fixture.snapshot().practice).toBe(false);
  });
});
