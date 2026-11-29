import type { AchievementPrivacyMode } from '@/lib/types';

const ACHIEVEMENT_PRIVACY_MODES: readonly AchievementPrivacyMode[] = ['public', 'hidden', 'showcase_only'];

export function parseAchievementPrivacyMode(value: unknown): AchievementPrivacyMode {
  if (typeof value === 'string' && (ACHIEVEMENT_PRIVACY_MODES as readonly string[]).includes(value)) {
    return value as AchievementPrivacyMode;
  }
  throw new Error('Invalid achievement privacy mode');
}
