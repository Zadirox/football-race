import { describe, expect, it } from 'vitest';
import { canLineupCardPlayMatch, getLineupCardMatchSide, isClubContestMatch } from '@/lib/game/lineup-eligibility';

describe('lineup eligibility: domestic cups and club contests', () => {
  it('recognizes Turkish Cup as a club contest', () => {
    expect(isClubContestMatch({ leagueCode: 'TRC' })).toBe(true);
  });

  it('allows a Galatasaray club card on a Turkish Cup match', () => {
    const card = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-gs',
      clubName: 'Galatasaray',
      nationality: 'TR',
    };
    const match = {
      homeName: 'Галатасарай',
      awayName: 'Muş Sport Klübü',
      leagueCode: 'TRC',
    };

    expect(getLineupCardMatchSide(card, match)).toBe('home');
    expect(canLineupCardPlayMatch(card, match)).toBe(true);
  });

  it('rejects a non-matching club card on a Turkish Cup match', () => {
    const card = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-fb',
      clubName: 'Fenerbahce',
      nationality: 'TR',
    };
    const match = {
      homeName: 'Галатасарай',
      awayName: 'Muş Sport Klübü',
      leagueCode: 'TRC',
    };

    expect(canLineupCardPlayMatch(card, match)).toBe(false);
  });

  it('allows club cards for both whitelisted sides in a domestic cup', () => {
    const homeCard = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-ars',
      clubName: 'Arsenal',
      nationality: 'GB',
    };
    const awayCard = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-che',
      clubName: 'Chelsea',
      nationality: 'GB',
    };
    const match = { homeName: 'Arsenal', awayName: 'Chelsea', leagueCode: 'FAC' };

    expect(getLineupCardMatchSide(homeCard, match)).toBe('home');
    expect(getLineupCardMatchSide(awayCard, match)).toBe('away');
  });

  it('keeps existing domestic league eligibility working', () => {
    const card = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-city',
      clubName: 'Manchester City',
      nationality: 'GB',
    };
    const match = { homeName: 'Manchester City', awayName: 'Arsenal', leagueCode: 'PL' };
    expect(canLineupCardPlayMatch(card, match)).toBe(true);
  });

  it('does not treat national matches as club contests', () => {
    expect(isClubContestMatch({ leagueCode: 'UNL' })).toBe(false);
    expect(isClubContestMatch({ leagueCode: 'EC' })).toBe(false);
    expect(isClubContestMatch({ leagueCode: 'WC' })).toBe(false);
  });

  it('rejects club cards on national matches', () => {
    const clubCard = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-gs',
      clubName: 'Galatasaray',
      nationality: 'TR',
    };
    const match = { homeName: 'Turkey', awayName: 'Georgia', leagueCode: 'EC' };
    expect(canLineupCardPlayMatch(clubCard, match)).toBe(false);
  });

  it('allows a club card when match code is unknown but sides are whitelisted clubs (defensive fallback)', () => {
    const card = {
      setKind: 'club' as const,
      nationalTeam: '',
      nationalTeamSlug: null,
      clubId: 'club-gs',
      clubName: 'Galatasaray',
      nationality: 'TR',
    };
    const match = {
      homeName: 'Galatasaray',
      awayName: 'Muş Spor Kulübü',
      leagueCode: 'UNKNOWN_CUP',
    };

    expect(canLineupCardPlayMatch(card, match)).toBe(true);
    expect(getLineupCardMatchSide(card, match)).toBe('home');
  });
});
