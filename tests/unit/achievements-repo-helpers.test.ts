import { describe, expect, it } from 'vitest';
import { achievementGrantKey } from '@/lib/achievements/evaluate';
import { canViewerSeeAchievements, parseAchievementPrivacyMode } from '@/lib/achievements/privacy';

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

describe('achievement privacy visibility', () => {
  it('hides achievements from other viewers when mode is hidden', () => {
    expect(canViewerSeeAchievements({ ownerId: 'u1', viewerId: 'u2', mode: 'hidden' })).toBe(false);
  });

  it('allows showcase view for other viewers when mode is showcase_only', () => {
    expect(canViewerSeeAchievements({ ownerId: 'u1', viewerId: 'u2', mode: 'showcase_only' })).toBe(true);
  });

  it('allows public view for other viewers', () => {
    expect(canViewerSeeAchievements({ ownerId: 'u1', viewerId: 'u2', mode: 'public' })).toBe(true);
  });

  it('always allows owner to view their own achievements', () => {
    expect(canViewerSeeAchievements({ ownerId: 'u1', viewerId: 'u1', mode: 'hidden' })).toBe(true);
    expect(canViewerSeeAchievements({ ownerId: 'u1', viewerId: 'u1', mode: 'showcase_only' })).toBe(true);
  });
});
