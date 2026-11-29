import { describe, expect, it } from 'vitest';
import { achievementGrantKey } from '@/lib/achievements/evaluate';
import { parseAchievementPrivacyMode } from '@/lib/achievements/privacy';

describe('achievement privacy mode parsing', () => {
  it('accepts known modes and rejects unknown', () => {
    expect(parseAchievementPrivacyMode('public')).toBe('public');
    expect(parseAchievementPrivacyMode('hidden')).toBe('hidden');
    expect(parseAchievementPrivacyMode('showcase_only')).toBe('showcase_only');
    expect(() => parseAchievementPrivacyMode('nope')).toThrow();
  });
});

describe('achievement grant key', () => {
  it('is stable for same user, achievement, tier, season scope', () => {
    expect(achievementGrantKey({ profileId:'p', achievementId:'a', tier:'gold', seasonId:'s' })).toBe('p:a:gold:s');
  });

  it('uses zero-uuid scope for lifetime season', () => {
    expect(achievementGrantKey({ profileId: 'p', achievementId: 'a', tier: 'gold', seasonId: null })).toBe(
      'p:a:gold:00000000-0000-0000-0000-000000000000'
    );
  });
});
