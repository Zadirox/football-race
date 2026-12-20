import { describe, expect, it } from 'vitest';
import { computeNextRecheck, buildRetryPlan, RETRY_SCHEDULE_MINUTES } from '@/lib/bonus2/performance/retry_schedule';

describe('bonus2 retry schedule', () => {
  it('uses required schedule 5/15/30/60/360/1440 minutes from first attempt', () => {
    expect(RETRY_SCHEDULE_MINUTES).toEqual([5, 15, 30, 60, 360, 1440]);
    const first = new Date('2026-01-01T12:00:00Z');
    expect(computeNextRecheck(first, 0).nextRecheckAt).toBe('2026-01-01T12:05:00.000Z');
    expect(computeNextRecheck(first, 1).nextRecheckAt).toBe('2026-01-01T12:15:00.000Z');
    expect(computeNextRecheck(first, 2).nextRecheckAt).toBe('2026-01-01T12:30:00.000Z');
    expect(computeNextRecheck(first, 3).nextRecheckAt).toBe('2026-01-01T13:00:00.000Z');
    expect(computeNextRecheck(first, 4).nextRecheckAt).toBe('2026-01-01T18:00:00.000Z');
    expect(computeNextRecheck(first, 5).nextRecheckAt).toBe('2026-01-02T12:00:00.000Z');
  });

  it('moves to manual review after schedule exhausted', () => {
    const first = new Date('2026-01-01T12:00:00Z');
    const last = computeNextRecheck(first, 6);
    expect(last.manualReview).toBe(true);
    expect(last.nextRecheckAt).toBeNull();
  });

  it('builds full plan including terminal manual review', () => {
    const plan = buildRetryPlan(new Date('2026-01-01T00:00:00Z'));
    expect(plan).toHaveLength(7);
    expect(plan[6]!.manualReview).toBe(true);
  });
});
