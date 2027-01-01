import type { NormalizedPlayerMatchStats, PerformancePosition } from './types';

const POSITION_MAP: Record<string, PerformancePosition> = {
  Goalkeeper: 'GK',
  Defender: 'DEF',
  'Centre back': 'DEF',
  Fullback: 'DEF',
  Wingback: 'DEF',
  Midfielder: 'MID',
  'Defensive midfielder': 'MID',
  'Central midfielder': 'MID',
  'Attacking midfielder': 'MID',
  Forward: 'FWD',
  Striker: 'FWD',
  Winger: 'FWD',
  'Centre forward': 'FWD',
};

export function mapPositionGroup(raw: string | null | undefined): PerformancePosition | null {
  if (!raw) return null;
  return POSITION_MAP[raw] ?? null;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function hasAnyStatValue(stats: Record<string, unknown> | null | undefined): boolean {
  if (!stats || typeof stats !== 'object') return false;
  const keys = ['minutesPlayed','rating','goals','assists','saves','goalsConceded','penaltiesSaved','tacklesWon','interceptions','clearances','keyPasses','dribblesWon','shotsOnTarget','passesTotal'];
  return keys.some((k) => num(stats[k]) !== null);
}

export type RawLineupPlayer = {
  playerId?: string | number | null;
  playerName?: string | null;
  kind?: number | null;
  missingReason?: string | null;
  position?: string | null;
  isGoalkeeper?: boolean | null;
  subInTime?: string | number | null;
  subOutTime?: string | number | null;
  statistics?: Record<string, unknown> | null;
};

export function didNotEnter(player: RawLineupPlayer): boolean {
  if ((player.subInTime != null && player.subInTime !== '') ||
      (player.subOutTime != null && player.subOutTime !== '')) return false;
  const stats = player.statistics;
  if (stats && (stats.minutesPlayed !== 0 || stats.rating != null ||
      ['goals','assists','shotsOnTarget','saves','tacklesWon'].some(key => stats[key] != null && stats[key] !== 0))) return false;
  return player.kind === 1 || ((player.kind === 2 || player.kind === 3) && Boolean(player.missingReason?.trim()));
}

export type NormalizeContext = {
  provider?: string;
  providerMatchId?: string | null;
  teamId?: string | null;
  teamName?: string | null;
  snapshotId?: string;
  fetchedAt?: string;
  rawRef?: string;
};

export function normalizeLineupPlayer(raw: RawLineupPlayer, ctx: NormalizeContext = {}): NormalizedPlayerMatchStats {
  const st = (raw.statistics && typeof raw.statistics === 'object') ? raw.statistics : null;
  const minutesPlayed = num(st?.minutesPlayed);
  const anyStats = hasAnyStatValue(st);
  const subIn = raw.subInTime !== null && raw.subInTime !== undefined && raw.subInTime !== '';
  const kind = raw.kind ?? null;

  // Participation inference (conservative):
  // - minutesPlayed > 0 => played
  // - minutesPlayed === 0 and no other stats => not played
  // - empty stats and no subIn and kind indicates bench/missing => not played
  // - empty stats but no clear signal => unknown
  let played: boolean | null = null;
  if (minutesPlayed !== null && minutesPlayed > 0) played = true;
  else if (minutesPlayed === 0 && !anyStats) played = false;
  else if (minutesPlayed === 0 && anyStats) played = true; // rare but be safe
  else if (!anyStats && !subIn && kind !== 0) played = false; // bench/missing without appearance
  else if (!anyStats && raw.missingReason) played = false;
  else if (!anyStats) played = null;
  else played = true;

  const positionGroup = mapPositionGroup(raw.position) ?? (raw.isGoalkeeper ? 'GK' : null);

  return {
    provider: ctx.provider ?? 'sstats',
    providerPlayerId: raw.playerId != null ? String(raw.playerId) : null,
    providerMatchId: ctx.providerMatchId ?? null,
    teamId: ctx.teamId ?? null,
    teamName: ctx.teamName ?? null,
    positionRaw: raw.position ?? null,
    positionGroup,
    played,
    minutesPlayed,
    rating: num(st?.rating),
    goals: num(st?.goals),
    assists: num(st?.assists),
    saves: num(st?.saves),
    goalsConceded: num(st?.goalsConceded),
    penaltiesSaved: num(st?.penaltiesSaved),
    tacklesWon: num(st?.tacklesWon),
    interceptions: num(st?.interceptions),
    clearances: num(st?.clearances),
    keyPasses: num(st?.keyPasses),
    dribblesWon: num(st?.dribblesWon),
    shotsOnTarget: num(st?.shotsOnTarget),
    passesTotal: num(st?.passesTotal),
    accuratePassesPercent: (() => {
      const acc = num(st?.passesAccurate);
      const total = num(st?.passesTotal);
      if (acc === null || total === null || total <= 0) return null;
      return Math.round((acc / total) * 1000) / 10;
    })(),
    source: {
      snapshotId: ctx.snapshotId,
      fetchedAt: ctx.fetchedAt,
      rawRef: ctx.rawRef,
    },
  };
}
