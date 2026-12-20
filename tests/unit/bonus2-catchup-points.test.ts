import { describe, expect, it } from 'vitest';
import {
  computeCompensatedPoints,
  computePointsGapRatio,
  computePointsMultiplier,
  computeTop3PointsAnchor,
  diffGameDays,
  isActiveOnGameDay,
  pointsMultiplierForGapRatio,
  roundHalfUp,
  selectActiveParticipants,
} from '@/lib/bonus2/catchup/points';

describe('catch-up points engine', () => {
  it('uses 14 game-day activity window', () => {
    expect(isActiveOnGameDay('2026-04-01', '2026-04-15', 14)).toBe(false); // 14 days ago -> outside
    expect(isActiveOnGameDay('2026-04-02', '2026-04-15', 14)).toBe(true);
    expect(isActiveOnGameDay('2026-04-15', '2026-04-15', 14)).toBe(true);
    expect(diffGameDays('2026-04-01', '2026-04-15')).toBe(14);
  });

  it('selects only active participants and computes top3 average', () => {
    const active = selectActiveParticipants([
      { profileId: 'a', points: 100, position: 10, lastActivityGameDate: '2026-04-10' },
      { profileId: 'b', points: 200, position: 10, lastActivityGameDate: '2026-04-14' },
      { profileId: 'c', points: 300, position: 10, lastActivityGameDate: '2026-04-15' },
      { profileId: 'd', points: 400, position: 10, lastActivityGameDate: '2026-03-01' }, // inactive
    ], '2026-04-15');
    expect(active.map(p => p.profileId).sort()).toEqual(['a', 'b', 'c']);
    const anchor = computeTop3PointsAnchor(active);
    expect(anchor.activeCount).toBe(3);
    expect(anchor.top3AveragePoints).toBe(200);
  });

  it('handles no leaders / zero / fewer than 3 active', () => {
    expect(computeTop3PointsAnchor([])).toEqual({ top3AveragePoints: 0, activeCount: 0, topProfileIds: [] });
    const one = computeTop3PointsAnchor([{ profileId: 'a', points: 50, position: 1, lastActivityGameDate: '2026-04-15' }]);
    expect(one.top3AveragePoints).toBe(50);
    expect(one.activeCount).toBe(1);
    expect(computePointsMultiplier(10, { top3AveragePoints: 0, activeCount: 0, topProfileIds: [] }).multiplier).toBe(1.0);
  });

  it('applies boundary rules with upper bounds exclusive', () => {
    expect(pointsMultiplierForGapRatio(0.149999).multiplier).toBe(1.0);
    expect(pointsMultiplierForGapRatio(0.15).multiplier).toBe(1.10);
    expect(pointsMultiplierForGapRatio(0.299999).multiplier).toBe(1.10);
    expect(pointsMultiplierForGapRatio(0.30).multiplier).toBe(1.25);
    expect(pointsMultiplierForGapRatio(0.449999).multiplier).toBe(1.25);
    expect(pointsMultiplierForGapRatio(0.45).multiplier).toBe(1.50);
    expect(pointsMultiplierForGapRatio(0.599999).multiplier).toBe(1.50);
    expect(pointsMultiplierForGapRatio(0.60).multiplier).toBe(1.75);
    expect(pointsMultiplierForGapRatio(0.799999).multiplier).toBe(1.75);
    expect(pointsMultiplierForGapRatio(0.80).multiplier).toBe(2.0);
    expect(pointsMultiplierForGapRatio(1).multiplier).toBe(2.0);
  });

  it('rounds half-up to whole point', () => {
    expect(roundHalfUp(10 * 1.25)).toBe(13); // 12.5 -> 13
    expect(roundHalfUp(10 * 1.1)).toBe(11);
    expect(roundHalfUp(1 * 1.1)).toBe(1); // 1.1 -> 1
    expect(roundHalfUp(5 * 1.1)).toBe(6); // 5.5 -> 6
  });

  it('computes compensation only for eligible sources and keeps base separate', () => {
    const r = computeCompensatedPoints({ sourceKind: 'prediction_hit', basePoints: 10, multiplier: 1.5 });
    expect(r).toEqual({ sourceKind: 'prediction_hit', basePoints: 10, multiplier: 1.5, compensationPoints: 5, totalPoints: 15 });
    const exact = computeCompensatedPoints({ sourceKind: 'exact_score', basePoints: 40, multiplier: 2 });
    expect(exact.compensationPoints).toBe(40);
    expect(exact.totalPoints).toBe(80);
    const card = computeCompensatedPoints({ sourceKind: 'card_bonus', basePoints: 50, multiplier: 2 }); // legend x2 perf
    expect(card.totalPoints).toBe(100); // before applying max legend award cap at composition level
  });

  it('never makes gap negative for leaders above anchor', () => {
    expect(computePointsGapRatio(150, 100)).toBe(0);
    expect(computePointsMultiplier(150, { top3AveragePoints: 100, activeCount: 3, topProfileIds: [] }).multiplier).toBe(1.0);
  });
});
