export type RetryDecision = {
  attempt: number;
  nextRecheckAt: string | null;
  manualReview: boolean;
  reason: string;
};

const SCHEDULE_MINUTES = [5, 15, 30, 60, 360, 1440]; // +5,+15,+30,+60 min, +6h, +24h from first attempt

export function computeNextRecheck(firstAttemptAt: Date, attempt: number): RetryDecision {
  if (attempt < 0 || !Number.isInteger(attempt)) throw new Error('attempt must be a non-negative integer');
  const idx = attempt; // attempt 0 => first retry after 5m, etc.
  if (idx >= SCHEDULE_MINUTES.length) {
    return {
      attempt,
      nextRecheckAt: null,
      manualReview: true,
      reason: 'retry_schedule_exhausted',
    };
  }
  const minutes = SCHEDULE_MINUTES[idx]!;
  const next = new Date(firstAttemptAt.getTime() + minutes * 60 * 1000);
  return {
    attempt,
    nextRecheckAt: next.toISOString(),
    manualReview: false,
    reason: `retry_in_${minutes}_minutes`,
  };
}

export function buildRetryPlan(firstAttemptAt: Date): RetryDecision[] {
  const plan: RetryDecision[] = [];
  for (let i = 0; i < SCHEDULE_MINUTES.length; i++) {
    plan.push(computeNextRecheck(firstAttemptAt, i));
  }
  plan.push(computeNextRecheck(firstAttemptAt, SCHEDULE_MINUTES.length));
  return plan;
}

export const RETRY_SCHEDULE_MINUTES = [...SCHEDULE_MINUTES];
