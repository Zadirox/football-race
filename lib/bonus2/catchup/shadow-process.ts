import { createHash } from 'node:crypto';
import { gameDayWindow, mskParts, type GameDate } from '@/lib/time';
import { CATCHUP_DISTANCE_RULES_VERSION, DISTANCE_ACTIVE_WINDOW_GAME_DAYS, DISTANCE_COVERAGE_THRESHOLD, DISTANCE_MAX_CUBES_PER_DAY, DISTANCE_BANK_MAX_UNUSED, computeDistanceCatchupAward, computeTop3DistanceAnchor, type DistanceAnchor } from './distance';
import { CATCHUP_POINTS_RULES_VERSION, ACTIVE_WINDOW_GAME_DAYS, computeTop3PointsAnchor, selectActiveParticipants, type ActiveParticipant } from './points';
import { CATCHUP_SNAPSHOT_RULES_VERSION, buildDailyCatchupSnapshot } from './snapshots';

export const B4_SHADOW_PROCESS_NAME = 'b4_catchup_shadow_v1';
export const B4_SHADOW_LOCK_KEY1 = 2026;
export const B4_SHADOW_LOCK_KEY2 = 1221; // stable pair for pg advisory lock

export type ShadowSnapshotSourceRow = {
  profileId: string;
  points: number;
  position: number;
  lastActivityGameDate: string | null;
  availablePredictions: number;
  answeredPredictions: number;
  hasAnyAvailablePredictions: boolean;
};

export type ShadowSnapshotSource = {
  sourceType: 'snapshot_json' | 'live_db_capture';
  sourceRef: string;
  capturedAt: string; // ISO
  gameDate: GameDate;
  seasonId: string;
  rows: ShadowSnapshotSourceRow[];
};

export type ShadowRunInput = {
  seasonId: string;
  gameDate: GameDate;
  source: ShadowSnapshotSource;
  mode: 'shadow';
  rulesVersion?: string;
};

export type ShadowRunSummary = {
  process: typeof B4_SHADOW_PROCESS_NAME;
  seasonId: string;
  gameDate: GameDate;
  mode: 'shadow';
  sourceType: ShadowSnapshotSource['sourceType'];
  sourceRef: string;
  capturedAt: string;
  rulesVersion: string;
  participantsTotal: number;
  activeParticipants: number;
  snapshotsInserted: number;
  snapshotsSkippedExisting: number;
  distanceAwardsInserted: number;
  distanceAwardsSkippedExisting: number;
  pointsAnchorTop3Avg: number;
  distanceAnchorTop3Avg: number;
  noTrustedSnapshot: false;
  noRealAccruals: true;
};

export function assertShadowMode(mode: unknown): asserts mode is 'shadow' {
  if (mode !== 'shadow') {
    throw new Error('B4 shadow process: mode must be "shadow". Real accrual modes are not allowed in this process.');
  }
}

export function currentMoscowGameDate(now = new Date()): GameDate {
  const p = mskParts(now);
  const date = `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}` as GameDate;
  // gameDateOf logic: boundary 09:00 MSK. Reuse same rule.
  if (p.hour >= 9) return date;
  // shift -1 day
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0,10) as GameDate;
}

export function validateSnapshotSource(source: ShadowSnapshotSource, expected: { seasonId: string; gameDate: GameDate }): void {
  if (!source || typeof source !== 'object') throw new Error('snapshot source is required');
  if (source.sourceType !== 'snapshot_json' && source.sourceType !== 'live_db_capture') {
    throw new Error('snapshot sourceType must be snapshot_json or live_db_capture');
  }
  if (!source.sourceRef || typeof source.sourceRef !== 'string') throw new Error('snapshot sourceRef is required');
  if (!source.capturedAt || Number.isNaN(Date.parse(source.capturedAt))) throw new Error('snapshot capturedAt must be ISO datetime');
  if (source.seasonId !== expected.seasonId) throw new Error(`snapshot seasonId mismatch: ${source.seasonId} != ${expected.seasonId}`);
  if (source.gameDate !== expected.gameDate) throw new Error(`snapshot gameDate mismatch: ${source.gameDate} != ${expected.gameDate}`);
  if (!Array.isArray(source.rows) || source.rows.length === 0) {
    throw new Error('No trustworthy snapshot rows provided. Refusing to substitute current balances.');
  }
  const seen = new Set<string>();
  for (const r of source.rows) {
    if (!r || typeof r.profileId !== 'string' || !r.profileId) throw new Error('snapshot row missing profileId');
    if (seen.has(r.profileId)) throw new Error(`duplicate profileId in snapshot: ${r.profileId}`);
    seen.add(r.profileId);
    if (!Number.isFinite(r.points) || r.points < 0) throw new Error(`invalid points for ${r.profileId}`);
    if (!Number.isFinite(r.position) || r.position < 0) throw new Error(`invalid position for ${r.profileId}`);
    if (r.lastActivityGameDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(r.lastActivityGameDate)) throw new Error(`invalid lastActivityGameDate for ${r.profileId}`);
    for (const k of ['availablePredictions','answeredPredictions'] as const) {
      if (!Number.isInteger(r[k]) || r[k] < 0) throw new Error(`invalid ${k} for ${r.profileId}`);
    }
    if (typeof r.hasAnyAvailablePredictions !== 'boolean') throw new Error(`invalid hasAnyAvailablePredictions for ${r.profileId}`);
    if (r.answeredPredictions > r.availablePredictions) throw new Error(`answeredPredictions > availablePredictions for ${r.profileId}`);
  }
}

export function buildShadowRows(input: ShadowRunInput) {
  assertShadowMode(input.mode);
  validateSnapshotSource(input.source, { seasonId: input.seasonId, gameDate: input.gameDate });
  const rulesVersion = input.rulesVersion ?? CATCHUP_SNAPSHOT_RULES_VERSION;
  // Do not substitute balances: we only use provided snapshot rows.
  const participants: ActiveParticipant[] = input.source.rows.map((r) => ({
    profileId: r.profileId,
    points: Math.trunc(r.points),
    position: Math.trunc(r.position),
    lastActivityGameDate: r.lastActivityGameDate,
  }));
  const active = selectActiveParticipants(participants, input.gameDate, DISTANCE_ACTIVE_WINDOW_GAME_DAYS);
  const pointsAnchor = computeTop3PointsAnchor(active);
  const distanceAnchor = computeTop3DistanceAnchor(active);
  // Bank state is sourced from prior shadow distance awards only. For a standalone run we do not touch real dice.
  // Caller provides/loads bank state; this pure builder returns awards with bankUnusedBefore=0 unless provided externally.
  // So bank state must be passed in by caller after loading from shadow tables.
  return { participants, active, pointsAnchor, distanceAnchor, rulesVersion };
}

export type BankState = { unusedCompensationCubes: number; lastAwardGameDate: string | null };
export type BankStateMap = Map<string, BankState>;

export function computeShadowAwardsForRow(args: {
  seasonId: string;
  gameDate: GameDate;
  rulesVersion: string;
  row: ShadowSnapshotSourceRow;
  active: ActiveParticipant[];
  bankBefore: BankState;
}) {
  const snapshot = buildDailyCatchupSnapshot({
    seasonId: args.seasonId,
    profileId: args.row.profileId,
    gameDate: args.gameDate,
    playerPoints: Math.trunc(args.row.points),
    playerPosition: Math.trunc(args.row.position),
    activeParticipants: args.active,
    rulesVersion: args.rulesVersion as any,
  });

  const distanceAnchor = snapshot.distanceAnchor;
  const award = computeDistanceCatchupAward({
    gameDate: args.gameDate,
    playerPosition: Math.trunc(args.row.position),
    anchor: distanceAnchor,
    availablePredictions: args.row.availablePredictions,
    answeredPredictions: args.row.answeredPredictions,
    unusedCompensationCubesBefore: Math.max(0, Math.trunc(args.bankBefore.unusedCompensationCubes)),
    hasAnyAvailablePredictions: args.row.hasAnyAvailablePredictions,
  });

  return { snapshot, award };
}

export function snapshotPayloadHash(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function buildShadowRunIdempotencyKey(seasonId: string, gameDate: GameDate, rulesVersion: string): string {
  return `b4_shadow_run:${rulesVersion}:${seasonId}:${gameDate}`;
}
