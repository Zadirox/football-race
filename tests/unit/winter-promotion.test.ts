import { describe, expect, it } from 'vitest';
import { PROMOTION_REWARD_RULES } from '@/lib/game/winter-promotion-rules';

describe('winter promotion reward configuration', () => {
  it('uses the approved case odds and reserves the unknown ordinary pack collection', () => {
    expect(PROMOTION_REWARD_RULES.caseWeights).toEqual({ unlucky: 30, lucky: 45, bigWin: 20, jackpot: 5 });
    expect(PROMOTION_REWARD_RULES.caseOrdinaryPackCollection).toBeNull();
    for (const { pack, case: outcomes, draft } of Object.values(PROMOTION_REWARD_RULES.divisions)) {
      expect(Object.values(pack.rarityWeights).reduce((total, weight) => total + weight, 0)).toBe(100);
      expect(Object.values(outcomes).every((outcome) => Object.keys(outcome.dice).length > 0)).toBe(true);
      expect(draft.picks).toBeLessThan(draft.options);
    }
  });
});
