import { describe, expect, it } from 'vitest';
import { normalizeLineupPlayer } from '@/lib/bonus2/performance/normalize';

describe('bonus2 normalizeLineupPlayer', () => {
  it('normalizes played goalkeeper with stats', () => {
    const n = normalizeLineupPlayer({
      playerId: 'P1', playerName: 'Pickford J.', kind: 0, position: 'Goalkeeper', isGoalkeeper: true,
      statistics: { minutesPlayed: 90, rating: 6.3, goals: 0, assists: 0, saves: 4, goalsConceded: 1, tacklesWon: 0, penaltiesSaved: 0, passesTotal: 50, passesAccurate: 40 },
    }, { provider: 'sstats', providerMatchId: 'm1' });
    expect(n.played).toBe(true);
    expect(n.positionGroup).toBe('GK');
    expect(n.saves).toBe(4);
    expect(n.accuratePassesPercent).toBe(80);
    expect(n.providerMatchId).toBe('m1');
  });

  it('marks bench player with empty stats as not participated', () => {
    const n = normalizeLineupPlayer({ playerId: 'P2', playerName: 'Bench', kind: 1, position: 'Midfielder', statistics: {} });
    expect(n.played).toBe(false);
    expect(n.minutesPlayed).toBeNull();
  });

  it('keeps missing rating as null (not zero)', () => {
    const n = normalizeLineupPlayer({ playerId: 'P3', playerName: 'Sub', kind: 1, position: 'Midfielder', subInTime: '86', statistics: { minutesPlayed: 4, rating: null, goals: 0, assists: 0, tacklesWon: 1 } });
    expect(n.played).toBe(true);
    expect(n.rating).toBeNull();
    expect(n.goals).toBe(0);
  });

  it('maps positions to groups', () => {
    expect(normalizeLineupPlayer({ playerId: 'x', position: 'Centre back', statistics: { minutesPlayed: 90 } }).positionGroup).toBe('DEF');
    expect(normalizeLineupPlayer({ playerId: 'x', position: 'Attacking midfielder', statistics: { minutesPlayed: 90 } }).positionGroup).toBe('MID');
    expect(normalizeLineupPlayer({ playerId: 'x', position: 'Striker', statistics: { minutesPlayed: 90 } }).positionGroup).toBe('FWD');
  });
});
