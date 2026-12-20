import { describe, expect, it } from 'vitest';
import {
  computeDistanceCatchupAward,
  computeTop3DistanceAnchor,
  distanceGapBand,
  meetsCoverageThreshold,
  rewardForDistanceGap,
} from '@/lib/bonus2/catchup/distance';

describe('catch-up distance engine', () => {
  it('computes top3 distance anchor and handles small/empty groups', () => {
    expect(computeTop3DistanceAnchor([]).top3AveragePosition).toBe(0);
    expect(computeTop3DistanceAnchor([{ profileId: 'a', points: 0, position: 90, lastActivityGameDate: '2026-04-15' }]).top3AveragePosition).toBe(90);
  });

  it('applies distance gap bands with upper bounds exclusive', () => {
    expect(distanceGapBand(0.1499).band).toBe('<15');
    expect(distanceGapBand(0.15).band).toBe('15-30');
    expect(distanceGapBand(0.2999).band).toBe('15-30');
    expect(distanceGapBand(0.30).band).toBe('30-50');
    expect(distanceGapBand(0.4999).band).toBe('30-50');
    expect(distanceGapBand(0.50).band).toBe('50-70');
    expect(distanceGapBand(0.6999).band).toBe('50-70');
    expect(distanceGapBand(0.70).band).toBe('>=70');
  });

  it('maps tiers to dice rewards', () => {
    expect(rewardForDistanceGap(0.10)).toEqual({ tier: 'none', wood: 0, silver: 0, total: 0 });
    expect(rewardForDistanceGap(0.20)).toEqual({ tier: 'wood_1', wood: 1, silver: 0, total: 1 });
    expect(rewardForDistanceGap(0.40)).toEqual({ tier: 'silver_1', wood: 0, silver: 1, total: 1 });
    expect(rewardForDistanceGap(0.60)).toEqual({ tier: 'silver_2', wood: 0, silver: 2, total: 2 });
    expect(rewardForDistanceGap(0.80)).toEqual({ tier: 'silver_3', wood: 0, silver: 3, total: 3 });
  });

  it('requires >=80% coverage and available predictions', () => {
    expect(meetsCoverageThreshold(8, 10)).toBe(true);
    expect(meetsCoverageThreshold(7, 10)).toBe(false);
    expect(meetsCoverageThreshold(0, 0)).toBe(false);

    const noPred = computeDistanceCatchupAward({
      gameDate: '2026-04-06', playerPosition: 10, anchor: { top3AveragePosition: 100, activeCount: 3, topProfileIds: [] },
      availablePredictions: 0, answeredPredictions: 0, unusedCompensationCubesBefore: 0, hasAnyAvailablePredictions: false,
    });
    expect(noPred.qualified).toBe(false);
    expect(noPred.qualificationReason).toBe('no_available_predictions');
  });

  it('enforces bank cap 6 and max 3 per day', () => {
    const r = computeDistanceCatchupAward({
      gameDate: '2026-04-06', playerPosition: 10, anchor: { top3AveragePosition: 100, activeCount: 3, topProfileIds: [] },
      availablePredictions: 10, answeredPredictions: 8, unusedCompensationCubesBefore: 5, hasAnyAvailablePredictions: true,
    });
    // gap 0.9 => silver_3 but bank space only 1
    expect(r.reward.total).toBe(1);
    expect(r.bankUnusedAfter).toBe(6);
    expect(r.bankCapApplied).toBe(true);
  });

  it('does not award when coverage below threshold', () => {
    const r = computeDistanceCatchupAward({
      gameDate: '2026-04-06', playerPosition: 10, anchor: { top3AveragePosition: 100, activeCount: 3, topProfileIds: [] },
      availablePredictions: 10, answeredPredictions: 7, unusedCompensationCubesBefore: 0, hasAnyAvailablePredictions: true,
    });
    expect(r.qualified).toBe(false);
    expect(r.qualificationReason).toBe('coverage_below_80_percent');
    expect(r.reward.total).toBe(0);
  });
});
