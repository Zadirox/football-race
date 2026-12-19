import type { DiceTier } from '@/lib/game/dice';

const HOUR_MS = 60 * 60 * 1_000;

export const WINTER_EVENT_RULES = {
  version: 'winter-events-v1',
  metro: { code: '38', steps: [2, 4, 6], mayDecline: true, repeatTransfer: false },
  snowJam: { code: '39', divisor: 2, minimum: 1 },
  santa: { code: '40', rewardPool: null },
  tree: { code: '41', boxCount: 3, rewardPool: null },
  snowballs: { code: '42', rounds: 3, entryWindowMs: 24 * HOUR_MS },
  fireworks: { code: '43', extraSilverDiceOnNextExactPrediction: 1 },
  agent: { code: '44', cost: { gold: 1 }, cards: 1 },
  blackMarket: { code: '45', options: 3, picks: 1 },
  inspection: { code: '46', confiscatedItems: 1, emptyInventoryDelta: -1 },
  bank: { code: '47', termMs: 48 * HOUR_MS, bonusDice: { wood: 1 } },
  freeze: { code: '48', durationMs: 24 * HOUR_MS },
  casino: { code: '49', doubleWeight: 45, loseWeight: 55 },
  positionSwap: { code: '50', minDistance: 1, maxDistance: 8, reward: null },
  leaderHunt: { code: '51', gap: 15, leadingDelta: 4, baseDelta: 1 },
  iceMaze: { code: '52', width: 6, height: 6, durationMs: 25_000, lives: 2, deltas: [4, 2, -2] },
  christmasPost: { code: '53', players: 2, rewards: { clubPacks: 1, silverDice: 1 } },
  luxuryTax: { code: '54', tiersDown: 1 },
} as const;

/** The next roll is rounded upwards after halving. */
export function applySnowJam(roll: number): number {
  const { divisor, minimum } = WINTER_EVENT_RULES.snowJam;
  return Math.max(minimum, Math.ceil(roll / divisor));
}

export function leaderHuntSteps(gapToLeader: number): number {
  const { gap, leadingDelta, baseDelta } = WINTER_EVENT_RULES.leaderHunt;
  return gapToLeader >= gap ? leadingDelta : baseDelta;
}

export function luxuryTaxDiceTier(tier: DiceTier): DiceTier | undefined {
  const tiers: DiceTier[] = ['wood', 'bronze', 'silver', 'gold'];
  return tiers[tiers.indexOf(tier) - WINTER_EVENT_RULES.luxuryTax.tiersDown];
}

const WINTER_EVENT_NAMES: Record<string, string> = {
  '38': "Метро",
  '39': "Снежный затор",
  '40': "Секретный Санта",
  '41': "Новогодняя ёлка",
  '42': "Снежки",
  '43': "Праздничный салют",
  '44': "Футбольный агент",
  '45': "Чёрный рынок",
  '46': "Полицейский досмотр",
  '47': "Городской банк",
  '48': "Заморозка",
  '49': "Подпольное казино",
  '50': "Обмен позициями",
  '51': "Охота за лидером",
  '52': "Ледяной лабиринт",
  '53': "Рождественская почта",
  '54': "Налог на роскошь",
};

export function winterEventName(code: string | null): string | undefined {
  return code ? WINTER_EVENT_NAMES[code] : undefined;
}
