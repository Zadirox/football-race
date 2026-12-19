import { createElement } from 'react';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/auth/session';
import ProfileCabinet from '../ProfileCabinet';

export default async function MeProfilePage() {
  const viewer = await getViewer();
  if (!viewer?.profileId) redirect('/login');

  // Render the verified viewer in place. The former RSC redirect performed a
  // second navigation while the shared game layout was still hydrating.
  return createElement(ProfileCabinet, { profileId: viewer.profileId, verifiedViewer: viewer });
}
