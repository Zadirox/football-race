'use client';
import { usePathname } from 'next/navigation';
import type { VisibleGameUpdate } from '../../lib/game/update-release-state';
import { UpdateCenter } from './UpdateCenter';
import { lineOfFieldUpdate } from '@/lib/game/update-releases';

const demoReleases = [lineOfFieldUpdate] as const;

/** Used in the existing authenticated Header; the normal UI cannot request drafts. */
export function GameUpdateEntry({ profileId, releases, demo = false }: { profileId: string; releases: readonly VisibleGameUpdate[]; demo?: boolean }) {
  const pathname = usePathname();
  return <UpdateCenter key={profileId} profileId={profileId} releases={demo ? demoReleases : releases} automatic={!demo && pathname === '/'} qa={demo} />;
}
