import { nameScore, dobMatch, normName } from './name-match';

export type Provider = 'sstats_sa' | 'sstats_ls';

export type InternalPlayer = {
  internalKey: string;
  kind: 'club' | 'national';
  playerName: string;
  teamKey: string;
  teamName: string;
  roleGroup: 'GK' | 'DEF' | 'MID' | 'FWD' | null;
  positions: string[];
  rating: number | null;
  source: string;
  birthDate?: string | null; // usually unavailable in catalog
};

export type ProviderCandidate = {
  provider: Provider;
  providerPlayerId: string;
  name: string;
  shortName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  birthDate?: string | null;
  nationality?: string | null;
  countryName?: string | null;
  teamId?: string | null;
  teamName?: string | null;
  teamFlashId?: string | null;
  currentTeamId?: string | null;
  role?: string | null;
  slug?: string | null;
  shirtNumber?: string | null;
  extra?: Record<string, unknown>;
};

export type MatchEvidence = {
  nameScore: number;
  nameExact: boolean;
  tokenSort: number;
  lastNameExact: boolean;
  dob: 'exact' | 'year' | 'none' | 'unknown';
  providerDobPresent: boolean;
  teamScope: 'same_team_roster' | 'same_national_roster' | 'same_team_game' | 'different' | 'unknown';
  roleCompatible: boolean | null;
  signals: string[];
  risks: string[];
};

export type ScoredCandidate = {
  candidate: ProviderCandidate;
  score: number;
  evidence: MatchEvidence;
  autoEligible: boolean;
  blockReasons: string[];
};

export type MappingDecision = {
  status: 'auto_confirmed' | 'candidate' | 'ambiguous' | 'unmatched';
  selected?: ScoredCandidate;
  candidates: ScoredCandidate[];
  reason: string;
};

function roleCompatible(internal: InternalPlayer, cand: ProviderCandidate): boolean | null {
  if (!internal.roleGroup) return null;
  const r = (cand.role || '').toLowerCase();
  if (!r) return null;
  const map: Record<string, string> = { goalkeeper: 'GK', defender: 'DEF', midfielder: 'MID', forward: 'FWD', attacker: 'FWD', player: '' };
  const rg = map[r];
  if (!rg) return null;
  return rg === internal.roleGroup;
}

export function scoreCandidate(internal: InternalPlayer, cand: ProviderCandidate, ctx: { teamScope: MatchEvidence['teamScope'] }): ScoredCandidate {
  let bestName = nameScore(internal.playerName, cand.name);
  const variants = [cand.shortName, cand.firstName && cand.lastName ? `${cand.firstName} ${cand.lastName}` : null, cand.lastName ? `${cand.firstName || ''} ${cand.lastName}`.trim() : null];
  for (const v of variants) {
    if (!v) continue;
    const n = nameScore(internal.playerName, v);
    if (n.score > bestName.score) bestName = n;
  }
  // Also handle "B. Saka" vs "Bukayo Saka" via LS shortName pattern
  if (cand.provider === 'sstats_sa' && cand.name) {
    // SA names are often abbreviated "B. Saka"
    const n = nameScore(internal.playerName, cand.name);
    if (n.score > bestName.score) bestName = n;
  }

  const internalDob = internal.birthDate || null;
  const providerDob = cand.birthDate || null;
  const dob = (internalDob && providerDob) ? dobMatch(internalDob, providerDob) : (providerDob ? 'unknown' as const : 'unknown' as const);
  const providerDobPresent = !!providerDob;
  const rc = roleCompatible(internal, cand);
  const signals: string[] = [];
  const risks: string[] = [];

  if (bestName.exact) signals.push('name_exact');
  else if (bestName.score >= 96) signals.push('name_very_strong');
  else if (bestName.score >= 92) signals.push('name_strong');
  else if (bestName.score >= 85) signals.push('name_possible');
  else if (bestName.score >= 75) signals.push('name_weak');
  if (bestName.lastNameExact) signals.push('last_name_exact');

  if (internalDob && providerDob) {
    if (dob === 'exact') signals.push('dob_exact');
    else if (dob === 'year') { signals.push('dob_year_only'); risks.push('dob_not_exact'); }
    else if (dob === 'none') risks.push('dob_mismatch');
  } else {
    if (providerDobPresent) signals.push('provider_dob_present');
    else risks.push('dob_unknown');
  }

  if (ctx.teamScope === 'same_team_roster') signals.push('same_team_roster');
  if (ctx.teamScope === 'same_national_roster') signals.push('same_national_roster');
  if (ctx.teamScope === 'same_team_game') signals.push('same_team_game');
  if (ctx.teamScope === 'different') risks.push('team_mismatch');
  if (ctx.teamScope === 'unknown') risks.push('team_scope_unknown');

  if (rc === true) signals.push('role_compatible');
  if (rc === false) risks.push('role_mismatch');
  if (rc === null) risks.push('role_unknown');

  let score = 0;
  score += Math.min(45, bestName.score * 0.45);
  if (dob === 'exact') score += 35;
  else if (dob === 'year') score += 10;
  else if (dob === 'none') score -= 50;
  if (ctx.teamScope === 'same_team_roster' || ctx.teamScope === 'same_national_roster') score += 18;
  else if (ctx.teamScope === 'same_team_game') score += 12;
  else if (ctx.teamScope === 'different') score -= 30;
  if (rc === true) score += 4;
  if (rc === false) score -= 12;
  if (bestName.exact) score += 3;
  // Bonus when internal DOB is missing but we have roster+strong name+provider DOB (identity anchor)
  if (!internalDob && providerDobPresent && (ctx.teamScope === 'same_team_roster' || ctx.teamScope === 'same_national_roster') && bestName.score >= 96) score += 8;
  score = Math.max(0, Math.min(100, Math.round(score * 10) / 10));

  const blockReasons: string[] = [];
  if (dob === 'none') blockReasons.push('dob_mismatch');
  if (bestName.score < 85) blockReasons.push('name_too_weak');
  if (rc === false) blockReasons.push('role_mismatch');
  if (ctx.teamScope === 'different') blockReasons.push('team_mismatch');
  if (ctx.teamScope === 'unknown') blockReasons.push('team_scope_not_confirmed');

  // Conservative auto-confirm rules.
  // Case 1: internal DOB known + exact DOB match + strong name + same roster/team + unique (checked later)
  const caseInternalDob = internalDob && dob === 'exact' && bestName.score >= 92 && (ctx.teamScope === 'same_team_roster' || ctx.teamScope === 'same_national_roster' || ctx.teamScope === 'same_team_game') && rc !== false;
  // Case 2: roster-scoped, no internal DOB, but provider DOB present + exact/near-exact name + same roster + role compatible/not conflicting.
  // This is safe when roster is the same team and name is uniquely identifying within that roster.
  const caseRosterStrong = !internalDob && providerDobPresent && bestName.score >= 97 && (ctx.teamScope === 'same_team_roster' || ctx.teamScope === 'same_national_roster') && rc !== false;
  // Case 3: exact normalized name + same roster + provider DOB present + unique (handles diacritics/translit exactness)
  const caseExactRoster = !internalDob && providerDobPresent && bestName.exact && (ctx.teamScope === 'same_team_roster' || ctx.teamScope === 'same_national_roster') && rc !== false;

  const autoEligible = Boolean(caseInternalDob || caseRosterStrong || caseExactRoster);

  return {
    candidate: cand,
    score,
    evidence: { nameScore: bestName.score, nameExact: bestName.exact, tokenSort: bestName.tokenSort, lastNameExact: bestName.lastNameExact, dob, providerDobPresent, teamScope: ctx.teamScope, roleCompatible: rc, signals, risks },
    autoEligible,
    blockReasons: autoEligible ? [] : blockReasons,
  };
}

export function decide(candidates: ScoredCandidate[]): MappingDecision {
  const sorted = [...candidates].sort((a, b) => b.score - a.score || Number(b.autoEligible) - Number(a.autoEligible));
  if (sorted.length === 0) return { status: 'unmatched', candidates: [], reason: 'no_candidates' };
  const top = sorted[0]!;
  const second = sorted[1];
  const margin = second ? top.score - second.score : 100;

  if (top.evidence.dob === 'none') {
    return { status: 'unmatched', candidates: sorted.slice(0, 8), reason: 'top_candidate_dob_mismatch' };
  }

  const secondIsPlausible = !!second && second.score >= 70 && second.evidence.dob !== 'none';
  const ambiguousByMargin = !!second && margin < 6 && secondIsPlausible;
  const multipleAutoEligible = sorted.filter(c => c.autoEligible).length > 1;

  if (top.autoEligible && !ambiguousByMargin && !multipleAutoEligible) {
    // Extra guard: if second is also very close in name and same roster, do not auto-confirm.
    if (second && second.evidence.nameScore >= 92 && margin < 10) {
      return { status: 'ambiguous', selected: top, candidates: sorted.slice(0, 8), reason: 'close_second_candidate' };
    }
    return { status: 'auto_confirmed', selected: top, candidates: sorted.slice(0, 8), reason: 'unique_reliable_match' };
  }

  if (multipleAutoEligible) {
    return { status: 'ambiguous', selected: top, candidates: sorted.slice(0, 8), reason: 'multiple_auto_eligible_candidates' };
  }

  if (top.score >= 75) {
    if (ambiguousByMargin) return { status: 'ambiguous', selected: top, candidates: sorted.slice(0, 8), reason: 'multiple_plausible_candidates' };
    return { status: 'candidate', selected: top, candidates: sorted.slice(0, 8), reason: top.autoEligible ? 'auto_blocked_by_uniqueness_or_margin' : 'insufficient_reliable_evidence' };
  }
  if (top.score >= 55) return { status: 'candidate', selected: top, candidates: sorted.slice(0, 8), reason: 'weak_candidate' };
  return { status: 'unmatched', candidates: sorted.slice(0, 8), reason: 'no_plausible_candidate' };
}
