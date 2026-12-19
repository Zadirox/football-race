'use client';
import { usePathname } from 'next/navigation';
import type { VisibleGameUpdate } from '../../lib/game/update-release-state';
import { UpdateCenter } from './UpdateCenter';

/** Used in the existing authenticated Header; the normal UI cannot request drafts. */
export function GameUpdateEntry({ profileId, releases }: { profileId: string; releases: readonly VisibleGameUpdate[] }) {
  const pathname = usePathname();
  return <UpdateCenter key={profileId} profileId={profileId} releases={releases} automatic={pathname === '/'} />;
}
