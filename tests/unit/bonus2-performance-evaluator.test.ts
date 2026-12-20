import { describe, expect, it } from 'vitest';
import { evaluatePerformance } from '@/lib/bonus2/performance/evaluator';
import { B2_CALIBRATED_RULES_V1 } from '@/lib/bonus2/performance/config';
import type { NormalizedPlayerMatchStats, PerformancePosition } from '@/lib/bonus2/performance/types';

function stats(overrides: Partial<NormalizedPlayerMatchStats> = {}): NormalizedPlayerMatchStats {
  return {
    provider: 'sstats',
    providerPlayerId: '1',
    providerMatchId: 'm1',
    teamId: 't1',
    teamName: 'Team',
    positionRaw: null,
    positionGroup: null,
    played: true,
    minutesPlayed: 90,
    rating: 6.5,
    goals: 0,
    assists: 0,
    saves: 0,
    goalsConceded: 1,
    penaltiesSaved: 0,
    tacklesWon: 0,
    interceptions: 0,
    clearances: 0,
    keyPasses: 0,
    dribblesWon: 0,
    shotsOnTarget: 0,
    passesTotal: 30,
    accuratePassesPercent: 80,
    source: {},
    ...overrides,
  };
}

describe('bonus2 performance evaluator', () => {
  it('returns x1 for universal rating threshold (boundary >=5.9)', () => {
    const r = evaluatePerformance({ stats: stats({ rating: 5.9 }), position: 'MID', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x1');
    expect(r.baseEligibleProven).toBe(true);
    expect(r.calculatedReward?.provisionalPoints).toBe(20);
  });

  it('returns x0 when rating is below 5.9 and no other x1 criteria met (all known)', () => {
    const r = evaluatePerformance({ stats: stats({ rating: 5.8, goals: 0, assists: 0, saves: 0, tacklesWon: 0 }), position: 'DEF', rarity: 'rare', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x0');
    expect(r.status).toBe('resolved');
    expect(r.calculatedReward?.provisionalPoints).toBe(0);
  });

  it('universal x1 works for goals/assists/saves/tacklesWon', () => {
    expect(evaluatePerformance({ stats: stats({ rating: 5.0, goals: 1 }), position: 'FWD', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 }).maxProvenLevel).toBe('x1');
    expect(evaluatePerformance({ stats: stats({ rating: 5.0, assists: 1 }), position: 'MID', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 }).maxProvenLevel).toBe('x1');
    expect(evaluatePerformance({ stats: stats({ rating: 5.0, saves: 3 }), position: 'GK', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 }).maxProvenLevel).toBe('x1');
    expect(evaluatePerformance({ stats: stats({ rating: 5.0, tacklesWon: 2 }), position: 'DEF', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 }).maxProvenLevel).toBe('x1');
  });

  it('GK x2 calibrated: saves>=7 and rating>=7.5', () => {
    const r = evaluatePerformance({ stats: stats({ rating: 7.5, saves: 7, goalsConceded: 2 }), position: 'GK', rarity: 'legend', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x2');
    expect(r.calculatedReward?.provisionalPoints).toBe(100); // 50*2
  });

  it('DEF x2 goal + clean sheet 60+', () => {
    const r = evaluatePerformance({ stats: stats({ goals: 1, minutesPlayed: 60, goalsConceded: 0, rating: 7.0 }), position: 'DEF', rarity: 'epic', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x2');
    expect(r.calculatedReward?.provisionalPoints).toBe(80);
  });

  it('MID x1.5: goal contribution and rating >=7.2', () => {
    const r = evaluatePerformance({ stats: stats({ assists: 1, rating: 7.2, goals: 0 }), position: 'MID', rarity: 'rare', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x1_5');
    expect(r.calculatedReward?.provisionalPoints).toBe(45);
  });

  it('FWD x2: two goals', () => {
    const r = evaluatePerformance({ stats: stats({ goals: 2, rating: 7.0 }), position: 'FWD', rarity: 'legend', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x2');
    expect(r.calculatedReward?.provisionalPoints).toBe(100);
  });

  it('FWD x1.5: shots on target >=3 and rating >=7.0', () => {
    const r = evaluatePerformance({ stats: stats({ shotsOnTarget: 3, rating: 7.0, goals: 0, assists: 0 }), position: 'FWD', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.maxProvenLevel).toBe('x1_5');
  });

  it('does not treat missing as zero: missing rating blocks x1 when no other x1 proven', () => {
    const r = evaluatePerformance({ stats: stats({ rating: null, goals: 0, assists: 0, saves: 0, tacklesWon: 0 }), position: 'MID', rarity: 'rare', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.baseEligibleProven).toBe(false);
    expect(r.maxProvenLevel).toBe('x0');
    expect(r.status).toBe('pending_unknown');
    expect(r.calculatedReward?.provisionalPoints).toBe(0);
    expect(r.unknownReasons).toContain('missing:rating');
  });

  it('base proven but higher unknown => provisional x1, topup possible (max proven x1)', () => {
    const r = evaluatePerformance({ stats: stats({ rating: 7.0, goals: 0, assists: 0, saves: null, goalsConceded: null, minutesPlayed: 90, tacklesWon: 0, interceptions: 0, clearances: 0, keyPasses: 0, dribblesWon: 0, shotsOnTarget: 0 }), position: 'GK', rarity: 'legend', rules: B2_CALIBRATED_RULES_V1 });
    // x1 proven by rating>=5.9. x1.5/x2 may be unknown due to saves/goalsConceded missing for some criteria.
    expect(r.baseEligibleProven).toBe(true);
    expect(r.maxProvenLevel).toBe('x1');
    expect(r.status).toBe('pending_unknown');
    expect(r.possibleHigherLevelBlockedByUnknown).toBe(true);
    expect(r.calculatedReward?.provisionalPoints).toBe(50); // safe award now
    expect(r.calculatedReward?.topupPossible).toBe(true);
  });

  it('higher level proven makes lower unknown irrelevant', () => {
    const r = evaluatePerformance({ stats: stats({ goals: 2, rating: null, assists: null, shotsOnTarget: null }), position: 'FWD', rarity: 'epic', rules: B2_CALIBRATED_RULES_V1 });
    // x2 by goals>=2 is proven even if rating missing
    expect(r.maxProvenLevel).toBe('x2');
    expect(r.status).toBe('resolved');
    expect(r.calculatedReward?.provisionalPoints).toBe(80);
  });

  it('not participated => x0 resolved, no topup', () => {
    const r = evaluatePerformance({ stats: stats({ played: false, minutesPlayed: 0, rating: null, goals: null, assists: null, saves: null, tacklesWon: null }), position: 'MID', rarity: 'rare', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.status).toBe('not_participated');
    expect(r.maxProvenLevel).toBe('x0');
    expect(r.calculatedReward?.provisionalPoints).toBe(0);
    expect(r.calculatedReward?.topupPossible).toBe(false);
  });

  it('stats unavailable => pending unknown', () => {
    const r = evaluatePerformance({ stats: null, position: 'DEF', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 });
    expect(r.status).toBe('pending_unknown');
    expect(r.unknownReasons).toContain('stats_unavailable');
    expect(r.calculatedReward?.provisionalPoints).toBe(0);
  });

  it('manual review required => manual_review status', () => {
    const r = evaluatePerformance({ stats: stats({ rating: 8.0, goals: 1 }), position: 'FWD', rarity: 'legend', rules: B2_CALIBRATED_RULES_V1, manualReview: { required: true, reason: 'anomalous_match' } });
    expect(r.status).toBe('manual_review');
    expect(r.calculatedReward?.provisionalPoints).toBe(0);
  });

  it('is deterministic for same input', () => {
    const input = { stats: stats({ rating: 7.2, assists: 1, keyPasses: 2, tacklesWon: 2, interceptions: 1 }), position: 'MID' as PerformancePosition, rarity: 'epic' as const, rules: B2_CALIBRATED_RULES_V1 };
    const a = evaluatePerformance(input);
    const b = evaluatePerformance(input);
    expect(a).toEqual(b);
  });

  it('all rarities map to base points', () => {
    const s = stats({ rating: 7.0 });
    expect(evaluatePerformance({ stats: s, position: 'DEF', rarity: 'common', rules: B2_CALIBRATED_RULES_V1 }).calculatedReward?.basePoints).toBe(20);
    expect(evaluatePerformance({ stats: s, position: 'DEF', rarity: 'rare', rules: B2_CALIBRATED_RULES_V1 }).calculatedReward?.basePoints).toBe(30);
    expect(evaluatePerformance({ stats: s, position: 'DEF', rarity: 'epic', rules: B2_CALIBRATED_RULES_V1 }).calculatedReward?.basePoints).toBe(40);
    expect(evaluatePerformance({ stats: s, position: 'DEF', rarity: 'legend', rules: B2_CALIBRATED_RULES_V1 }).calculatedReward?.basePoints).toBe(50);
  });
});
