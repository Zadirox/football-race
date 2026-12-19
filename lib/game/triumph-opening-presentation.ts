export type ChestTier = 'professional' | 'master' | 'elite' | 'legend' | 'santa';

const ranks = {
  professional: { number: 'I', label: 'Профессионал', rank: 1 },
  master: { number: 'II', label: 'Мастер', rank: 2 },
  elite: { number: 'III', label: 'Элита', rank: 3 },
  legend: { number: 'IV', label: 'Легенда', rank: 4 },
} as const;

/** Presentation only: never determines whether an authoritative upgrade occurred. */
export function triumphOpeningPresentation(base: ChestTier, final: ChestTier) {
  const from = base === 'santa' ? null : ranks[base];
  const to = final === 'santa' ? null : ranks[final];
  return {
    tier: final,
    model: { baseTier: final, finalTier: final },
    upgrade: from && to && from.rank < to.rank ? { from, to } : null,
  };
}
