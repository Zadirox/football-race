import { describe, expect, it } from 'vitest';
import { formatAchievementReward, groupAchievementsByCategory, isBigAchievementUnlock, visibleAchievementsForPrivacy } from '@/lib/achievements/ui';
import type { AchievementItemView } from '@/lib/types';

function makeItem(overrides: Partial<AchievementItemView>): AchievementItemView {
  return {
    id: 'a1',
    category: 'predictions',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'A',
    description: 'D',
    metric: 'm',
    retroactive: 'yes',
    progress: 0,
    highestTier: null,
    tiers: [],
    unlockedAt: null,
    isNew: false,
    ...overrides,
  };
}

describe('achievements ui helpers', () => {
  it('groups achievements by category', () => {
    const items = [
      makeItem({ id: 'p1', category: 'predictions' }),
      makeItem({ id: 'b1', category: 'board' }),
      makeItem({ id: 'p2', category: 'predictions' }),
    ];
    const groups = groupAchievementsByCategory(items);
    expect(groups[0]?.category).toBeTruthy();
    expect(groups.find((g) => g.category === 'predictions')?.items).toHaveLength(2);
    expect(groups.find((g) => g.category === 'board')?.items).toHaveLength(1);
  });

  it('hides achievements when privacy is hidden', () => {
    const items = [makeItem({ id: 'p1' })];
    expect(visibleAchievementsForPrivacy(items, 'hidden')).toEqual([]);
  });

  it('filters achievements safely by privacy mode', () => {
    const items = [makeItem({ id: 'p1' }), makeItem({ id: 'p2', secret: true, highestTier: null })];
    expect(visibleAchievementsForPrivacy(items, 'public')).toHaveLength(2);
    expect(visibleAchievementsForPrivacy(items, 'hidden')).toEqual([]);
    expect(visibleAchievementsForPrivacy(items, 'showcase_only')).toEqual([]);
    expect(visibleAchievementsForPrivacy(items, 'showcase_only', ['p2'])).toEqual([items[1]]);
  });

  it('treats gold/diamond and rare secret unlocks as big celebration', () => {
    const secretAchievement = makeItem({ id: 's1', secret: true });
    const normalAchievement = makeItem({ id: 'n1', secret: false });

    expect(isBigAchievementUnlock({ tier: 'gold' }, normalAchievement)).toBe(true);
    expect(isBigAchievementUnlock({ tier: 'diamond' }, normalAchievement)).toBe(true);
    expect(isBigAchievementUnlock({ tier: 'bronze' }, normalAchievement)).toBe(false);
    expect(isBigAchievementUnlock({ tier: 'silver' }, normalAchievement)).toBe(false);
    expect(isBigAchievementUnlock({ tier: 'silver' }, secretAchievement)).toBe(true);
    expect(isBigAchievementUnlock({ tier: 'bronze' }, null)).toBe(false);
  });

  it('formats rewards in plain Russian', () => {
    expect(formatAchievementReward({ kind: 'badge' })).toBe('Значок');
    expect(formatAchievementReward({ kind: 'points', amount: 25 })).toBe('+25 очков');
    expect(formatAchievementReward({ kind: 'pack', amount: 1 })).toBe('Обычный пак');
    expect(formatAchievementReward({ kind: 'valuable_pack', amount: 1 })).toBe('Ценный пак');
    expect(formatAchievementReward({ kind: 'cosmetic' })).toBe('Косметика');
    expect(formatAchievementReward({ kind: 'showcase' })).toBe('Витрина');
  });

  it('builds achievement badge src by id', async () => {
    const { achievementBadgeSrc } = await import('@/lib/achievements/ui');
    expect(achievementBadgeSrc('predictor')).toBe('/badges/achievements/predictor.png');
  });
});
