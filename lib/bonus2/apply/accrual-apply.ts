import { assertRelease, renderRelease } from './release';
import { DICE_SIDES } from '@/lib/game/dice';
import type { Sql, TransactionSql } from 'postgres';
import { computeCompensatedPoints, type PointsSourceKind } from '@/lib/bonus2/catchup/points';
import { computeDistanceCatchupAward, type DistanceAnchor } from '@/lib/bonus2/catchup/distance';

export type ApplyMode = 'shadow' | 'enabled';
export const APPLY_RULES_VERSION = 'b7_apply_v1';

export function assertLocalTestDatabase(databaseUrl: string) {
  let u: URL;
  try { u = new URL(databaseUrl); } catch { throw new Error('DATABASE_URL is invalid'); }
  const host = u.hostname;
  const dbName = decodeURIComponent(u.pathname || '').replace(/^\//, '');
  const local = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  if (!local) throw new Error(`Refusing to run apply outside localhost: ${host}`);
  const forbidden = ['supabase.co', 'pooler.supabase', 'neon.tech', 'render.com', 'railway', 'prod', 'production'];
  if (forbidden.some((m) => databaseUrl.toLowerCase().includes(m))) throw new Error('Refusing to run apply against non-local/prod-like DATABASE_URL');
  const allowedName = dbName.startsWith('footballrace_regression') || dbName.startsWith('b7_2_') || dbName.startsWith('b7_4_') || dbName.startsWith('b7_5_') || dbName.startsWith('b7_6_') || dbName.startsWith('b4_acceptance_');
  if (!allowedName) throw new Error(`Refusing to run apply against non-test DB name: ${dbName}`);
  return { host, dbName };
}

export const ISOLATED_DB_MARKER_KEY = 'bonus2_isolated_test_contour';
export const ISOLATED_DB_MARKER_VALUE = 'b7_isolated_test_only';

export async function assertIsolatedTestDbMarker(tx: any) {
  // Verifiable DB-side marker (not only URL). Protects against localhost tunnels to prod.
  const rows = await tx<{ value: any }[]>`
    select value from public.bonus2_engine_settings where key = ${ISOLATED_DB_MARKER_KEY} limit 1
  `;
  const v = rows[0]?.value;
  const ok = v && typeof v === 'object' && (v as any).marker === ISOLATED_DB_MARKER_VALUE;
  if (!ok) throw new Error(`Refusing to run apply: missing isolated test DB marker (${ISOLATED_DB_MARKER_KEY})`);
}

export type PerformanceEvalInput = {
  seasonId: string;
  matchId: string;
  matchdayId?: string | null;
  lineupSlotId: string;
  profileId: string;
  cardInstanceId: string;
  cardRarity: 'common' | 'rare' | 'epic' | 'legend';
  positionGroup: 'GK' | 'DEF' | 'MID' | 'FWD';
  provider?: string;
  providerPlayerId?: string | null;
  providerMatchId?: string | null;
  snapshotId?: string | null;
  ruleVersion: string;
  status: 'not_participated' | 'resolved' | 'pending_unknown' | 'manual_review';
  participated?: boolean | null;
  baseEligibleProven: boolean;
  maxProvenLevel: 'x0' | 'x1' | 'x1_5' | 'x2';
  provisionalLevel: 'x0' | 'x1' | 'x1_5' | 'x2';
  finalizableNow: boolean;
  possibleHigherBlockedByUnknown: boolean;
  blockedLevels?: string[];
  unknownReasons?: string[];
  matchedCriteria?: unknown[];
  levelEvals?: unknown[];
  sourceStats?: Record<string, unknown>;
  basePoints: number;
  provenMultiplier: number;
  provisionalMultiplier: number;
  provenPoints: number;
  provisionalPoints: number;
  awardedPoints: number;
  topupPoints?: number;
  engineMode: ApplyMode;
  evaluationHash: string;
  finalizedAt?: string | null;
  sourceEventKey: string;
};

export type PointsCompInput = {
  seasonId: string;
  profileId: string;
  matchdayId?: string | null;
  gameDate: string; // YYYY-MM-DD
  sourceKind: PointsSourceKind;
  sourceEventKey: string;
  basePoints: number;
  multiplier: number;
  snapshotId?: string | null;
  rulesVersion: string;
  engineMode: ApplyMode;
};

export type DistanceCompInput = {
  seasonId: string;
  profileId: string;
  gameDate: string;
  matchdayId?: string | null;
  availablePredictions: number;
  answeredPredictions: number;
  playerPosition: number;
  anchor: DistanceAnchor;
  unusedCompensationCubesBefore: number;
  hasAnyAvailablePredictions: boolean;
  snapshotId?: string | null;
  rulesVersion: string;
  engineMode: ApplyMode;
};

export type ApplyPackage = {
  performanceEvaluations: PerformanceEvalInput[];
  pointsCompensations: PointsCompInput[];
  distanceCompensations: DistanceCompInput[];
};

export type ApplyResult = {
  ok: true;
  mode: ApplyMode;
  db: { host: string; dbName: string };
  evaluationsInserted: number;
  evaluationsUpdated: number;
  correctionsInserted: number;
  performanceBaseEventsInserted: number;
  performanceBaseEventsUpdated: number;
  performanceBaseEventsSkipped: number;
  pointsAwardsInserted: number;
  pointsAwardsSkipped: number;
  scoreEventsInserted: number;
  scoreEventsSkipped: number;
  distanceAwardsInserted: number;
  distanceAwardsSkipped: number;
  diceInserted: number;
  balanceBefore: number;
  balanceAfter: number;
  warnings: string[];
};

function asInt(n: number, label: string) {
  if (!Number.isInteger(n)) throw new Error(`${label} must be integer`);
  return n;
}

const BASE_CARD_COSTS: Record<string, number> = { common: 20, rare: 30, epic: 40, legend: 50 };
const PERF_MULTIPLIERS = new Set([0, 1, 1.5, 2]);

function roundHalfUpLocal(value: number): number {
  if (!Number.isFinite(value)) throw new Error('roundHalfUp: non-finite');
  if (value < 0) return -roundHalfUpLocal(-value);
  return Math.floor(value + 0.5 + 1e-12);
}

function validatePerformanceEval(e: PerformanceEvalInput) {
  const expectedBase = BASE_CARD_COSTS[e.cardRarity];
  if (!expectedBase) throw new Error(`invalid cardRarity: ${e.cardRarity}`);
  if (asInt(e.basePoints,'basePoints') !== expectedBase) throw new Error(`basePoints must equal approved card base cost (${expectedBase}) for ${e.cardRarity}`);
  if (!PERF_MULTIPLIERS.has(e.provenMultiplier)) throw new Error('invalid provenMultiplier');
  if (!PERF_MULTIPLIERS.has(e.provisionalMultiplier)) throw new Error('invalid provisionalMultiplier');
  const expProven = roundHalfUpLocal(expectedBase * e.provenMultiplier);
  const expProv = roundHalfUpLocal(expectedBase * e.provisionalMultiplier);
  if (asInt(e.provenPoints,'provenPoints') !== expProven) throw new Error(`provenPoints mismatch: expected ${expProven}`);
  if (asInt(e.provisionalPoints,'provisionalPoints') !== expProv) throw new Error(`provisionalPoints mismatch: expected ${expProv}`);
  const awarded = asInt(e.awardedPoints,'awardedPoints');
  if (awarded < 0 || awarded > expectedBase * 2) throw new Error('awardedPoints out of range');
  // awardedPoints must be consistent with proven/provisional safe award (provisionalPoints is safe now in evaluator model)
  if (awarded !== expProv && awarded !== expProven) throw new Error(`awardedPoints must match provisionalPoints (${expProv}) or provenPoints (${expProven})`);
  if ((e.topupPoints ?? 0) < 0) throw new Error('topupPoints negative');
}

const APPROVED_COMPENSATION_MULTIPLIERS = new Set([1, 1.1, 1.25, 1.5, 1.75, 2]);
function validateCompensation(p: PointsCompInput) {
  if (!Number.isFinite(p.multiplier) || p.multiplier < 1 || p.multiplier > 2) throw new Error('multiplier out of range');
  // Must be an approved threshold value from immutable daily snapshot/bands, not arbitrary 1..2.
  const m = Math.round(p.multiplier * 100) / 100;
  if (!APPROVED_COMPENSATION_MULTIPLIERS.has(m)) throw new Error(`multiplier not in approved threshold set: ${p.multiplier}`);
  if (!Number.isInteger(p.basePoints) || p.basePoints < 0) throw new Error('basePoints invalid');
  const expectedTotal = roundHalfUpLocal(p.basePoints * p.multiplier);
  // computeCompensatedPoints also checks; this is explicit guard against precomputed inconsistency.
  if (expectedTotal < p.basePoints) throw new Error('total cannot be below base');
}

type SnapshotRow = { id: string; season_id: string; profile_id: string; game_date: string | Date; points_multiplier: number | string; rules_version: string; engine_mode: string };

async function resolveCompensationMultiplierFromSnapshot(tx: any, p: PointsCompInput): Promise<{ snapshotId: string; multiplier: number; gameDate: string }> {
  // B7.6: coefficient MUST come directly from immutable daily snapshot of the original game day.
  // Missing snapshot is an error (no substitution from current balance).
  let rows: SnapshotRow[] = [];
  if (p.snapshotId) {
    rows = await tx<SnapshotRow[]>`
      select id::text as id, season_id::text as season_id, profile_id::text as profile_id, game_date, points_multiplier, rules_version, engine_mode
      from public.catchup_daily_snapshots where id = ${p.snapshotId}::uuid limit 1
    `;
  } else {
    rows = await tx<SnapshotRow[]>`
      select id::text as id, season_id::text as season_id, profile_id::text as profile_id, game_date, points_multiplier, rules_version, engine_mode
      from public.catchup_daily_snapshots
      where season_id=${p.seasonId}::uuid and profile_id=${p.profileId}::uuid and game_date=${p.gameDate}::date and engine_mode=${p.engineMode}
      order by created_at desc limit 2
    `;
  }
  if (rows.length === 0) {
    throw new Error(`Missing immutable catchup_daily_snapshot for original game day (profile=${p.profileId}, gameDate=${p.gameDate}, season=${p.seasonId}, mode=${p.engineMode}). No current-balance substitution allowed.`);
  }
  if (!p.snapshotId && rows.length > 1) {
    throw new Error(`Ambiguous catchup_daily_snapshots for original game day (profile=${p.profileId}, gameDate=${p.gameDate}, mode=${p.engineMode}); pass snapshotId`);
  }
  const snap = rows[0] as any;
  if (!snap) {
    throw new Error(`Missing immutable catchup_daily_snapshot row for ${p.sourceEventKey}`);
  }
  const snapRow = snap as any;
  if (String(snapRow.season_id) !== p.seasonId) throw new Error(`Snapshot season mismatch for ${p.sourceEventKey}`);
  if (String(snapRow.profile_id) !== p.profileId) throw new Error(`Snapshot profile mismatch for ${p.sourceEventKey}`);
  const rawGameDate = snapRow.game_date as any;
  const snapGameDate = rawGameDate instanceof Date
    ? rawGameDate.toISOString().slice(0, 10)
    : /^\d{4}-\d{2}-\d{2}/.test(String(rawGameDate)) ? String(rawGameDate).slice(0, 10)
    : new Date(rawGameDate).toISOString().slice(0, 10);
  if (snapGameDate !== p.gameDate) throw new Error(`Snapshot gameDate mismatch for ${p.sourceEventKey}: snapshot=${snapGameDate} input=${p.gameDate}`);
  if (String(snapRow.engine_mode ?? 'enabled') !== p.engineMode) throw new Error(`Snapshot engine_mode mismatch for ${p.sourceEventKey}: snapshot=${String(snapRow.engine_mode ?? 'enabled')} input=${p.engineMode}`);
  const snapMultiplier = Math.round(Number(snapRow.points_multiplier) * 100) / 100;
  if (!APPROVED_COMPENSATION_MULTIPLIERS.has(snapMultiplier)) {
    throw new Error(`Snapshot multiplier is not in approved threshold set: ${snapRow.points_multiplier} (snapshot ${snapRow.id})`);
  }
  const inputMultiplier = Math.round(Number(p.multiplier) * 100) / 100;
  if (inputMultiplier !== snapMultiplier) {
    throw new Error(`Multiplier mismatch vs immutable snapshot for ${p.sourceEventKey}: input=${p.multiplier} snapshot=${snapMultiplier} snapshotId=${snapRow.id}`);
  }
  return { snapshotId: String(snapRow.id), multiplier: snapMultiplier, gameDate: snapGameDate };
}

export async function applyBonus2Package(sql: Sql, pkg: ApplyPackage, opts: { mode: ApplyMode; databaseUrl: string; actor?: string; dryRun?: boolean; releaseBoundary?: string; beforeApply?: (tx: TransactionSql) => Promise<void>;
  onEvaluation?: (tx: TransactionSql) => Promise<void>;
  onFirstAward?: (tx: TransactionSql) => Promise<void> }): Promise<ApplyResult> {
  const release=!!opts.releaseBoundary && renderRelease(opts.databaseUrl) && !!opts.beforeApply;
  const db = release ? {host:'render',dbName:'supabase'} : assertLocalTestDatabase(opts.databaseUrl);
  if (opts.mode !== 'enabled' && opts.mode !== 'shadow') throw new Error('invalid mode');
  if (opts.mode === 'enabled' && opts.dryRun) throw new Error('dryRun incompatible with enabled mode');
  const warnings: string[] = [];

  return await sql.begin(async (tx) => {
    if (release) await assertRelease(tx,opts.mode,opts.releaseBoundary!);
    else await assertIsolatedTestDbMarker(tx);
    let evaluationsInserted = 0, evaluationsUpdated = 0, correctionsInserted = 0;
    let performanceBaseEventsInserted = 0, performanceBaseEventsUpdated = 0, performanceBaseEventsSkipped = 0;
    let pointsAwardsInserted = 0, pointsAwardsSkipped = 0, scoreEventsInserted = 0, scoreEventsSkipped = 0;
    let distanceAwardsInserted = 0, distanceAwardsSkipped = 0, diceInserted = 0;

    const held = new Set<string>();
    const evaluations = pkg.performanceEvaluations;
    if ([...evaluations, ...pkg.pointsCompensations, ...pkg.distanceCompensations].some(item => item.engineMode !== opts.mode))
      throw new Error('Несовместимые режимы расчёта');
    if (new Set(evaluations.map(e => e.lineupSlotId)).size !== evaluations.length)
      throw new Error('Повтор слота в пакете');
    const cardAwards = pkg.pointsCompensations.filter(p => p.sourceKind === 'card_bonus');
    if (opts.mode === 'enabled' && (cardAwards.length !== evaluations.filter(e => e.awardedPoints > 0).length ||
      new Set(cardAwards.map(p => p.sourceEventKey)).size !== cardAwards.length))
      throw new Error('Неполный пакет начислений карточек');

    // Transaction-scope advisory lock to prevent concurrent apply for same package flow.
    await tx`select pg_advisory_xact_lock(2026, 12021)`;
    await opts.beforeApply?.(tx);

    const profileId = pkg.pointsCompensations[0]?.profileId || pkg.performanceEvaluations[0]?.profileId || pkg.distanceCompensations[0]?.profileId;
    const seasonId = pkg.pointsCompensations[0]?.seasonId || pkg.performanceEvaluations[0]?.seasonId || pkg.distanceCompensations[0]?.seasonId;
    if (!profileId || !seasonId) throw new Error('package must include profileId and seasonId');

    const beforeRows = await tx<{ balance: number }[]>`
      select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid
    `;
    const balanceBefore = Number(beforeRows[0]?.balance ?? 0);

    for (const e of pkg.performanceEvaluations) {
      validatePerformanceEval(e);
      if (opts.mode === 'enabled') {
        const [slot] = await tx`
          select md.game_date::text as day from lineup_slots ls
          join matchdays md on md.id=ls.matchday_id and md.season_id=ls.season_id
          join matches m on m.id=ls.match_id and m.status='FT'
          join card_instances ci on ci.id=ls.card_instance_id
          join cards c on c.id=ci.card_id
          where ls.id=${e.lineupSlotId} and ls.match_id=${e.matchId} and ls.profile_id=${e.profileId}
            and ls.season_id=${e.seasonId} and ls.card_instance_id=${e.cardInstanceId}
            and ls.matchday_id=${e.matchdayId ?? null} and c.rarity=${e.cardRarity} and c.role_group=${e.positionGroup}
          for update of ls`;
        if (!slot) throw new Error('Слот не соответствует оценке');
        const comp = cardAwards.find(p => p.sourceEventKey === 'card_bonus:' + e.lineupSlotId);
        if (e.awardedPoints > 0 && (!comp || comp.gameDate !== slot.day || comp.profileId !== e.profileId ||
          comp.seasonId !== e.seasonId || comp.matchdayId !== e.matchdayId || comp.basePoints !== e.awardedPoints))
          throw new Error('Компенсация не соответствует оценке');
        const [legacy] = await tx`select 1 from lineup_card_results where lineup_slot_id=${e.lineupSlotId} and method='manual'
          union all select 1 from score_events se where se.ref_id=${e.lineupSlotId} and se.kind='lineup_bonus'
          and se.ref_table='lineup_slot' and not exists (select 1 from player_performance_evaluations pe
            where pe.lineup_slot_id=se.ref_id and pe.engine_mode='enabled' and pe.awarded_points=se.points
              and pe.profile_id=se.profile_id and pe.season_id=se.season_id)`;
        if (legacy) throw new Error('Mutual exclusion: ручной результат');
      }
      const existing = await tx<any[]>`
        select id, awarded_points, rule_version, evaluation_hash from public.player_performance_evaluations
        where lineup_slot_id=${e.lineupSlotId}::uuid and match_id=${e.matchId}::uuid and engine_mode=${e.engineMode}
        limit 1
      `;
      if (existing.length && existing[0].rule_version !== e.ruleVersion) throw new Error('Изменилась версия оценки');
      if (existing.length && existing[0].evaluation_hash === e.evaluationHash && Number(existing[0].awarded_points) === e.awardedPoints) continue;
      if (!opts.beforeApply && existing.length && Number(existing[0].awarded_points) > e.awardedPoints) {
        warnings.push('Снижение заблокировано: ' + e.lineupSlotId);
        continue;
      }
      if (existing.length === 0) {
        await tx`
          insert into public.player_performance_evaluations (
            season_id, match_id, matchday_id, lineup_slot_id, profile_id, card_instance_id, card_rarity, position_group,
            provider, provider_player_id, provider_match_id, snapshot_id, rule_version, status, participated,
            base_eligible_proven, max_proven_level, provisional_level, finalizable_now, possible_higher_blocked_by_unknown,
            blocked_levels, unknown_reasons, matched_criteria, level_evals, source_stats,
            base_points, proven_multiplier, provisional_multiplier, proven_points, provisional_points, awarded_points, topup_points,
            engine_mode, manual_review_reason, finalized_at, next_recheck_at, recheck_attempt, evaluation_hash, first_evaluated_at, last_evaluated_at
          ) values (
            ${e.seasonId}::uuid, ${e.matchId}::uuid, ${e.matchdayId ?? null}, ${e.lineupSlotId}::uuid, ${e.profileId}::uuid, ${e.cardInstanceId}::uuid, ${e.cardRarity}, ${e.positionGroup},
            ${e.provider ?? 'sstats'}, ${e.providerPlayerId ?? null}, ${e.providerMatchId ?? null}, ${e.snapshotId ?? null}, ${e.ruleVersion}, ${e.status}, ${e.participated ?? null},
            ${e.baseEligibleProven}, ${e.maxProvenLevel}, ${e.provisionalLevel}, ${e.finalizableNow}, ${e.possibleHigherBlockedByUnknown},
            ${tx.json((e.blockedLevels ?? []) as any)}, ${tx.json((e.unknownReasons ?? []) as any)}, ${tx.json((e.matchedCriteria ?? []) as any)}, ${tx.json((e.levelEvals ?? []) as any)}, ${tx.json((e.sourceStats ?? {}) as any)},
            ${asInt(e.basePoints,'basePoints')}, ${e.provenMultiplier}, ${e.provisionalMultiplier}, ${asInt(e.provenPoints,'provenPoints')}, ${asInt(e.provisionalPoints,'provisionalPoints')}, ${asInt(e.awardedPoints,'awardedPoints')}, ${asInt(e.topupPoints ?? 0,'topupPoints')},
            ${e.engineMode}, ${null}, ${e.finalizedAt ?? null}, ${null}, 0, ${e.evaluationHash}, now(), now()
          )
        `;
        evaluationsInserted++;
      } else {
        const prev = existing[0];
        const beforeAwarded = Number(prev.awarded_points ?? 0);
        if (e.awardedPoints >= beforeAwarded) {
          await tx`
            update public.player_performance_evaluations set
              snapshot_id=coalesce(${e.snapshotId??null}::uuid,snapshot_id),status=${e.status}, participated=${e.participated ?? null}, base_eligible_proven=${e.baseEligibleProven},
              max_proven_level=${e.maxProvenLevel}, provisional_level=${e.provisionalLevel}, finalizable_now=${e.finalizableNow},
              possible_higher_blocked_by_unknown=${e.possibleHigherBlockedByUnknown}, blocked_levels=${tx.json((e.blockedLevels ?? []) as any)},
              unknown_reasons=${tx.json((e.unknownReasons ?? []) as any)}, matched_criteria=${tx.json((e.matchedCriteria ?? []) as any)}, level_evals=${tx.json((e.levelEvals ?? []) as any)},
              source_stats=${tx.json((e.sourceStats ?? {}) as any)}, base_points=${asInt(e.basePoints,'basePoints')}, proven_multiplier=${e.provenMultiplier}, provisional_multiplier=${e.provisionalMultiplier},
              proven_points=${asInt(e.provenPoints,'provenPoints')}, provisional_points=${asInt(e.provisionalPoints,'provisionalPoints')}, awarded_points=${asInt(e.awardedPoints,'awardedPoints')},
              topup_points=${Math.max(0, e.awardedPoints - beforeAwarded)}, evaluation_hash=${e.evaluationHash}, last_evaluated_at=now(), finalized_at=${e.finalizedAt ?? null}
            where id=${prev.id}::uuid
          `;
          evaluationsUpdated++;
        }
        const afterAwarded = asInt(e.awardedPoints, 'awardedPoints');
        const delta = afterAwarded - beforeAwarded;
        if (delta !== 0) {
          const action = delta > 0 ? 'topup' : 'manual_debit';
          const reason = delta > 0 ? 'late_correction_topup' : 'late_correction_debit_requires_manual_review';
          // Safety: never auto-debit user balance. Negative correction is recorded for manual approval only.
          const status = delta > 0 ? 'applied' : 'pending_approval';
          const idempotencyKey = `perf_corr:${e.ruleVersion}:${e.lineupSlotId}:${e.matchId}:${e.evaluationHash}:${beforeAwarded}:${afterAwarded}`;
          const corr = await tx`
            insert into public.performance_award_corrections (
              evaluation_id, season_id, profile_id, match_id, lineup_slot_id, action, points_delta,
              before_awarded_points, after_awarded_points, reason, evidence, actor_user_id, approved_by, approved_at, status, idempotency_key
            ) values (
              ${prev.id}::uuid, ${e.seasonId}::uuid, ${e.profileId}::uuid, ${e.matchId}::uuid, ${e.lineupSlotId}::uuid, ${action}, ${delta},
              ${beforeAwarded}, ${afterAwarded}, ${reason}, ${tx.json({ sourceEventKey: e.sourceEventKey, snapshotId:e.snapshotId??null, engineMode: e.engineMode, actor: opts.actor ?? null, autoNegativeBlocked: delta < 0 })},
              ${null}, ${null}, ${delta > 0 ? tx`now()` : null}, ${status}, ${idempotencyKey}
            ) on conflict (idempotency_key) do nothing returning id
          `;
          if (corr.length) correctionsInserted++;
          if (delta < 0) {
            held.add('card_bonus:' + e.lineupSlotId);
            warnings.push('Снижение требует ручной проверки: ' + e.lineupSlotId);
            continue;
          }
        }
      }

      // Materialize performance base award into score_events (same balance source).
      // Uses existing lineup_bonus key (lineup_slot). Never auto-debits on negative correction.
      // Mutual exclusion (B7.7): if legacy lineup_bonus already exists for this slot and there was no
      // prior bonus2 performance evaluation for this same event, block unified apply to avoid
      // concurrent/ambiguous double-path application. Legitimate legacy events not processed by new
      // engine remain untouched (flag-off path handled by service/admin-tools guards).
      if (opts.mode === 'enabled') {
        if (asInt(e.awardedPoints, 'awardedPoints') > 0) {
          const desired = asInt(e.awardedPoints, 'awardedPoints');
          const existingBase = await tx<any[]>`
            select id, points from public.score_events
            where season_id=${e.seasonId}::uuid and profile_id=${e.profileId}::uuid and kind='lineup_bonus' and ref_table='lineup_slot' and ref_id=${e.lineupSlotId}::uuid
            limit 1
          `;
          if (existingBase.length === 0) {
            await tx`
              insert into public.score_events (season_id, profile_id, kind, points, ref_table, ref_id)
              values (${e.seasonId}::uuid, ${e.profileId}::uuid, 'lineup_bonus', ${desired}, 'lineup_slot', ${e.lineupSlotId}::uuid)
              on conflict (season_id, profile_id, kind, ref_table, ref_id) do nothing
            `;
            const check = await tx<any[]>`select id from public.score_events where season_id=${e.seasonId}::uuid and profile_id=${e.profileId}::uuid and kind='lineup_bonus' and ref_table='lineup_slot' and ref_id=${e.lineupSlotId}::uuid limit 1`;
            if (check.length) performanceBaseEventsInserted++; else performanceBaseEventsSkipped++;
          } else {
            const cur = Number(existingBase[0].points ?? 0);
            const hadPriorEvaluation = existing.length > 0;
            if (!hadPriorEvaluation) {
              throw new Error(`Mutual exclusion: legacy lineup_bonus already exists for slot ${e.lineupSlotId} (points=${cur}); unified apply blocked for this event`);
            }
            if (desired > cur) {
              await tx`update public.score_events set points=${desired} where id=${existingBase[0].id}::uuid`;
              performanceBaseEventsUpdated++;
            } else {
              // equal or lower: never auto-debit
              if (desired < cur) warnings.push(`Performance base not decreased (manual review required): ${e.sourceEventKey}`);
              performanceBaseEventsSkipped++;
            }
          }
        } else {
          // awardedPoints == 0 (x0 / not participated / pending without safe base): no auto-credit, no auto-debit.
          performanceBaseEventsSkipped++;
        }
      }
    }

    for (const p of pkg.pointsCompensations) {
      if (held.has(p.sourceEventKey)) continue;
      validateCompensation(p);
      // B7.6: multiplier must come directly from immutable daily snapshot of the original game day.
      const snap = await resolveCompensationMultiplierFromSnapshot(tx, p);
      const effectiveMultiplier = snap.multiplier;
      const calc = computeCompensatedPoints({ sourceKind: p.sourceKind, basePoints: p.basePoints, multiplier: effectiveMultiplier });
      if (calc.compensationPoints < 0) throw new Error('negative compensation');
      if (calc.totalPoints !== p.basePoints + calc.compensationPoints) throw new Error('totalPoints mismatch');

      const existingAward = await tx<any[]>`
        select id, applied_score_event_id, rules_version from public.catchup_points_awards
        where season_id=${p.seasonId}::uuid and profile_id=${p.profileId}::uuid and source_kind=${p.sourceKind}
          and source_event_key=${p.sourceEventKey} and engine_mode=${p.engineMode}
        limit 1
      `;
      if (existingAward.length) {
        const refId = existingAward[0].id;
        const existingAwardRow = await tx<any[]>`select compensation_points, base_points, total_points, multiplier, snapshot_id, game_date from public.catchup_points_awards where id=${refId}::uuid limit 1`;
        if (existingAward[0].rules_version !== p.rulesVersion || existingAwardRow[0]?.snapshot_id !== snap.snapshotId)
          throw new Error('Изменился исходный снимок или версия компенсации');
        const prevComp = Number(existingAwardRow[0]?.compensation_points ?? 0);
        const newComp = calc.compensationPoints;
        if (calc.basePoints > Number(existingAwardRow[0].base_points) && newComp >= prevComp && opts.mode === 'enabled') {
          // Positive topup: increase compensation (including original game day compensation recalculation) without auto-debit.
          const delta = newComp - prevComp;
          await tx`
            update public.catchup_points_awards
            set base_points=${calc.basePoints}, multiplier=${calc.multiplier}, compensation_points=${calc.compensationPoints}, total_points=${calc.totalPoints},
                snapshot_id=${snap.snapshotId}::uuid, game_date=${snap.gameDate}::date, status='awarded', updated_at=now(),
                payload=${tx.json({ actor: opts.actor ?? null, applyRulesVersion: APPLY_RULES_VERSION, basePoints: calc.basePoints, totalPoints: calc.totalPoints, topupFromCompensation: prevComp, snapshotId: snap.snapshotId })}
            where id=${refId}::uuid
          `;
          pointsAwardsInserted++; // counted as applied topup
          if (delta > 0) {
            const seRows = await tx<any[]>`
              insert into public.score_events (season_id, profile_id, kind, points, ref_table, ref_id)
              values (${p.seasonId}::uuid, ${p.profileId}::uuid, 'catchup_compensation', ${delta}, 'catchup_points_awards', ${refId}::uuid)
              on conflict (season_id, profile_id, kind, ref_table, ref_id) do update
              set points = public.score_events.points + EXCLUDED.points
              returning id
            `;
            if (seRows.length) scoreEventsInserted++; else scoreEventsSkipped++;
          }
        } else if (newComp < prevComp) {
          // B7.6: no auto-debit. Record compensation-side pending approval (full amount includes base correction recorded above).
          const compDelta = newComp - prevComp; // negative
          const beforeTotal = Number(existingAwardRow[0]?.total_points ?? (Number(existingAwardRow[0]?.base_points ?? 0) + prevComp));
          const afterTotal = calc.totalPoints;
          const idempotencyKey = `perf_comp_corr:${p.rulesVersion}:${p.sourceEventKey}:${beforeTotal}:${afterTotal}:${snap.snapshotId}`;
          await tx`
            insert into public.performance_award_corrections (
              evaluation_id, season_id, profile_id, match_id, lineup_slot_id, action, points_delta,
              before_awarded_points, after_awarded_points, reason, evidence, actor_user_id, approved_by, approved_at, status, idempotency_key
            ) values (
              ${null}, ${p.seasonId}::uuid, ${p.profileId}::uuid, ${null}, ${null}, 'manual_debit', ${compDelta},
              ${prevComp}, ${newComp}, 'late_correction_compensation_debit_requires_manual_review',
              ${tx.json({ sourceEventKey: p.sourceEventKey, engineMode: p.engineMode, actor: opts.actor ?? null, snapshotId: snap.snapshotId, gameDate: snap.gameDate, baseBefore: Number(existingAwardRow[0]?.base_points ?? 0), baseAfter: calc.basePoints, totalBefore: beforeTotal, totalAfter: afterTotal, autoNegativeBlocked: true })},
              ${null}, ${null}, ${null}, 'pending_approval', ${idempotencyKey}
            ) on conflict (idempotency_key) do nothing
          `;
          warnings.push(`Compensation decrease blocked (manual review required, no auto-debit): ${p.sourceEventKey}; compDelta=${compDelta}; totalBefore=${beforeTotal}; totalAfter=${afterTotal}`);
          pointsAwardsSkipped++;
        } else {
          pointsAwardsSkipped++;
          const se = await tx<any[]>`select 1 from public.score_events where season_id=${p.seasonId}::uuid and profile_id=${p.profileId}::uuid and kind='catchup_compensation' and ref_table='catchup_points_awards' and ref_id=${refId}::uuid limit 1`;
          if (se.length) scoreEventsSkipped++;
        }
        continue;
      }

      const awardRows = await tx<any[]>`
        insert into public.catchup_points_awards (
          season_id, profile_id, matchday_id, game_date, source_kind, source_event_key,
          base_points, multiplier, compensation_points, total_points, snapshot_id, rules_version, engine_mode, status, payload
        ) values (
          ${p.seasonId}::uuid, ${p.profileId}::uuid, ${p.matchdayId ?? null}, ${snap.gameDate}::date, ${p.sourceKind}, ${p.sourceEventKey},
          ${calc.basePoints}, ${calc.multiplier}, ${calc.compensationPoints}, ${calc.totalPoints}, ${snap.snapshotId}::uuid, ${p.rulesVersion}, ${p.engineMode}, ${opts.mode === 'enabled' ? 'awarded' : 'shadowed'},
          ${tx.json({ actor: opts.actor ?? null, applyRulesVersion: APPLY_RULES_VERSION, basePoints: calc.basePoints, totalPoints: calc.totalPoints, snapshotId: snap.snapshotId, snapshotMultiplier: snap.multiplier })}
        ) returning id
      `;
      const awardId = awardRows[0].id;
      pointsAwardsInserted++;

      // Apply compensation DELTA only to existing balance source. Never re-add basePoints.
      if (opts.mode === 'enabled' && calc.compensationPoints > 0) {
        const seRows = await tx<any[]>`
          insert into public.score_events (season_id, profile_id, kind, points, ref_table, ref_id)
          values (${p.seasonId}::uuid, ${p.profileId}::uuid, 'catchup_compensation', ${calc.compensationPoints}, 'catchup_points_awards', ${awardId}::uuid)
          on conflict (season_id, profile_id, kind, ref_table, ref_id) do nothing
          returning id
        `;
        if (seRows.length) {
          scoreEventsInserted++;
          await tx`update public.catchup_points_awards set applied_score_event_id=${seRows[0].id}::uuid, status='awarded', updated_at=now() where id=${awardId}::uuid`;
        } else {
          scoreEventsSkipped++;
        }
      } else if (opts.mode === 'enabled') {
        await tx`update public.catchup_points_awards set status='awarded', updated_at=now() where id=${awardId}::uuid`;
      }
    }

    for (const d of pkg.distanceCompensations) {
      const existing = await tx<any[]>`
        select id from public.catchup_distance_awards
        where season_id=${d.seasonId}::uuid and profile_id=${d.profileId}::uuid and game_date=${d.gameDate}::date and engine_mode=${d.engineMode}
        limit 1
      `;
      if (existing.length) {
        distanceAwardsSkipped++;
        continue;
      }
      if (!Number.isInteger(d.availablePredictions) || !Number.isInteger(d.answeredPredictions) ||
          d.answeredPredictions < 0 || d.answeredPredictions > d.availablePredictions ||
          d.hasAnyAvailablePredictions !== (d.availablePredictions > 0)) {
        throw new Error('Некорректное число прогнозов');
      }
      let { playerPosition, anchor, snapshotId, unusedCompensationCubesBefore: bank } = d;
      if (opts.mode === 'enabled') {
        // Под общей транзакционной блокировкой берём исходную позицию и текущий остаток.
        const snapshots = await tx`select id,player_position,anchor_top3_avg_position,anchor_active_count
          from public.catchup_daily_snapshots
          where profile_id=${d.profileId} and season_id=${d.seasonId} and game_date=${d.gameDate}::date
            and engine_mode='enabled' and (${snapshotId ?? null}::uuid is null or id=${snapshotId ?? null}::uuid)
          limit 2`;
        const snapshot = snapshots[0];
        if (!snapshot || snapshots.length !== 1) throw new Error('Нет однозначного снимка дистанции за игровой день');
        snapshotId = snapshot.id;
        playerPosition = Number(snapshot.player_position);
        anchor = { top3AveragePosition: Number(snapshot.anchor_top3_avg_position),
          activeCount: Number(snapshot.anchor_active_count), topProfileIds: [] };
        const [stock] = await tx`select count(*)::int as unused from public.dice
          where season_id=${d.seasonId} and profile_id=${d.profileId} and source='catchup' and consumed_at is null`;
        bank = stock!.unused;
      }
      const award = computeDistanceCatchupAward({
        gameDate: d.gameDate,
        playerPosition,
        anchor,
        availablePredictions: d.availablePredictions,
        answeredPredictions: d.answeredPredictions,
        unusedCompensationCubesBefore: bank,
        hasAnyAvailablePredictions: d.hasAnyAvailablePredictions,
      });
      const idempotencyKey = `catchup_distance:${d.rulesVersion}:${d.seasonId}:${d.profileId}:${d.gameDate}:${d.engineMode}`;
      const awardRows = await tx<any[]>`
        insert into public.catchup_distance_awards (
          season_id, profile_id, game_date, matchday_id, available_predictions, answered_predictions, prediction_coverage,
          qualified, distance_gap_ratio, reward_tier, cubes_wood, cubes_silver, cubes_total,
          bank_unused_before, bank_unused_after, snapshot_id, rules_version, engine_mode, status, idempotency_key, payload
        ) values (
          ${d.seasonId}::uuid, ${d.profileId}::uuid, ${d.gameDate}::date, ${d.matchdayId ?? null}, ${d.availablePredictions}, ${d.answeredPredictions}, ${d.availablePredictions > 0 ? d.answeredPredictions / d.availablePredictions : 0},
          ${award.qualified}, ${award.gap.gapRatio}, ${award.reward.tier}, ${award.reward.wood}, ${award.reward.silver}, ${award.reward.total},
          ${award.bankUnusedBefore}, ${award.bankUnusedAfter}, ${snapshotId ?? null}, ${d.rulesVersion}, ${d.engineMode}, ${opts.mode === 'enabled' ? 'awarded' : 'shadowed'}, ${idempotencyKey},
          ${tx.json({ actor: opts.actor ?? null, qualificationReason: award.qualificationReason, bankCapApplied: award.bankCapApplied })}
        ) returning id
      `;
      distanceAwardsInserted++;
      const awardId = awardRows[0].id;

      // Award dice only when apply mode and award is qualified with cubes; idempotent because award row is unique.
      if (opts.mode === 'enabled' && award.qualified && award.reward.total > 0) {
        for (let i = 0; i < award.reward.wood; i++) {
          await tx`insert into public.dice (season_id, profile_id, tier, sides, source) values (${d.seasonId}::uuid, ${d.profileId}::uuid, 'wood', ${DICE_SIDES.wood}, 'catchup')`;
          diceInserted++;
        }
        for (let i = 0; i < award.reward.silver; i++) {
          await tx`insert into public.dice (season_id, profile_id, tier, sides, source) values (${d.seasonId}::uuid, ${d.profileId}::uuid, 'silver', ${DICE_SIDES.silver}, 'catchup')`;
          diceInserted++;
        }
        await tx`update public.catchup_distance_awards set status='awarded', updated_at=now() where id=${awardId}::uuid`;
      } else if (opts.mode === 'enabled') {
        await tx`update public.catchup_distance_awards set status='awarded', updated_at=now() where id=${awardId}::uuid`;
      }
    }

    if (opts.mode === 'enabled') for (const e of evaluations) {
      if (!e.awardedPoints || held.has('card_bonus:' + e.lineupSlotId)) continue;
      const [award] = await tx`
        select a.total_points from catchup_points_awards a
        join score_events se on se.ref_id=${e.lineupSlotId} and se.ref_table='lineup_slot' and se.kind='lineup_bonus'
          and se.profile_id=a.profile_id and se.season_id=a.season_id and se.points=a.base_points
        where a.profile_id=${e.profileId} and a.season_id=${e.seasonId} and a.engine_mode='enabled'
          and a.status='awarded' and a.source_kind='card_bonus' and a.source_event_key=${'card_bonus:' + e.lineupSlotId}`;
      if (!award) throw new Error('Нет согласованной проводки');
      const priorAward = opts.onFirstAward && (await tx`select 1 from lineup_card_results
        where lineup_slot_id=${e.lineupSlotId} and awarded`).length > 0;
      const [result] = await tx`
        insert into lineup_card_results (lineup_slot_id,profile_id,match_id,card_instance_id,rarity,points,awarded,method,awarded_at)
        values (${e.lineupSlotId},${e.profileId},${e.matchId},${e.cardInstanceId},${e.cardRarity},${award.total_points},true,'auto',now())
        on conflict (lineup_slot_id) do update set points=excluded.points, awarded=true, awarded_at=now()
        where lineup_card_results.points < excluded.points returning id`;
      if (!result) continue;
      if (!priorAward) await opts.onFirstAward?.(tx);
      const [report] = await tx`insert into card_bonus_reports (season_id,source,summary)
        values (${e.seasonId},'batch',${tx.json({ unified: true })}) returning id`;
      await tx`insert into card_bonus_report_items
          (report_id,season_id,profile_id,lineup_slot_id,match_id,card_instance_id,awarded,points,slot,role_group,rarity,rating,
           card_name,card_photo_url,card_team_name,home_team_name,away_team_name,kickoff_at,created_at)
        select ${report!.id},ls.season_id,ls.profile_id,ls.id,ls.match_id,ci.id,true,${award.total_points},ls.slot,c.role_group,c.rarity,c.rating,
          c.player_name,c.photo_url,c.nationality,m.home_name,m.away_name,m.kickoff_utc,now()
        from lineup_slots ls join card_instances ci on ci.id=ls.card_instance_id join cards c on c.id=ci.card_id
        join matches m on m.id=ls.match_id where ls.id=${e.lineupSlotId}`;
    }

    if (opts.mode==='enabled' && (evaluationsInserted || evaluationsUpdated)) await opts.onEvaluation?.(tx);
    const afterRows = await tx<{ balance: number }[]>`
      select coalesce(sum(points),0)::int as balance from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid
    `;
    const balanceAfter = Number(afterRows[0]?.balance ?? 0);

    return {
      ok: true,
      mode: opts.mode,
      db,
      evaluationsInserted,
      evaluationsUpdated,
      correctionsInserted,
      performanceBaseEventsInserted,
      performanceBaseEventsUpdated,
      performanceBaseEventsSkipped,
      pointsAwardsInserted,
      pointsAwardsSkipped,
      scoreEventsInserted,
      scoreEventsSkipped,
      distanceAwardsInserted,
      distanceAwardsSkipped,
      diceInserted,
      balanceBefore,
      balanceAfter,
      warnings,
    } satisfies ApplyResult;
  });
}
