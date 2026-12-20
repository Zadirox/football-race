import { describe, expect, it } from 'vitest';
import { verifyMatchContext } from '@/lib/bonus2/performance/verify';

describe('bonus2 match verification', () => {
  it('accepts matching context', () => {
    const r = verifyMatchContext({
      expected: { providerMatchId: '100', homeTeamName: 'Arsenal', awayTeamName: 'Chelsea', kickoffAt: '2026-05-01T15:00:00Z' },
      actual: { providerMatchId: '100', homeTeamName: 'Arsenal FC', awayTeamName: 'Chelsea', matchDate: '2026-05-01T15:00:00Z', status: 'FT' },
      player: { providerPlayerId: 'P1', presentInLineup: true },
    });
    expect(r.ok).toBe(true);
    expect(r.requiresManualReview).toBe(false);
  });

  it('flags team mismatch as manual review', () => {
    const r = verifyMatchContext({
      expected: { providerMatchId: '100', homeTeamName: 'Arsenal', awayTeamName: 'Chelsea' },
      actual: { providerMatchId: '100', homeTeamName: 'Tottenham', awayTeamName: 'Chelsea', status: 'FT' },
    });
    expect(r.ok).toBe(false);
    expect(r.issues.some(i => i.code === 'home_team_mismatch')).toBe(true);
  });

  it('flags cancelled/postponed status', () => {
    const r = verifyMatchContext({
      expected: { providerMatchId: '100' },
      actual: { providerMatchId: '100', status: 'PST' },
    });
    expect(r.ok).toBe(false);
  });
});
