export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'diamond';
export type AchievementScope = 'lifetime' | 'seasonal';
export type AchievementKind = 'progressive' | 'one_off';
export type AchievementCategory = 'predictions' | 'board' | 'cards' | 'lineups' | 'activity' | 'competition' | 'secret';
export type AchievementRewardKind = 'badge' | 'points' | 'pack' | 'valuable_pack' | 'cosmetic' | 'showcase';

export type AchievementReward = { kind: AchievementRewardKind; amount?: number; note?: string };
export type AchievementTierDef = { tier: AchievementTier; threshold: number; reward: AchievementReward };
export type AchievementDef = {
  id: string;
  category: AchievementCategory;
  kind: AchievementKind;
  scope: AchievementScope;
  secret: boolean;
  title: string;
  description: string;
  tiers: AchievementTierDef[];
  retroactive: 'yes' | 'no' | 'partial';
  metric: string;
};
