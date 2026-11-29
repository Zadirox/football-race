import { describe, expect, it } from 'vitest';
import { rewardForTier } from '@/lib/achievements/evaluate';

describe('achievement rewards', () => {
  it('gives badge-only for bronze/silver progression', () => {
    expect(rewardForTier({ kind:'progressive', tier:'bronze' }).kind).toBe('badge');
    expect(rewardForTier({ kind:'progressive', tier:'silver' }).kind).toBe('badge');
  });
});
