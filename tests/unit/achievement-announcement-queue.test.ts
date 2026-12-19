import { expect, it } from 'vitest';
import { achievementAnnouncementQueue } from '@/lib/achievements/announcement-queue';
import type { AchievementGrantView } from '@/lib/types';

const grant = (id: string, extra: Partial<AchievementGrantView> = {}): AchievementGrantView => ({
  id, achievementId: 'fixture', tier: 'bronze', seasonId: null, reward: { kind: 'badge' },
  grantedAt: '2026-12-19T00:00:00Z', seenAt: null, isNew: true, ...extra,
});
it('фильтрует повторы, не подменяет отдельную сцену и показывает старшие по времени раньше', () => {
  const items = [grant('b'), grant('b'), grant('a'), grant('seen', { isNew: false }), grant('local'),
    grant('film', { achievementId: 'secret_hunter', tier: 'diamond', reward: { kind: 'cosmetic' } })];
  expect(achievementAnnouncementQueue(items, new Set(['local'])).map(x => x.id)).toEqual(['a', 'b']);
});
