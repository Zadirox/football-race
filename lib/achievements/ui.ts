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

const B6_TIERED_IDS = new Set(['form_spark', 'match_of_life', 'hot_hand_manager', 'precise_choice', 'team_balance']);
const ART3_TIERED_IDS = new Set([
  'coach', 'collector', 'exact_score', 'full_team', 'matchday_participant', 'pack_opener', 'predictor',
  'present', 'rare_find', 'risk_taker', 'sniper', 'streak', 'tactician', 'traveler',
]);

export function achievementBadgeSrc(achievementId: string, tier?: AchievementTier | null): string {
  if (achievementId === SECRET_HUNTER_ID && tier) return `/art/reward/tiers/${tier}.svg`;
  // B7.6: per-tier emblems (ART-2.1 + ART-3). Static webp only (no Blender/GLB/WebGL).
  if (tier && B6_TIERED_IDS.has(achievementId)) return `/assets/achievements/b6/${achievementId}/${tier}.webp`;
  if (tier && ART3_TIERED_IDS.has(achievementId)) return `/assets/achievements/tiered/${achievementId}/${tier}.webp`;
  // Fallback for B6 without tier: show bronze emblem (no legacy png exists).
  if (B6_TIERED_IDS.has(achievementId)) return `/assets/achievements/b6/${achievementId}/bronze.webp`;
  return `/badges/achievements/${achievementId}.png`;
}
