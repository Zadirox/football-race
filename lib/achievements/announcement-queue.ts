import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import type { AchievementGrantView } from '@/lib/types';

export function achievementAnnouncementQueue(items: readonly AchievementGrantView[], seen: ReadonlySet<string>) {
  const deduped = new Map<string, AchievementGrantView>();
  for (const grant of items) {
    if (!grant.isNew || seen.has(grant.id) ||
        (grant.achievementId === SECRET_HUNTER_ID && grant.tier === 'diamond' && grant.reward.kind === 'cosmetic')) continue;
    deduped.set(grant.id, grant);
  }
  // Oldest first: simultaneous rewards retain the server's stable tie order.
  return Array.from(deduped.values()).reverse();
}
