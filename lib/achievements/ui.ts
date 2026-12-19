import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import type { AchievementCategory, AchievementRewardKind, AchievementTier } from './types';
import type { AchievementGrantView, AchievementItemView, AchievementPrivacyMode, AchievementRewardView } from '@/lib/types';

export const ACHIEVEMENT_CATEGORY_ORDER: AchievementCategory[] = [
  'predictions',
  'board',
  'cards',
  'lineups',
  'activity',
  'competition',
  'secret',
];

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  predictions: 'Прогнозы и матчи',
  board: 'Поле и события',
  cards: 'Карточки и паки',
  lineups: 'Составы и бонусы',
  activity: 'Активность и сезон',
  competition: 'Соревнование и рейтинг',
  secret: 'Секретные',
};

export type AchievementCategoryGroup = {
  category: AchievementCategory;
  label: string;
  items: AchievementItemView[];
};

export function groupAchievementsByCategory(items: AchievementItemView[]): AchievementCategoryGroup[] {
  const byCategory = new Map<AchievementCategory, AchievementItemView[]>();
  for (const item of items) {
    const list = byCategory.get(item.category) ?? [];
    list.push(item);
    byCategory.set(item.category, list);
  }

  return ACHIEVEMENT_CATEGORY_ORDER
    .filter((category) => (byCategory.get(category)?.length ?? 0) > 0)
    .map((category) => ({
      category,
      label: ACHIEVEMENT_CATEGORY_LABELS[category],
      items: byCategory.get(category) ?? [],
    }));
}

export function visibleAchievementsForPrivacy(
  items: AchievementItemView[],
  privacyMode: AchievementPrivacyMode,
  showcaseAchievementIds?: readonly string[] | null,
): AchievementItemView[] {
  if (privacyMode === 'hidden') return [];
  if (privacyMode === 'showcase_only') {
    const allowed = new Set((showcaseAchievementIds ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0));
    return items.filter((item) => allowed.has(item.id));
  }
  return items;
}

export function isBigAchievementUnlock(
  grant: Pick<AchievementGrantView, 'tier'>,
  achievement?: Pick<AchievementItemView, 'secret'> | null,
): boolean {
  return grant.tier === 'gold' || grant.tier === 'diamond' || achievement?.secret === true;
}

export const ACHIEVEMENT_TIER_LABELS: Record<AchievementTier, string> = {
  bronze: 'Бронза',
  silver: 'Серебро',
  gold: 'Золото',
  diamond: 'Алмаз',
};

export function formatAchievementReward(reward: Pick<AchievementRewardView, 'kind' | 'amount'> | { kind: AchievementRewardKind; amount?: number }): string {
  switch (reward.kind) {
    case 'badge':
      return 'Значок';
    case 'points':
      return `+${reward.amount ?? 0} очков`;
    case 'pack':
      return 'Обычный пак';
    case 'valuable_pack':
      return 'Ценный пак';
    case 'cosmetic':
      return 'Косметика';
    case 'showcase':
      return 'Витрина';
    default:
      return 'Награда';
  }
}

export function achievementBadgeSrc(achievementId: string, tier?: AchievementTier | null): string {
  if (achievementId === SECRET_HUNTER_ID && tier) return `/art/reward/tiers/${tier}.svg`;
  return `/badges/achievements/${achievementId}.png`;
}
