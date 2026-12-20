export type MatchVerificationInput = {
  expected: {
    matchId?: string | null;
    providerMatchId?: string | null;
    homeTeamName?: string | null;
    awayTeamName?: string | null;
    kickoffAt?: string | null; // ISO
    competitionName?: string | null;
    seasonName?: string | null;
  };
  actual: {
    providerMatchId?: string | null;
    homeTeamName?: string | null;
    awayTeamName?: string | null;
    matchDate?: string | null; // ISO/date
    competitionName?: string | null;
    seasonName?: string | null;
    status?: string | null;
  };
  player?: {
    providerPlayerId?: string | null;
    teamName?: string | null;
    presentInLineup?: boolean | null;
  };
};

export type VerificationIssue = {
  code: string;
  severity: 'error' | 'warning';
  message: string;
};

export type MatchVerificationResult = {
  ok: boolean;
  requiresManualReview: boolean;
  issues: VerificationIssue[];
};

function norm(s: string | null | undefined): string {
  return (s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = norm(a); const nb = norm(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function parseDate(s: string | null | undefined): number | null {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

export function verifyMatchContext(input: MatchVerificationInput): MatchVerificationResult {
  const issues: VerificationIssue[] = [];
  const { expected, actual, player } = input;

  if (expected.providerMatchId && actual.providerMatchId && String(expected.providerMatchId) !== String(actual.providerMatchId)) {
    issues.push({ code: 'match_id_mismatch', severity: 'error', message: 'Provider match ID does not match expected match.' });
  }
  if (!actual.providerMatchId) {
    issues.push({ code: 'match_id_missing', severity: 'warning', message: 'Provider match ID is missing in actual payload.' });
  }

  if (expected.homeTeamName && actual.homeTeamName && !sameName(expected.homeTeamName, actual.homeTeamName)) {
    issues.push({ code: 'home_team_mismatch', severity: 'error', message: `Home team mismatch: expected ${expected.homeTeamName}, got ${actual.homeTeamName}` });
  }
  if (expected.awayTeamName && actual.awayTeamName && !sameName(expected.awayTeamName, actual.awayTeamName)) {
    issues.push({ code: 'away_team_mismatch', severity: 'error', message: `Away team mismatch: expected ${expected.awayTeamName}, got ${actual.awayTeamName}` });
  }

  const ek = parseDate(expected.kickoffAt);
  const ak = parseDate(actual.matchDate);
  if (ek !== null && ak !== null) {
    const diffHours = Math.abs(ek - ak) / 36e5;
    if (diffHours > 72) {
      issues.push({ code: 'date_mismatch', severity: 'error', message: `Match date differs by ${diffHours.toFixed(1)} hours.` });
    } else if (diffHours > 26) {
      issues.push({ code: 'date_suspicious', severity: 'warning', message: `Match date differs by ${diffHours.toFixed(1)} hours.` });
    }
  }

  if (expected.competitionName && actual.competitionName && !sameName(expected.competitionName, actual.competitionName)) {
    issues.push({ code: 'competition_mismatch', severity: 'warning', message: 'Competition name mismatch.' });
  }
  if (expected.seasonName && actual.seasonName && norm(expected.seasonName) !== norm(actual.seasonName)) {
    issues.push({ code: 'season_mismatch', severity: 'warning', message: 'Season name mismatch.' });
  }

  const status = norm(actual.status);
  if (status && !['ft', 'full time', 'finished', 'aet', 'pen', 'after extra time', 'after penalties', 'played'].includes(status)) {
    // not necessarily blocking, but suspicious for finalization
    if (['postponed', 'cancelled', 'canceled', 'abd', 'abandoned', 'suspended', 'pst', 'canc'].includes(status)) {
      issues.push({ code: 'match_not_final_normal', severity: 'error', message: `Match status is ${actual.status}.` });
    } else {
      issues.push({ code: 'match_status_not_final', severity: 'warning', message: `Match status is ${actual.status}.` });
    }
  }

  if (player?.presentInLineup === false) {
    issues.push({ code: 'player_not_in_lineup', severity: 'warning', message: 'Player not found in provider lineup payload.' });
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    ok: !hasError,
    requiresManualReview: hasError,
    issues,
  };
}
