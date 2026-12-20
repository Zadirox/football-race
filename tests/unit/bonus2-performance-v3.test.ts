import { describe, expect, it } from 'vitest';
import { evaluatePerformance } from '@/lib/bonus2/performance/evaluator';
import { B4_PERFORMANCE_RULES_V3 } from '@/lib/bonus2/performance/config_v3';
import type { NormalizedPlayerMatchStats, PerformancePosition } from '@/lib/bonus2/performance/types';

function stats(overrides: Partial<NormalizedPlayerMatchStats> = {}): NormalizedPlayerMatchStats {
  return {
    provider: 'sstats',
    providerPlayerId: '1',
    providerMatchId: '100',
    teamId: '10',
    teamName: 'Team',
    positionRaw: null,
    positionGroup: null,
    played: true,
    minutesPlayed: 90,
    rating: null,
    goals: 0,
    assists: 0,
    saves: 0,
    goalsConceded: 0,
    penaltiesSaved: 0,
    tacklesWon: 0,
    interceptions: 0,
    clearances: 0,
    keyPasses: 0,
    dribblesWon: 0,
    shotsOnTarget: 0,
    passesTotal: null,
    accuratePassesPercent: null,
    source: {},
    ...overrides,
  };
}

function ev(position: PerformancePosition, overrides: Partial<NormalizedPlayerMatchStats> = {}) {
  return evaluatePerformance({ stats: stats(overrides), position, rarity: 'common', rules: B4_PERFORMANCE_RULES_V3 });
}

describe('B4 performance v3 (owner-approved criteria)', () => {
  it('keeps universal x1 unchanged', () => {
    expect(ev('MID', { rating: 5.9, goals: 0, assists: 0, saves: 0, tacklesWon: 0 }).maxProvenLevel).toBe('x1');
    expect(ev('DEF', { rating: 5.8, goals: 0, assists: 0, saves: 0, tacklesWon: 0 }).maxProvenLevel).toBe('x0');
    // v3: goal gives FWD x1.5 as well (spec: 'Гол >= 1' is x1.5 for FWD)
    expect(ev('FWD', { rating: 5.0, goals: 1, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('GK', { rating: 5.0, saves: 3 }).maxProvenLevel).toBe('x1');
    expect(ev('DEF', { rating: 5.0, tacklesWon: 2 }).maxProvenLevel).toBe('x1');
  });

  it('GK v3 x1.5 boundaries', () => {
    expect(ev('GK', { saves: 5, rating: 6.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('GK', { saves: 4, rating: 6.0 }).maxProvenLevel).toBe('x1'); // saves>=3 gives x1 only
    expect(ev('GK', { saves: 3, rating: 7.3, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    // clean sheet defaults would trigger x1.5 at 7.2; disable clean sheet
    expect(ev('GK', { saves: 3, rating: 7.2, goalsConceded: 1 }).maxProvenLevel).toBe('x1');
    expect(ev('GK', { penaltiesSaved: 1, saves: 0, rating: 6.0, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('GK', { minutesPlayed: 60, goalsConceded: 0, rating: 7.2, saves: 0 }).maxProvenLevel).toBe('x1_5');
    // rating 5.0 does not give x1; minutes 59 means clean sheet criterion is not met
    expect(ev('GK', { minutesPlayed: 59, goalsConceded: 0, rating: 5.0, saves: 0 }).maxProvenLevel).toBe('x0'); // no clean sheet, no x1
    expect(ev('GK', { rating: 7.7, saves: 0, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
  });

  it('GK v3 x2 boundaries', () => {
    expect(ev('GK', { saves: 7, rating: 6.0, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
    expect(ev('GK', { saves: 5, rating: 8.0, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
    expect(ev('GK', { saves: 5, rating: 7.9, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('GK', { penaltiesSaved: 1, rating: 7.5, saves: 0, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
    expect(ev('GK', { penaltiesSaved: 1, rating: 7.4, saves: 0, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('GK', { minutesPlayed: 60, goalsConceded: 0, rating: 8.0, saves: 0 }).maxProvenLevel).toBe('x2');
    expect(ev('GK', { rating: 8.5, saves: 0, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
  });

  it('DEF v3 boundaries', () => {
    expect(ev('DEF', { tacklesWon: 3, interceptions: 2, rating: 6.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('DEF', { clearances: 6, rating: 7.0 }).maxProvenLevel).toBe('x1_5');
    // goal gives x1.5 in v3; also goal+cleanSheet gives x2, so disable clean sheet
    expect(ev('DEF', { goals: 1, rating: 5.0, tacklesWon: 0, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('DEF', { assists: 1, rating: 5.0, tacklesWon: 0, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('DEF', { minutesPlayed: 90, goalsConceded: 0, rating: 7.3 }).maxProvenLevel).toBe('x1_5');
    expect(ev('DEF', { rating: 7.7, goalsConceded: 1 }).maxProvenLevel).toBe('x1_5');
    expect(ev('DEF', { tacklesWon: 5, interceptions: 2, rating: 6.0, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
    expect(ev('DEF', { clearances: 8, rating: 7.8, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
    expect(ev('DEF', { goals: 1, minutesPlayed: 90, goalsConceded: 0, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('DEF', { minutesPlayed: 90, goalsConceded: 0, rating: 8.0 }).maxProvenLevel).toBe('x2');
    expect(ev('DEF', { rating: 8.5, goalsConceded: 1 }).maxProvenLevel).toBe('x2');
  });

  it('MID v3 boundaries', () => {
    expect(ev('MID', { goals: 1, rating: 7.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('MID', { goals: 1, rating: 6.9 }).maxProvenLevel).toBe('x1');
    expect(ev('MID', { keyPasses: 3, rating: 6.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('MID', { dribblesWon: 3, rating: 7.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('MID', { tacklesWon: 4, rating: 6.0 }).maxProvenLevel).toBe('x1_5'); // also x1 by tacklesWon>=2
    expect(ev('MID', { rating: 7.7 }).maxProvenLevel).toBe('x1_5');
    expect(ev('MID', { goals: 1, assists: 1, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('MID', { keyPasses: 5, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('MID', { assists: 1, keyPasses: 3, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('MID', { tacklesWon: 5, rating: 8.0 }).maxProvenLevel).toBe('x2');
    expect(ev('MID', { rating: 8.5 }).maxProvenLevel).toBe('x2');
  });

  it('FWD v3 boundaries', () => {
    expect(ev('FWD', { goals: 1, rating: 5.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('FWD', { assists: 1, rating: 7.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('FWD', { assists: 1, rating: 6.9 }).maxProvenLevel).toBe('x1');
    expect(ev('FWD', { shotsOnTarget: 3, rating: 6.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('FWD', { dribblesWon: 3, rating: 7.0 }).maxProvenLevel).toBe('x1_5');
    expect(ev('FWD', { rating: 7.7 }).maxProvenLevel).toBe('x1_5');
    expect(ev('FWD', { goals: 2, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('FWD', { goals: 1, assists: 1, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('FWD', { shotsOnTarget: 5, rating: 7.5 }).maxProvenLevel).toBe('x2');
    expect(ev('FWD', { assists: 2, rating: 6.0 }).maxProvenLevel).toBe('x2');
    expect(ev('FWD', { rating: 8.5 }).maxProvenLevel).toBe('x2');
  });

  it('respects clean sheet semantics (60+ min and known goalsConceded)', () => {
    expect(ev('GK', { minutesPlayed: 60, goalsConceded: 0, rating: 7.2, saves: 0 }).maxProvenLevel).toBe('x1_5');
    // rating 5.0 does not give x1; minutes 59 means clean sheet criterion is not met
    expect(ev('GK', { minutesPlayed: 59, goalsConceded: 0, rating: 5.0, saves: 0 }).maxProvenLevel).toBe('x0');
    // goalsConceded unknown blocks clean-sheet criteria; rating 7.2 still proves x1 only
    const unknownCs = ev('GK', { minutesPlayed: 90, goalsConceded: null, rating: 7.2, saves: 0 });
    expect(unknownCs.maxProvenLevel).toBe('x1');
    expect(unknownCs.possibleHigherLevelBlockedByUnknown).toBe(true);
    expect(ev('DEF', { minutesPlayed: 90, goalsConceded: 1, rating: 7.3 }).maxProvenLevel).toBe('x1'); // rating>=5.9 gives x1
  });

  it('does not apply criteria to not-participated player', () => {
    const r = evaluatePerformance({
      stats: stats({ played: false, minutesPlayed: 0, rating: 8.8, goals: 2 }),
      position: 'FWD',
      rarity: 'legend',
      rules: B4_PERFORMANCE_RULES_V3,
    });
    expect(r.status).toBe('not_participated');
    expect(r.maxProvenLevel).toBe('x0');
  });

  it('missing values are not treated as zero', () => {
    const r = ev('MID', { rating: null, goals: 0, assists: 0, saves: 0, tacklesWon: 0 });
    expect(r.status).toBe('pending_unknown');
    expect(r.maxProvenLevel).toBe('x0');
  });
});
