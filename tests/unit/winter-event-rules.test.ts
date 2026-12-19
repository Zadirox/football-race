import { describe, expect, it } from 'vitest';
import { applySnowJam, leaderHuntSteps, WINTER_EVENT_RULES } from '@/lib/game/winter-event-rules';

describe('winter event rules', () => {
  it('rounds a snow jam up and preserves one step', () => {
    expect([1, 2, 3, 5, 6].map(applySnowJam)).toEqual([1, 1, 2, 3, 3]);
  });

  it('awards the larger leader-hunt move starting at a 15-cell gap', () => {
    expect([0, 14, 15, 16].map(leaderHuntSteps)).toEqual([1, 1, 4, 4]);
  });

  it('leaves unpublished reward pools unresolved', () => {
    expect(WINTER_EVENT_RULES.santa.rewardPool).toBeNull();
    expect(WINTER_EVENT_RULES.tree.rewardPool).toBeNull();
    expect(WINTER_EVENT_RULES.positionSwap.reward).toBeNull();
  });
});
