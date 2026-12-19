import type { TriumphRewardPublicDetails } from './triumph-chest-details';
import { getWinterOrdinaryCosmeticEntry } from './winter-cosmetic-catalog';

const slotLabel = { token: 'Фишка', dice: 'Облик кубика', trail: 'След', aura: 'Аура' } as const;
const slotImage = { token: 'token', dice: 'dice_skin', trail: 'frame', aura: 'aura' } as const;

export function projectSantaMandatoryBonus(receipt: {
  outcomeKind: string;
  seasonId: string | null;
  cosmeticItemId?: string | null;
  diceTier?: string | null;
  diceCount?: number | null;
}): TriumphRewardPublicDetails | null {
  const detail: Omit<TriumphRewardPublicDetails, 'guaranteed'> = {
    version: 'triumph-reward-details-v1', family: 'individuality_set', level: 2,
    possible: [], conditions: [], steps: [],
  };
  if (receipt.outcomeKind === 'gold_die' && receipt.seasonId && receipt.diceTier === 'gold' && receipt.diceCount === 1 && !receipt.cosmeticItemId) {
    return { ...detail, guaranteed: [{ text: 'Золотой кубик', imageKey: 'dice/gold', quantity: 1 }] };
  }
  if (receipt.outcomeKind !== 'cosmetic_item' || !receipt.cosmeticItemId || receipt.diceTier || receipt.diceCount) return null;
  const item = getWinterOrdinaryCosmeticEntry(receipt.cosmeticItemId);
  if (!item) return null;
  const name = item.nameRu.includes('?') ? slotLabel[item.slot] : item.nameRu;
  return { ...detail, guaranteed: [{ text: name, imageKey: `cosmetic/${slotImage[item.slot]}`, rarity: item.rarity, quantity: 1 }] };
}
