export type ManagerRatingRulesVersion = 'b4_manager_rating_v1';
export const MANAGER_RATING_RULES_VERSION: ManagerRatingRulesVersion = 'b4_manager_rating_v1';
export const MANAGER_MIN_FINALIZED_SLOTS = 20;

export type ManagerSlotStatus = 'finalized' | 'pending' | 'not_participated' | 'unused' | 'manual_review';

export type ManagerSlotInput = {
  slotId: string;
  status: ManagerSlotStatus;
  finalizedMultiplier?: 0 | 1 | 1.5 | 2 | number | null;
};

export type ManagerRatingRow = {
  profileId: string;
  finalizedSlots: number;
  accountedSlots: number; // same as finalizedSlots for score denominator (only finalized counted)
  sumFinalizedMultipliers: number;
  managerScore: number | null; // 0..100
  calibration: boolean;
  status: 'calibration' | 'rated';
  minSlots: number;
};

export function isFinalizedMultiplier(value: unknown): value is 0 | 1 | 1.5 | 2 {
  return value === 0 || value === 1 || value === 1.5 || value === 2;
}

export function summarizeManagerSlots(slots: ManagerSlotInput[]): { finalizedSlots: number; sumFinalizedMultipliers: number; invalid: string[] } {
  let finalizedSlots = 0;
  let sumFinalizedMultipliers = 0;
  const invalid: string[] = [];
  for (const slot of slots) {
    if (slot.status !== 'finalized') continue;
    // Only finalized accounted slots.
    if (!isFinalizedMultiplier(slot.finalizedMultiplier)) {
      invalid.push(slot.slotId);
      continue;
    }
    finalizedSlots += 1;
    sumFinalizedMultipliers += slot.finalizedMultiplier;
  }
  return { finalizedSlots, sumFinalizedMultipliers, invalid };
}

export function computeManagerScore(sumFinalizedMultipliers: number, finalizedSlots: number): number | null {
  if (finalizedSlots <= 0) return null;
  // ManagerScore = sum / (2 * N) * 100
  return (sumFinalizedMultipliers / (2 * finalizedSlots)) * 100;
}

export function buildManagerRatingRow(profileId: string, slots: ManagerSlotInput[], minSlots = MANAGER_MIN_FINALIZED_SLOTS): ManagerRatingRow & { invalidSlotIds: string[] } {
  const { finalizedSlots, sumFinalizedMultipliers, invalid } = summarizeManagerSlots(slots);
  const calibration = finalizedSlots < minSlots;
  return {
    profileId,
    finalizedSlots,
    accountedSlots: finalizedSlots,
    sumFinalizedMultipliers,
    managerScore: computeManagerScore(sumFinalizedMultipliers, finalizedSlots),
    calibration,
    status: calibration ? 'calibration' : 'rated',
    minSlots,
    invalidSlotIds: invalid,
  };
}

export function sortManagerRatingRows<T extends ManagerRatingRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const as = a.managerScore ?? -1;
    const bs = b.managerScore ?? -1;
    if (bs !== as) return bs - as;
    if (b.finalizedSlots !== a.finalizedSlots) return b.finalizedSlots - a.finalizedSlots;
    if (b.sumFinalizedMultipliers !== a.sumFinalizedMultipliers) return b.sumFinalizedMultipliers - a.sumFinalizedMultipliers;
    return a.profileId.localeCompare(b.profileId);
  });
}

export const MANAGER_SLOT_SEMANTICS = {
  finalized: 'Слот учтён: есть финальный доказанный результат матча/выступления (включая доказанный x0).',
  pending: 'Предварительный/неопределённый результат: не считается поражением и не входит в рейтинг до финализации.',
  not_participated: 'Достоверно подтверждено неучастие футболиста: если результат финализирован как x0, слот учитывается как финальный x0; иначе pending.',
  unused: 'Слот не использован/не заполнен: не учитывается в рейтинге Менеджера.',
  manual_review: 'Ручная проверка: не учитывается до финального решения.',
} as const;
