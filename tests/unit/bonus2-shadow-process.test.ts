import { describe, expect, it } from 'vitest';
import { validateSnapshotSource, buildShadowRows, computeShadowAwardsForRow, currentMoscowGameDate, buildShadowRunIdempotencyKey } from '../../lib/bonus2/catchup/shadow-process';

const baseSource = {
  sourceType: 'snapshot_json' as const,
  sourceRef: 'test://snapshot.json',
  capturedAt: '2026-12-21T06:00:00.000Z',
  gameDate: '2026-12-20' as const,
  seasonId: 'season-1',
  rows: [
    { profileId: 'p1', points: 1000, position: 50, lastActivityGameDate: '2026-12-20', availablePredictions: 10, answeredPredictions: 10, hasAnyAvailablePredictions: true },
    { profileId: 'p2', points: 2000, position: 100, lastActivityGameDate: '2026-12-20', availablePredictions: 10, answeredPredictions: 10, hasAnyAvailablePredictions: true },
    { profileId: 'p3', points: 3000, position: 150, lastActivityGameDate: '2026-12-20', availablePredictions: 10, answeredPredictions: 10, hasAnyAvailablePredictions: true },
  ],
};

describe('B4 shadow process (isolated)', () => {
  it('refuses when no trustworthy snapshot rows are provided', () => {
    expect(() => validateSnapshotSource({ ...baseSource, rows: [] }, { seasonId: 'season-1', gameDate: '2026-12-20' as any })).toThrow(/No trustworthy snapshot rows/);
  });

  it('refuses season/gameDate mismatch (no silent substitution)', () => {
    expect(() => validateSnapshotSource(baseSource, { seasonId: 'other', gameDate: '2026-12-20' as any })).toThrow(/seasonId mismatch/);
    expect(() => validateSnapshotSource(baseSource, { seasonId: 'season-1', gameDate: '2026-12-19' as any })).toThrow(/gameDate mismatch/);
  });

  it('validates row integrity', () => {
    const badRow = { ...baseSource.rows[0]!, answeredPredictions: 11 };
    expect(() => validateSnapshotSource({ ...baseSource, rows: [badRow] }, { seasonId: 'season-1', gameDate: '2026-12-20' as any })).toThrow(/answeredPredictions/);
  });

  it('builds shadow rows without mutating real balances and uses shared day/calendar inputs', () => {
    const out = buildShadowRows({ seasonId: 'season-1', gameDate: '2026-12-20' as any, source: baseSource, mode: 'shadow' });
    expect(out.active.length).toBe(3);
    expect(out.pointsAnchor.top3AveragePoints).toBe(2000);
    expect(out.distanceAnchor.top3AveragePosition).toBe(100);
  });

  it('computes shadow awards idempotently-shaped and without real accrual side effects', () => {
    const built = buildShadowRows({ seasonId: 'season-1', gameDate: '2026-12-20' as any, source: baseSource, mode: 'shadow' });
    const { snapshot, award } = computeShadowAwardsForRow({
      seasonId: 'season-1', gameDate: '2026-12-20' as any, rulesVersion: 'b4_catchup_v1', row: baseSource.rows[0]!, active: built.active,
      bankBefore: { unusedCompensationCubes: 0, lastAwardGameDate: null },
    });
    expect(snapshot.immutableAfterCreate).toBe(true);
    expect(snapshot.gameDate).toBe('2026-12-20');
    expect(award.qualified).toBe(true);
    expect(award.reward.total).toBeGreaterThanOrEqual(0);
    expect(award.reward.total).toBeLessThanOrEqual(3);
    // No real accrual fields exist in shadow award result
    expect((award as any).appliedScoreEventId).toBeUndefined();
    expect((award as any).diceRollId).toBeUndefined();
  });

  it('builds stable idempotency key for shadow run', () => {
    expect(buildShadowRunIdempotencyKey('s1', '2026-12-20' as any, 'b4_catchup_v1')).toBe('b4_shadow_run:b4_catchup_v1:s1:2026-12-20');
  });

  it('computes current Moscow game date around 09:00 MSK boundary', () => {
    // 2026-12-20 05:59:59 UTC = 08:59:59 MSK -> previous game date
    expect(currentMoscowGameDate(new Date('2026-12-20T05:59:59Z'))).toBe('2026-12-19');
    // 2026-12-20 06:00:00 UTC = 09:00:00 MSK -> same calendar day
    expect(currentMoscowGameDate(new Date('2026-12-20T06:00:00Z'))).toBe('2026-12-20');
  });
});
