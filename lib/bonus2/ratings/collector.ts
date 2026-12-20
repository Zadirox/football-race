export type CollectorRatingRulesVersion = 'b4_collector_rating_v1';
export const COLLECTOR_RATING_RULES_VERSION: CollectorRatingRulesVersion = 'b4_collector_rating_v1';

export type CollectorOwnershipInput = {
  canonicalPlayerKey: string | null; // B3 canonical identity; null means unresolved
  owned: boolean;
  sourceCardId?: string;
};

export type CollectorCatalogInput = {
  canonicalPlayerKey: string;
};

export type CollectorRatingRow = {
  profileId: string;
  uniqueOwned: number;
  uniqueCatalog: number;
  unresolvedOwned: number;
  collectorScore: number | null; // 0..100
  preliminary: boolean; // true when unresolved mapping affects completeness
  status: 'ready' | 'preliminary';
};

export function canonicalKeyForCard(input: { canonicalPlayerKey?: string | null; fallbackPlayerKey?: string | null }): string | null {
  const c = (input.canonicalPlayerKey ?? '').trim();
  if (c) return c;
  const f = (input.fallbackPlayerKey ?? '').trim();
  return f || null;
}

export function computeCollectorRating(input: {
  profileId: string;
  owned: CollectorOwnershipInput[];
  catalog: CollectorCatalogInput[];
}): CollectorRatingRow {
  const catalogKeys = new Set<string>();
  for (const c of input.catalog) {
    const k = c.canonicalPlayerKey.trim();
    if (k) catalogKeys.add(k);
  }

  const ownedKeys = new Set<string>();
  let unresolvedOwned = 0;
  for (const o of input.owned) {
    if (!o.owned) continue;
    const k = (o.canonicalPlayerKey ?? '').trim();
    if (!k) {
      unresolvedOwned += 1;
      continue;
    }
    // Do not merge doubtful matches: caller must pass null for doubtful/unresolved.
    ownedKeys.add(k);
  }

  // Count only keys that exist in catalog to avoid inflation from stale/orphan keys.
  let uniqueOwned = 0;
  for (const k of ownedKeys) {
    if (catalogKeys.has(k)) uniqueOwned += 1;
  }

  const uniqueCatalog = catalogKeys.size;
  const collectorScore = uniqueCatalog > 0 ? (uniqueOwned / uniqueCatalog) * 100 : null;
  const preliminary = unresolvedOwned > 0;
  return {
    profileId: input.profileId,
    uniqueOwned,
    uniqueCatalog,
    unresolvedOwned,
    collectorScore,
    preliminary,
    status: preliminary ? 'preliminary' : 'ready',
  };
}

export function sortCollectorRatingRows<T extends CollectorRatingRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const as = a.collectorScore ?? -1;
    const bs = b.collectorScore ?? -1;
    if (bs !== as) return bs - as;
    if (b.uniqueOwned !== a.uniqueOwned) return b.uniqueOwned - a.uniqueOwned;
    if (a.unresolvedOwned !== b.unresolvedOwned) return a.unresolvedOwned - b.unresolvedOwned; // fewer unresolved first
    return a.profileId.localeCompare(b.profileId);
  });
}
