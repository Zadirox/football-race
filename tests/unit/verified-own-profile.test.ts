import { describe, expect, it } from 'vitest';
import { verifiedNonparticipantRole } from '@/lib/game/verified-own-profile';

describe('own profile outside season participation', () => {
  it.each(['spectator', 'admin'] as const)('allows verified own %s identity', (role) => {
    expect(verifiedNonparticipantRole('self', { profileId: 'self', role })).toBe(role);
  });
  it('does not use a public ID as proof of identity', () => {
    expect(verifiedNonparticipantRole('unknown')).toBeNull();
    expect(verifiedNonparticipantRole('other', { profileId: 'self', role: 'admin' })).toBeNull();
  });
  it('keeps the existing logic for a player without a season entry', () => {
    expect(verifiedNonparticipantRole('self', { profileId: 'self', role: 'player' })).toBeNull();
  });
});
