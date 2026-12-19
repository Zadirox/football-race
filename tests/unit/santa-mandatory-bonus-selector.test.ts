import { describe, expect, it } from 'vitest';
import { TRIUMPH_CHEST_CONFIG } from '@/lib/game/triumph-chests';
import {
  pickMandatoryCosmeticBonusItem,
  resolveMandatoryCosmeticBonusPolicy,
  santaGiftMandatoryBonusLevel2Policy,
} from '@/lib/repo/winter-cosmetics';
import type { WinterOrdinaryCosmeticEntry } from '@/lib/game/winter-cosmetic-catalog';

const sample: WinterOrdinaryCosmeticEntry[] = [
  { id: 'token-01', slot: 'token', rarity: 'rare', nameRu: 'r1' },
  { id: 'token-02', slot: 'token', rarity: 'epic', nameRu: 'e1' },
  { id: 'token-03', slot: 'token', rarity: 'legendary', nameRu: 'l1' },
  { id: 'token-04', slot: 'token', rarity: 'mythic', nameRu: 'm1' },
];

describe('Santa mandatory bonus selector (Stage 04.5.3 A1)', () => {
  it('uses canonical Individuality Set level II weights (40/36/19/5)', () => {
    const policy = santaGiftMandatoryBonusLevel2Policy();
    expect(policy.kind).toBe('explicit_rarity_weights');
    if (policy.kind !== 'explicit_rarity_weights') return;
    expect(policy.rarityWeightsBp).toEqual({ rare: 4000, epic: 3600, legendary: 1900, mythic: 500 });
    expect(policy.rarityWeightsBp).toEqual(TRIUMPH_CHEST_CONFIG.divisions.master.individualityWeightsBp);
  });

  it('real Santa source resolves to level II policy by default (no test_uniform)', () => {
    const policy = resolveMandatoryCosmeticBonusPolicy({ kind: 'santa_gift_bonus', id: 'ny2027:profile:first_gift_bonus' });
    expect(policy).toEqual(santaGiftMandatoryBonusLevel2Policy());
  });

  it('test fixture keeps test default but Santa rejects test_uniform', () => {
    expect(resolveMandatoryCosmeticBonusPolicy({ kind: 'test_fixture', id: 't1' })).toEqual({ kind: 'test_uniform' });
    expect(() => resolveMandatoryCosmeticBonusPolicy({ kind: 'santa_gift_bonus', id: 's1' }, { kind: 'test_uniform' })).toThrow();
  });

  it('selects rarity by deterministic boundaries (rare/epic/legendary/mythic)', () => {
    const policy = santaGiftMandatoryBonusLevel2Policy();
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0 }).rarity).toBe('rare');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.3999 }).rarity).toBe('rare');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.4 }).rarity).toBe('epic');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.7599 }).rarity).toBe('epic');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.76 }).rarity).toBe('legendary');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.9499 }).rarity).toBe('legendary');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.95 }).rarity).toBe('mythic');
    expect(pickMandatoryCosmeticBonusItem({ available: sample, policy, random: () => 0.9999 }).rarity).toBe('mythic');
  });

  it('skips empty rarity group by renormalization and picks an available rarity', () => {
    const policy = santaGiftMandatoryBonusLevel2Policy();
    const noMythic = sample.filter((x) => x.rarity !== 'mythic');
    // mythic bucket would be selected at 0.95+, but mythic is empty => renormalized weights exclude it.
    const picked = pickMandatoryCosmeticBonusItem({ available: noMythic, policy, random: () => 0.99 });
    expect(['rare', 'epic', 'legendary']).toContain(picked.rarity);
    expect(picked.rarity).not.toBe('mythic');
  });

  it('when only one non-empty rarity remains, it is selected deterministically', () => {
    const policy = santaGiftMandatoryBonusLevel2Policy();
    const onlyLegendary = sample.filter((x) => x.rarity === 'legendary');
    expect(pickMandatoryCosmeticBonusItem({ available: onlyLegendary, policy, random: () => 0 }).id).toBe('token-03');
    expect(pickMandatoryCosmeticBonusItem({ available: onlyLegendary, policy, random: () => 0.99 }).id).toBe('token-03');
  });

  it('throws on empty available pool (invalid config/caller state)', () => {
    const policy = santaGiftMandatoryBonusLevel2Policy();
    expect(() => pickMandatoryCosmeticBonusItem({ available: [], policy, random: () => 0 })).toThrow();
  });
});
