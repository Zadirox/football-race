import type { DiceTier } from './dice';
import { LARGE_SEASON_ROUTE } from './season-route';

type Division = Exclude<(typeof LARGE_SEASON_ROUTE.chapters)[number]['division'], 'amateur'>;
type CaseOutcome = 'unlucky' | 'lucky' | 'bigWin' | 'jackpot';
type CaseReward = Readonly<{
  dice: Partial<Record<DiceTier, number>>;
  ordinaryPacks?: number;
  promotionPacks?: number;
  tacticalItems?: number;
}>;

type PromotionRewards = Readonly<{
  pack: {
    cards: number;
    rarityWeights: Record<'common' | 'rare' | 'epic' | 'legendary', number>;
  };
  case: Record<CaseOutcome, CaseReward>;
  tacticalItems: number;
  draft: { picks: number; options: number };
  racerDice: Partial<Record<DiceTier, number>>;
}>;

export const PROMOTION_REWARD_RULES = {
  version: 'winter-promotion-v1',
  caseWeights: { unlucky: 30, lucky: 45, bigWin: 20, jackpot: 5 },
  // These packs cannot be granted until their collection is confirmed.
  caseOrdinaryPackCollection: null,
  divisions: {
    professional: {
      pack: { cards: 1, rarityWeights: { common: 40, rare: 35, epic: 20, legendary: 5 } },
      case: {
        unlucky: { dice: { wood: 1 } },
        lucky: { dice: { silver: 1 }, ordinaryPacks: 1 },
        bigWin: { dice: { gold: 1 }, ordinaryPacks: 2 },
        jackpot: { dice: { gold: 2 }, promotionPacks: 1 },
      },
      tacticalItems: 1,
      draft: { picks: 1, options: 3 },
      racerDice: { gold: 1 },
    },
    master: {
      pack: { cards: 1, rarityWeights: { common: 30, rare: 40, epic: 23, legendary: 7 } },
      case: {
        unlucky: { dice: { bronze: 1 } },
        lucky: { dice: { gold: 1 }, ordinaryPacks: 1 },
        bigWin: { dice: { gold: 1, silver: 1 }, ordinaryPacks: 2 },
        jackpot: { dice: { gold: 2 }, promotionPacks: 1, tacticalItems: 1 },
      },
      tacticalItems: 2,
      draft: { picks: 1, options: 4 },
      racerDice: { gold: 1, silver: 1 },
    },
    elite: {
      pack: { cards: 2, rarityWeights: { common: 25, rare: 38, epic: 28, legendary: 9 } },
      case: {
        unlucky: { dice: { bronze: 1 } },
        lucky: { dice: { gold: 1 }, ordinaryPacks: 1 },
        bigWin: { dice: { gold: 2 }, ordinaryPacks: 2 },
        jackpot: { dice: { gold: 3 }, promotionPacks: 1, tacticalItems: 1 },
      },
      tacticalItems: 2,
      draft: { picks: 1, options: 5 },
      racerDice: { gold: 2 },
    },
    legend: {
      pack: { cards: 2, rarityWeights: { common: 15, rare: 35, epic: 35, legendary: 15 } },
      case: {
        unlucky: { dice: { silver: 1 } },
        lucky: { dice: { gold: 1, bronze: 1 }, ordinaryPacks: 1 },
        bigWin: { dice: { gold: 2 }, ordinaryPacks: 3 },
        jackpot: { dice: { gold: 3 }, promotionPacks: 1, tacticalItems: 2 },
      },
      tacticalItems: 3,
      draft: { picks: 2, options: 5 },
      racerDice: { gold: 2, silver: 1 },
    },
  } satisfies Record<Division, PromotionRewards>,
} as const;
