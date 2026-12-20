import { canonicalTeamKey as canonicalTeamKeyFromNames, isKnownTeamName } from './team-names';

export { isKnownTeamName };

export type CanonicalMatchKeyResult = {
  key: string | null;
  homeKey: string | null;
  awayKey: string | null;
  suspicious: boolean;
  reason: string | null;
};

export function canonicalTeamKey(name: string | null | undefined): string | null {
  return canonicalTeamKeyFromNames(name);
}

export function canonicalMatchKey(input: { homeName: string | null | undefined; awayName: string | null | undefined }): CanonicalMatchKeyResult {
  const homeKey = canonicalTeamKeyFromNames(input.homeName);
  const awayKey = canonicalTeamKeyFromNames(input.awayName);

  if (!homeKey || !awayKey) {
    const unknownSide = !homeKey ? 'home' : 'away';
    const unknownName = (!homeKey ? input.homeName : input.awayName) ?? '';
    return {
      key: null,
      homeKey,
      awayKey,
      suspicious: true,
      reason: `unknown_team:${unknownSide}:${String(unknownName).trim()}`,
    };
  }

  return {
    key: `${homeKey}::${awayKey}`,
    homeKey,
    awayKey,
    suspicious: false,
    reason: null,
  };
}

export function isSuspiciousMatch(input: { homeName: string | null | undefined; awayName: string | null | undefined }): boolean {
  return canonicalMatchKey(input).suspicious;
}

/**
 * HOTFIX 047.3: conservative fuzzy name normalization for sync dedup.
 * Uses only basic normalization (no alias dictionary) because dedup must not
 * guess across ambiguous names.
 */
export function normalizeMatchTeamName(name: string | null | undefined): string {
  return String(name ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .trim();
}

export type TeamNameSimilarityScore = 0 | 1 | 2 | 3;

/**
 * HOTFIX 047.3: conservative team-name similarity.
 * 3 = exact, 2 = one contains other, 1 = >=2 shared tokens, 0 = no safe match.
 * One shared generic token ("madrid", "manchester", "real", "united") is NOT enough.
 */
export function teamNameSimilarityScore(aRaw: string | null | undefined, bRaw: string | null | undefined): TeamNameSimilarityScore {
  const a = normalizeMatchTeamName(aRaw);
  const b = normalizeMatchTeamName(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 3;
  if (a.includes(b) || b.includes(a)) return 2;
  const at = a.split(' ').filter(Boolean);
  const bt = new Set(b.split(' ').filter(Boolean));
  let inter = 0;
  for (const t of at) if (bt.has(t)) inter += 1;
  return inter >= 2 ? 1 : 0;
}

export type FuzzyMatchPairDecision = {
  safe: boolean;
  homeScore: TeamNameSimilarityScore;
  awayScore: TeamNameSimilarityScore;
  total: number;
};

/**
 * HOTFIX 047.3: allow fuzzy dedup only when BOTH sides are unambiguously the same team.
 * Ambiguity => do not merge automatically (safer to skip dedup than corrupt linkage).
 */
export function evaluateFuzzyMatchPair(input: {
  existingHome: string | null | undefined;
  existingAway: string | null | undefined;
  incomingHome: string | null | undefined;
  incomingAway: string | null | undefined;
}): FuzzyMatchPairDecision {
  const homeScore = teamNameSimilarityScore(input.existingHome, input.incomingHome);
  const awayScore = teamNameSimilarityScore(input.existingAway, input.incomingAway);
  const total = homeScore + awayScore;
  // Require exact/substring on BOTH sides. Token-overlap-only (score 1) is still
  // too ambiguous for cross-provider fuzzy merge (e.g. Atletico Madrid vs Atletico de Madrid).
  const safe = homeScore >= 2 && awayScore >= 2 && total >= 4;
  return { safe, homeScore, awayScore, total };
}
