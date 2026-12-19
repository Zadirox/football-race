import { describe, expect, it } from 'vitest';
import { normalizeRarityWeights, rollCaseOutcome, caseDefinitionFor, rollTacticalItem, rollWeighted } from '@/lib/game/triumph-chests';

describe('triumph chest random helpers', () => {
  it('normalizes rarity weights by removing empty buckets', () => {
    const out = normalizeRarityWeights({ common: 40, rare: 35, epic: 20, legend: 5 } as Record<'common'|'rare'|'epic'|'legend', number>, new Set<'common'|'rare'|'epic'|'legend'>(['common','rare']));
    expect(out.common + out.rare + out.epic + out.legend).toBe(10000);
    expect(out.epic).toBe(0);
    expect(out.legend).toBe(0);
    expect(out.common).toBeGreaterThan(out.rare);
  });

  it('rollCaseOutcome respects level weights boundaries (deterministic random)', () => {
    const seq = [0, 0.2999, 0.3, 0.7499, 0.75, 0.9499, 0.95, 0.9999];
    const r = () => seq.shift() ?? 0;
    expect(rollCaseOutcome(1, r)).toBe('unlucky');
    expect(rollCaseOutcome(1, r)).toBe('unlucky');
    expect(rollCaseOutcome(1, r)).toBe('lucky');
    expect(rollCaseOutcome(1, r)).toBe('lucky');
    expect(rollCaseOutcome(1, r)).toBe('big_win');
    expect(rollCaseOutcome(1, r)).toBe('big_win');
    expect(rollCaseOutcome(1, r)).toBe('jackpot');
    expect(rollCaseOutcome(1, r)).toBe('jackpot');
  });

  it('case definitions match approved content', () => {
    expect(caseDefinitionFor(1, 'unlucky').contents).toEqual([]);
    expect(caseDefinitionFor(4, 'jackpot').contents).toEqual([
      { kind: 'dice', tier: 'gold', count: 3 },
      { kind: 'promotion_pack', level: 4, count: 1 },
      { kind: 'tactical', count: 2 },
    ]);
  });

  it('rollTacticalItem uses configured weights', () => {
    const picks: Record<string, number> = { shield: 0, 'second-chance': 0, cleanse: 0, trip: 0 };
    // deterministic sampler over range
    for (let i = 0; i < 10000; i++) {
      const k = rollTacticalItem(() => i / 10000);
      picks[k] = (picks[k] ?? 0) + 1;
    }
    expect(picks['shield']).toBe(3000);
    expect(picks['second-chance']).toBe(2500);
    expect(picks['cleanse']).toBe(2500);
    expect(picks['trip']).toBe(2000);
  });
});
