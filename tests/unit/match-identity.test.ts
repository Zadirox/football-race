import { describe, expect, it } from 'vitest';
import {
  canonicalTeamKey,
  canonicalMatchKey,
  isKnownTeamName,
  isSuspiciousMatch,
  normalizeMatchTeamName,
  teamNameSimilarityScore,
  evaluateFuzzyMatchPair,
} from '@/lib/data/match-identity';

describe('match identity (1A/2A)', () => {
  it('recognizes known team names and aliases', () => {
    expect(isKnownTeamName('Arsenal')).toBe(true);
    expect(isKnownTeamName('Арсенал')).toBe(true);
    expect(isKnownTeamName('Man City')).toBe(true);
    expect(isKnownTeamName('Manchester City')).toBe(true);
    expect(isKnownTeamName('Случайная команда')).toBe(false);
  });

  it('returns stable canonical key for known aliases', () => {
    expect(canonicalTeamKey('Arsenal')).toBe('арсенал');
    expect(canonicalTeamKey('Arsenal FC')).toBe('арсенал');
    expect(canonicalTeamKey('Man City')).toBe('манчестер сити');
    expect(canonicalTeamKey('Manchester City')).toBe('манчестер сити');
  });

  it('returns null for unknown team when strict canonicalization is required', () => {
    expect(canonicalTeamKey('FC Unknownsville')).toBeNull();
  });

  it('builds same canonical match key for same real match across providers', () => {
    const a = canonicalMatchKey({ homeName: 'Arsenal', awayName: 'Chelsea' });
    const b = canonicalMatchKey({ homeName: 'Arsenal FC', awayName: 'Chelsea FC' });
    const c = canonicalMatchKey({ homeName: 'Арсенал', awayName: 'Челси' });
    expect(a.key).toBe(b.key);
    expect(a.key).toBe(c.key);
    expect(a.suspicious).toBe(false);
  });

  it('marks suspicious when team mapping is unknown (2A)', () => {
    const res = canonicalMatchKey({ homeName: 'Arsenal', awayName: 'Unknown FC' });
    expect(res.suspicious).toBe(true);
    expect(res.key).toBeNull();
    expect(res.reason).toContain('unknown_team');
  });

  it('different matches get different keys', () => {
    const a = canonicalMatchKey({ homeName: 'Arsenal', awayName: 'Chelsea' });
    const b = canonicalMatchKey({ homeName: 'Arsenal', awayName: 'Liverpool' });
    expect(a.key).not.toBe(b.key);
  });

  it('isSuspiciousMatch reflects unknown teams', () => {
    expect(isSuspiciousMatch({ homeName: 'Arsenal', awayName: 'Chelsea' })).toBe(false);
    expect(isSuspiciousMatch({ homeName: 'Arsenal', awayName: 'Nope FC' })).toBe(true);
  });
});
describe('HOTFIX 047.3 fuzzy dedup safety', () => {
  it('normalizes team names for fuzzy comparison', () => {
    expect(normalizeMatchTeamName('  Real   Madrid CF ')).toBe('real madrid cf');
    expect(normalizeMatchTeamName('Реал Мадрид')).toBe('реал мадрид');
  });

  it('scores exact/substring/token overlap conservatively', () => {
    expect(teamNameSimilarityScore('Real Madrid', 'Real Madrid')).toBe(3);
    expect(teamNameSimilarityScore('FC Barcelona', 'Barcelona')).toBe(2);
    expect(teamNameSimilarityScore('Atletico Madrid', 'Atletico de Madrid')).toBe(1); // 2+ shared tokens
    expect(teamNameSimilarityScore('Real Madrid', 'Atletico Madrid')).toBe(0); // only "madrid" shared
    expect(teamNameSimilarityScore('Manchester United', 'Manchester City')).toBe(0);
    expect(teamNameSimilarityScore('Real Betis', 'Real Sociedad')).toBe(0);
  });

  it('blocks the reported Deportivo/Celta vs Real/Atletico false merge', () => {
    const d = evaluateFuzzyMatchPair({
      existingHome: 'Celta Vigo',
      existingAway: 'Atletico Madrid',
      incomingHome: 'Deportivo La Coruna',
      incomingAway: 'Real Madrid',
    });
    expect(d).toEqual({ safe: false, homeScore: 0, awayScore: 0, total: 0 });
  });

  it('blocks same-city / same-brand collisions (Real Madrid vs Atletico Madrid)', () => {
    const d = evaluateFuzzyMatchPair({
      existingHome: 'Real Madrid',
      existingAway: 'Barcelona',
      incomingHome: 'Atletico Madrid',
      incomingAway: 'Barcelona',
    });
    expect(d.safe).toBe(false);
    expect(d.homeScore).toBe(0);
    expect(d.awayScore).toBe(3);
  });

  it('blocks Manchester United vs Manchester City collision', () => {
    const d = evaluateFuzzyMatchPair({
      existingHome: 'Manchester United',
      existingAway: 'Chelsea',
      incomingHome: 'Manchester City',
      incomingAway: 'Chelsea',
    });
    expect(d.safe).toBe(false);
    expect(d.homeScore).toBe(0);
  });

  it('blocks Real Betis vs Real Sociedad collision', () => {
    const d = evaluateFuzzyMatchPair({
      existingHome: 'Real Betis',
      existingAway: 'Valencia',
      incomingHome: 'Real Sociedad',
      incomingAway: 'Valencia',
    });
    expect(d.safe).toBe(false);
  });

  it('blocks AC Milan vs Inter Milan style single-token collision', () => {
    const d = evaluateFuzzyMatchPair({
      existingHome: 'AC Milan',
      existingAway: 'Juventus',
      incomingHome: 'Inter Milan',
      incomingAway: 'Juventus',
    });
    expect(d.safe).toBe(false);
  });

  it('allows only unambiguous both-side exact/substring matches', () => {
    const d = evaluateFuzzyMatchPair({
      existingHome: 'FC Barcelona',
      existingAway: 'Real Madrid CF',
      incomingHome: 'Barcelona',
      incomingAway: 'Real Madrid',
    });
    expect(d.safe).toBe(true);
    expect(d.homeScore).toBe(2);
    expect(d.awayScore).toBe(2);
  });

  it('does not auto-merge ambiguous token-only same-team spelling variants', () => {
    // Safe by product rule: ambiguity => no automatic merge.
    const d = evaluateFuzzyMatchPair({
      existingHome: 'Atletico Madrid',
      existingAway: 'Barcelona',
      incomingHome: 'Atletico de Madrid',
      incomingAway: 'Barcelona',
    });
    expect(d.safe).toBe(false);
    expect(d.homeScore).toBe(1);
  });

  it('does not merge youth/reserve squads with the main team', () => {
    const cases = [
      { existingHome: 'Barcelona', existingAway: 'Real Madrid', incomingHome: 'Barcelona B', incomingAway: 'Real Madrid' },
      { existingHome: 'Real Madrid', existingAway: 'Sevilla', incomingHome: 'Real Madrid Castilla', incomingAway: 'Sevilla' },
      { existingHome: 'PSV', existingAway: 'Ajax', incomingHome: 'Jong PSV', incomingAway: 'Ajax' },
      { existingHome: 'Bayern Munich', existingAway: 'Borussia Dortmund', incomingHome: 'Bayern Munich II', incomingAway: 'Borussia Dortmund' },
      { existingHome: 'Спартак Москва', existingAway: 'Зенит', incomingHome: 'Спартак Москва 2', incomingAway: 'Зенит' },
      { existingHome: 'Manchester United', existingAway: 'Chelsea', incomingHome: 'Manchester United U21', incomingAway: 'Chelsea' },
    ];
    for (const c of cases) {
      const d = evaluateFuzzyMatchPair(c);
      expect(d.safe, JSON.stringify(c)).toBe(false);
    }
  });
});
