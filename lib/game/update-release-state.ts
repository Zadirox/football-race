export type UpdateMedia = Readonly<{ src: string; alt: string; type?: 'image' | 'video'; poster?: string; preload?: 'none' | 'metadata' | 'auto'; model?: string; credit?: string; fallback?: Readonly<{src: string; alt: string; credit: string}> }>;
export type UpdateSection = Readonly<{
  id: string; eyebrow: string; title: string; paragraphs: readonly string[];
  layout: 'vista' | 'detail' | 'display' | 'letter' | 'route' | 'locker' | 'score' | 'end'; media?: readonly UpdateMedia[];
}>;
export type GameUpdatePublication = 'draft' | 'published' | 'withdrawn';
export type GameUpdate = Readonly<{
  id: string; title: string; label: string; intro?: string; publication: 'draft' | 'published'; publishedAt: string | null;
  cover: Readonly<{ src: string; alt: string; credit?: string; fallback?: Readonly<{src: string; alt: string; credit: string}> }>; theme: 'winter' | 'matchday'; soundtrack?: string; sections: readonly UpdateSection[];
}>;

/** Server-resolved visible release for the current viewer. */
export type VisibleGameUpdate = GameUpdate & Readonly<{
  status: GameUpdatePublication;
  publishedAtIso: string | null;
  sortOrder: number;
  seenAt: string | null;
}>;

export function publishedUpdates(releases: readonly GameUpdate[], now: number): GameUpdate[] {
  return releases.filter(r => r.publication === 'published' && r.publishedAt && Date.parse(r.publishedAt) <= now)
    .sort((a,b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!) || a.id.localeCompare(b.id));
}
export function updateSeenKey(profileId: string, releaseId: string): string {
  return `footballrace:update-seen:v1:${encodeURIComponent(profileId)}:${encodeURIComponent(releaseId)}`;
}

/** Isolated policy: a presentation counts as seen when the user deliberately closes/skips/completes it. */
export function shouldMarkUpdateSeenOnClose(reason: 'close' | 'complete' | 'skip'): boolean {
  return reason === 'close' || reason === 'complete' || reason === 'skip';
}
