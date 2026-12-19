import { describe, expect, it } from 'vitest';
import { triumphOpeningPresentation, type ChestTier } from '@/lib/game/triumph-opening-presentation';

describe('live upgrade presentation', () => {
  const tiers = ['professional', 'master', 'elite', 'legend'] as const;
  const pairs = tiers.flatMap((base, i) => tiers.slice(i + 1).map(final => [base, final] as const));
  it.each(pairs)('announces %s → %s, then only asks to open the confirmed tier', (base, final) => {
    const plan = triumphOpeningPresentation(base, final);
    expect(plan.upgrade).not.toBeNull();
    expect(plan.model).toEqual({ baseTier: final, finalTier: final });
    expect(plan.upgrade?.from.number).not.toBe(plan.upgrade?.to.number);
  });

  it.each<readonly [ChestTier, ChestTier]>([
    ['professional', 'professional'], ['master', 'master'], ['elite', 'elite'],
    ['legend', 'legend'], ['santa', 'santa'], ['legend', 'professional'],
  ])('does not announce an upgrade from %s to %s', (base, final) => {
    expect(triumphOpeningPresentation(base, final)).toEqual({
      tier: final,
      model: { baseTier: final, finalTier: final },
      upgrade: null,
    });
  });
});
