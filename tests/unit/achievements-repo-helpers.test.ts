import { describe, expect, it } from 'vitest';
import { achievementGrantKey } from '@/lib/achievements/evaluate';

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
