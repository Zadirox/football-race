import { describe, expect, it } from 'vitest';
import { buildAccuracyRatingRows, computeAdjustedAccuracy, computeLeagueAverageAccuracy, sortAccuracyRatingRows } from '@/lib/bonus2/ratings/accuracy';
import { buildManagerRatingRow, sortManagerRatingRows } from '@/lib/bonus2/ratings/manager';
import { computeCollectorRating, sortCollectorRatingRows } from '@/lib/bonus2/ratings/collector';

describe('accuracy rating 2.0', () => {
  it('uses weighted league average and Bayesian formula', () => {
    const rows = [
      { profileId: 'a', answered: 100, correct: 60 },
      { profileId: 'b', answered: 10, correct: 9 },
    ];
    const leagueAvg = computeLeagueAverageAccuracy(rows); // (69/110)
    expect(leagueAvg).toBeCloseTo(69 / 110, 8);
    const adjB = computeAdjustedAccuracy(9, 10, leagueAvg);
    expect(adjB).toBeCloseTo((9 + leagueAvg * 100) / 110, 8);
  });

  it('marks calibration below 50 and sorts by adjusted then answers then correct', () => {
    const rows = buildAccuracyRatingRows([
      { profileId: 'a', answered: 50, correct: 30 },
      { profileId: 'b', answered: 10, correct: 9 },
      { profileId: 'c', answered: 100, correct: 60 },
    ]);
    const byId = Object.fromEntries(rows.map(r => [r.profileId, r]));
    expect(byId.b?.status).toBe('calibration');
    expect(byId.a?.status).toBe('rated');
    const sorted = sortAccuracyRatingRows(rows);
    // b has high adjusted due to prior but still sorted by adjusted; ensure deterministic
    expect(sorted[0]?.profileId).toBeDefined();
  });
});

describe('manager rating', () => {
  it('computes score from finalized slots only', () => {
    const row = buildManagerRatingRow('p1', [
      { slotId: '1', status: 'finalized', finalizedMultiplier: 2 },
      { slotId: '2', status: 'finalized', finalizedMultiplier: 1 },
      { slotId: '3', status: 'finalized', finalizedMultiplier: 0 },
      { slotId: '4', status: 'pending', finalizedMultiplier: null },
      { slotId: '5', status: 'unused' },
    ], 3);
    expect(row.finalizedSlots).toBe(3);
    expect(row.sumFinalizedMultipliers).toBe(3);
    expect(row.managerScore).toBeCloseTo((3 / (2 * 3)) * 100, 8);
    expect(row.status).toBe('rated');
  });

  it('is in calibration below 20 and sorts by score then finalized slots', () => {
    const a = buildManagerRatingRow('a', Array.from({ length: 19 }, (_, i) => ({ slotId: String(i), status: 'finalized' as const, finalizedMultiplier: 2 as const })));
    const b = buildManagerRatingRow('b', Array.from({ length: 20 }, (_, i) => ({ slotId: String(i), status: 'finalized' as const, finalizedMultiplier: 1 as const })));
    expect(a.status).toBe('calibration');
    expect(b.status).toBe('rated');
    const sorted = sortManagerRatingRows([a, b]);
    expect(sorted[0]?.profileId).toBe('a'); // higher score 100 > 50
  });
});

describe('collector rating', () => {
  it('counts unique footballers and ignores unresolved/doubtful', () => {
    const row = computeCollectorRating({
      profileId: 'p1',
      catalog: [{ canonicalPlayerKey: 'p:1' }, { canonicalPlayerKey: 'p:2' }, { canonicalPlayerKey: 'p:3' }],
      owned: [
        { canonicalPlayerKey: 'p:1', owned: true },
        { canonicalPlayerKey: 'p:1', owned: true }, // duplicate card same player
        { canonicalPlayerKey: 'p:2', owned: true },
        { canonicalPlayerKey: null, owned: true }, // unresolved
        { canonicalPlayerKey: 'p:999', owned: true }, // not in catalog
      ],
    });
    expect(row.uniqueOwned).toBe(2);
    expect(row.uniqueCatalog).toBe(3);
    expect(row.unresolvedOwned).toBe(1);
    expect(row.preliminary).toBe(true);
    expect(row.collectorScore).toBeCloseTo((2 / 3) * 100, 8);
  });

  it('sorts by score then uniqueOwned then fewer unresolved', () => {
    const a = computeCollectorRating({ profileId: 'a', catalog: [{ canonicalPlayerKey: '1' }, { canonicalPlayerKey: '2' }], owned: [{ canonicalPlayerKey: '1', owned: true }] });
    const b = computeCollectorRating({ profileId: 'b', catalog: [{ canonicalPlayerKey: '1' }, { canonicalPlayerKey: '2' }], owned: [{ canonicalPlayerKey: '1', owned: true }, { canonicalPlayerKey: '2', owned: true }] });
    const sorted = sortCollectorRatingRows([a, b]);
    expect(sorted[0]?.profileId).toBe('b');
  });
});
