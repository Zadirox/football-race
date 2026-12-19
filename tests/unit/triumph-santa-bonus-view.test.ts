import { describe, expect, it } from 'vitest';
import { projectSantaMandatoryBonus } from '@/lib/game/triumph-santa-bonus-view';

describe('public projection for a confirmed Santa bonus', () => {
  it('uses the ordinary catalog, keeping lookup keys and ownership metadata private', () => {
    const result = projectSantaMandatoryBonus({ outcomeKind: 'cosmetic_item', seasonId: 'private-season', cosmeticItemId: 'dice-absolute-zero' });
    expect(result).toMatchObject({ version: 'triumph-reward-details-v1', level: 2, guaranteed: [{ imageKey: 'cosmetic/dice_skin', rarity: 'epic', quantity: 1 }] });
    expect(JSON.stringify(result)).not.toMatch(/dice-absolute-zero|private-season|\?\?/);
  });

  it('rejects unknown and exclusive cosmetics', () => {
    for (const id of ['frame-bronze', 'christmas-thief', 'unknown']) {
      expect(projectSantaMandatoryBonus({ outcomeKind: 'cosmetic_item', seasonId: 's', cosmeticItemId: id })).toBeNull();
    }
  });

  it('shows exactly one gold die, with an attached season and no cosmetic', () => {
    const receipt = { outcomeKind: 'gold_die', seasonId: 's', diceTier: 'gold', diceCount: 1 };
    expect(projectSantaMandatoryBonus(receipt)?.guaranteed).toEqual([{ text: 'Золотой кубик', imageKey: 'dice/gold', quantity: 1 }]);
    for (const invalid of [{ seasonId: null }, { diceTier: 'silver' }, { diceCount: 2 }, { cosmeticItemId: 'token-01' }]) {
      expect(projectSantaMandatoryBonus({ ...receipt, ...invalid })).toBeNull();
    }
  });
});
