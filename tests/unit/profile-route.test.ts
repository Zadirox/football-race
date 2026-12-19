import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidElement } from 'react';
import { getViewer } from '@/lib/auth/session';
import ProfileCabinet from '@/app/(game)/profile/ProfileCabinet';
import MeProfilePage from '@/app/(game)/profile/me/page';
import PublicProfilePage from '@/app/(game)/profile/[id]/page';

vi.mock('@/lib/auth/session', () => ({ getViewer: vi.fn() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
}));
vi.mock('@/app/(game)/profile/ProfileCabinet', () => ({ default: vi.fn() }));

describe('profile entry routes', () => {
  beforeEach(() => vi.mocked(getViewer).mockReset());

  it('renders the authenticated profile in place using only verified identity', async () => {
    const viewer = { profileId: 'owner', nickname: 'Игрок', role: 'player' } as const;
    vi.mocked(getViewer).mockResolvedValue(viewer);
    const result = await MeProfilePage();
    expect(isValidElement(result)).toBe(true);
    expect(result.type).toBe(ProfileCabinet);
    expect(result.props).toEqual({ profileId: 'owner', verifiedViewer: viewer });
    expect(getViewer).toHaveBeenCalledTimes(1);
  });

  it('continues sending a guest to login', async () => {
    vi.mocked(getViewer).mockResolvedValue(null);
    await expect(MeProfilePage()).rejects.toThrow('redirect:/login');
  });

  it('keeps canonical profiles and does not treat the requested ID as authenticated', async () => {
    const result = await PublicProfilePage({ params: Promise.resolve({ id: 'public-profile' }) });
    expect(result.type).toBe(ProfileCabinet);
    expect(result.props).toEqual({ profileId: 'public-profile' });
    expect(getViewer).not.toHaveBeenCalled();
  });
});
