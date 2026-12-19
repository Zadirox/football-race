import type { Viewer } from '@/lib/auth/session';

/**
 * The private /profile/me entry supplies verifiedViewer. Never infer this
 * permission from a public route's [id] or from the absence of a season row.
 */
export function verifiedNonparticipantRole(
  profileId: string,
  verifiedViewer?: Pick<Viewer, 'profileId' | 'role'>,
): 'admin' | 'spectator' | null {
  if (!verifiedViewer || verifiedViewer.profileId !== profileId) return null;
  const { role } = verifiedViewer;
  return role === 'admin' || role === 'spectator' ? role : null;
}
