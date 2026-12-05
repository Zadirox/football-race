import { describe, expect, it } from 'vitest';
import { overlayViewer } from '@/lib/repo/season';

describe('overlayViewer', () => {
  it('does not leak another users personal fields', () => {
    const base = {
      me: { profileId: 'a', nickname: 'A', role: 'player', isPlayer: true },
      pending: { id: 'p1' },
      myLastClosedDayResult: { some: 'data' },
      players: [
        { profileId: 'a', nickname: 'A', isMe: true, avatarUrl: 'a.png', dice: { gold: 1 } },
        { profileId: 'b', nickname: 'B', isMe: false, avatarUrl: 'b.png', dice: { gold: 0 } },
      ],
      matches: [{ id: 'm1', myAnswered: 3 }],
      questions: [{ id: 'q1', myChoice: 'x', correctOption: null, distribution: null }],
      season: { id: 's1' },
    } as any;

    const out = overlayViewer(base, { profileId: 'b', nickname: 'B', role: 'player' } as any);

    expect(out.me?.profileId).toBe('b');
    expect(out.pending).toBeNull();
    expect(out.myLastClosedDayResult).toBeNull();
    expect(out.players.find((p: any) => p.profileId === 'a')?.isMe).toBe(false);
    expect(out.players.find((p: any) => p.profileId === 'b')?.isMe).toBe(true);
    expect(out.matches[0]?.myAnswered).toBe(0);
    expect(out.questions[0]?.myChoice).toBeNull();
  });
});
