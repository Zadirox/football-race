import { describe, expect, it } from 'vitest';
import { highestTierForProgress, metricForEvent, shouldReplaceTier } from '@/lib/achievements/evaluate';

describe('achievement evaluation', () => {
  it('returns highest reached tier for progressive progress', () => {
    expect(highestTierForProgress([1, 50, 150, 300], 75)).toBe('silver');
  });

  it('replaces lower tier with higher tier only', () => {
    expect(shouldReplaceTier('bronze', 'silver')).toBe(true);
    expect(shouldReplaceTier('gold', 'silver')).toBe(false);
  });

  it('maps supported game events to achievement metrics', () => {
    expect(metricForEvent('prediction_submitted')).toBe('predictions_made');
    expect(metricForEvent('pack_opened')).toBe('packs_opened');
  });
});
