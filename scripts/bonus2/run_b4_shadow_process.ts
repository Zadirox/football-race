import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { closeDb, db } from '../../lib/db';
import { currentMoscowGameDate, validateSnapshotSource, buildShadowRows, computeShadowAwardsForRow, B4_SHADOW_LOCK_KEY1, B4_SHADOW_LOCK_KEY2, B4_SHADOW_PROCESS_NAME, buildShadowRunIdempotencyKey, type ShadowSnapshotSource, type BankState } from '../../lib/bonus2/catchup/shadow-process';
import { CATCHUP_SNAPSHOT_RULES_VERSION } from '../../lib/bonus2/catchup/snapshots';
import { CATCHUP_DISTANCE_RULES_VERSION, buildDistanceAwardIdempotencyKey } from '../../lib/bonus2/catchup/distance';
import { gameDayWindow } from '../../lib/time';

type Args = {
  gameDate: string;
  seasonId?: string;
  seasonSlug?: string;
  snapshotJson?: string;
  captureLive: boolean;
  allowLiveCapture: boolean;
  confirmShadow: boolean;
  mode: string;
};

function parseArgs(argv: string[]): Args {
  const out: Args = { gameDate: '', captureLive: false, allowLiveCapture: false, confirmShadow: false, mode: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--game-date') { out.gameDate = v ?? ''; i++; }
    else if (a === '--season-id') { out.seasonId = v; i++; }
    else if (a === '--season-slug') { out.seasonSlug = v; i++; }
    else if (a === '--snapshot-json') { out.snapshotJson = v; i++; }
    else if (a === '--capture-live') { out.captureLive = true; }
    else if (a === '--allow-live-capture') { out.allowLiveCapture = true; }
    else if (a === '--confirm-shadow') { out.confirmShadow = true; }
    else if (a === '--mode') { out.mode = v ?? ''; i++; }
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: tsx scripts/bonus2/run_b4_shadow_process.ts --mode shadow --confirm-shadow --game-date YYYY-MM-DD|today (--season-id <uuid> | --season-slug <slug>) (--snapshot-json <path> | --capture-live --allow-live-capture)\n` +
        `Safety: manual only. Writes ONLY to shadow tables (catchup_daily_snapshots, catchup_distance_awards). No score_events/dice_rolls/season_players/profiles/achievements/chests.`);
      process.exit(0);
    }
  }
  return out;
}

function die(msg: string): never { console.error(`ERROR: ${msg}`); process.exit(2); }

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode !== 'shadow') die('mode must be "shadow" (--mode shadow).');
  if (!args.confirmShadow) die('explicit confirmation required (--confirm-shadow).');
  if (process.env.B4_SHADOW_PROCESS_ENABLED === 'false') die('B4_SHADOW_PROCESS_ENABLED=false');

  const gameDate = args.gameDate === 'today' ? currentMoscowGameDate(new Date()) : args.gameDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gameDate)) die('game-date must be YYYY-MM-DD or today');
  if (!args.seasonId && !args.seasonSlug) die('provide --season-id or --season-slug');
  if (!!args.snapshotJson === args.captureLive) die('provide exactly one source: --snapshot-json <path> OR --capture-live --allow-live-capture');
  if (args.captureLive && !args.allowLiveCapture) die('live capture requires explicit --allow-live-capture');

  const sql = db();
  try {
    const seasonRows = args.seasonId
      ? await sql`select id, slug, status from public.seasons where id = ${args.seasonId}::uuid limit 1`
      : await sql`select id, slug, status from public.seasons where slug = ${args.seasonSlug!} limit 1`;
    if (!seasonRows.length) die('season not found');
    const season = seasonRows[0] as any;
    const seasonId = String(season.id);

    // Build source snapshot (trusted input only).
    let source: ShadowSnapshotSource;
    if (args.snapshotJson) {
      const raw = JSON.parse(fs.readFileSync(path.resolve(args.snapshotJson), 'utf8'));
      source = raw as ShadowSnapshotSource;
      // allow file to omit seasonId/gameDate if CLI provided them; but validate will enforce match
      source.seasonId = source.seasonId || seasonId;
      source.gameDate = (source.gameDate || gameDate) as any;
      source.sourceType = source.sourceType || 'snapshot_json';
      source.sourceRef = source.sourceRef || path.resolve(args.snapshotJson);
      source.capturedAt = source.capturedAt || new Date().toISOString();
    } else {
      // Live capture is explicit and labeled. It captures current DB state at run time.
      // Safety: only for the current Moscow game date unless explicitly allowed by operator providing that date.
      const current = currentMoscowGameDate(new Date());
      if (gameDate !== current) {
        die(`live capture refused for historical/non-current gameDate ${gameDate}. Current Moscow gameDate is ${current}. Provide --snapshot-json for historical dates.`);
      }
      // Capture points from score_events ledger (deterministic) and positions from season_players (current state).
      const rows = await sql`
        with pts as (
          select profile_id, coalesce(sum(points),0)::int as points
          from public.score_events
          where season_id = ${seasonId}::uuid
          group by profile_id
        ), ans as (
          select a.profile_id,
                 count(*)::int as available_predictions,
                 count(a.answered_at)::int as answered_predictions,
                 max(a.answered_at) as last_answer_at
          from public.matchday_answers_v a
          where a.season_id = ${seasonId}::uuid
          group by a.profile_id
        )
        select sp.profile_id::text as "profileId",
               coalesce(pts.points,0)::int as points,
               sp.position::int as position,
               to_char(coalesce(ans.last_answer_at at time zone 'Europe/Moscow', now() at time zone 'Europe/Moscow')::date, 'YYYY-MM-DD') as "lastActivityGameDate",
               coalesce(ans.available_predictions,0)::int as "availablePredictions",
               coalesce(ans.answered_predictions,0)::int as "answeredPredictions",
               (coalesce(ans.available_predictions,0) > 0) as "hasAnyAvailablePredictions"
        from public.season_players sp
        left join pts on pts.profile_id = sp.profile_id
        left join ans on ans.profile_id = sp.profile_id
        where sp.season_id = ${seasonId}::uuid and sp.is_active = true
        order by sp.profile_id::text
      `;
      source = {
        sourceType: 'live_db_capture',
        sourceRef: `db:${season.slug}:gameDate=${gameDate}`,
        capturedAt: new Date().toISOString(),
        gameDate: gameDate as any,
        seasonId,
        rows: rows.map((r: any) => ({
          profileId: String(r.profileId),
          points: Number(r.points),
          position: Number(r.position),
          lastActivityGameDate: r.lastActivityGameDate ? String(r.lastActivityGameDate) : null,
          availablePredictions: Number(r.availablePredictions ?? 0),
          answeredPredictions: Number(r.answeredPredictions ?? 0),
          hasAnyAvailablePredictions: Boolean(r.hasAnyAvailablePredictions),
        })),
      };
    }

    validateSnapshotSource(source, { seasonId, gameDate: gameDate as any });
    const { active, pointsAnchor, distanceAnchor, rulesVersion } = buildShadowRows({
      seasonId, gameDate: gameDate as any, source, mode: 'shadow',
    });

    const window = gameDayWindow(gameDate as any);
    console.log(`[${B4_SHADOW_PROCESS_NAME}] season=${season.slug} (${seasonId}) gameDate=${gameDate} window=${window.opensAt.toISOString()}..${window.closesAt.toISOString()}`);
    console.log(`source=${source.sourceType} ref=${source.sourceRef} capturedAt=${source.capturedAt} rows=${source.rows.length} active=${active.length}`);
    console.log(`pointsAnchor.top3Avg=${pointsAnchor.top3AveragePoints} distanceAnchor.top3Avg=${distanceAnchor.top3AveragePosition}`);

    const summary = await sql.begin(async (tx) => {
      // Parallel-run protection: transaction-scoped advisory lock.
      const lock = await tx`select pg_try_advisory_xact_lock(${B4_SHADOW_LOCK_KEY1}, ${B4_SHADOW_LOCK_KEY2}) as locked`;
      if (!lock[0]?.locked) throw new Error('Shadow process is already running (advisory lock not acquired).');

      // Load shadow bank state ONLY from shadow tables.
      const bankRows = await tx`
        select distinct on (profile_id)
          profile_id::text as "profileId",
          bank_unused_after::int as "unused",
          game_date::text as "lastAwardGameDate"
        from public.catchup_distance_awards
        where season_id = ${seasonId}::uuid and engine_mode = 'shadow' and status in ('shadowed','calculated')
        order by profile_id, game_date desc, created_at desc
      `;
      const bank = new Map<string, BankState>();
      for (const r of bankRows as any[]) bank.set(String(r.profileId), { unusedCompensationCubes: Number(r.unused ?? 0), lastAwardGameDate: String(r.lastAwardGameDate) });

      let snapshotsInserted = 0;
      let snapshotsSkippedExisting = 0;
      let distanceAwardsInserted = 0;
      let distanceAwardsSkippedExisting = 0;

      for (const row of source.rows) {
        const bankBefore = bank.get(row.profileId) ?? { unusedCompensationCubes: 0, lastAwardGameDate: null };
        const { snapshot, award } = computeShadowAwardsForRow({
          seasonId, gameDate: gameDate as any, rulesVersion, row, active, bankBefore,
        });

        // Immutable snapshot insert.
        const snapRows = await tx`
          insert into public.catchup_daily_snapshots (
            season_id, profile_id, game_date,
            anchor_top3_avg_points, anchor_top3_avg_position, anchor_active_count,
            player_points, player_position, points_gap_ratio, distance_gap_ratio,
            points_multiplier, distance_reward_tier, rules_version, engine_mode, source, payload
          ) values (
            ${seasonId}::uuid, ${row.profileId}::uuid, ${gameDate}::date,
            ${snapshot.pointsAnchor.top3AveragePoints}, ${snapshot.distanceAnchor.top3AveragePosition}, ${snapshot.distanceAnchor.activeCount},
            ${snapshot.playerPoints}, ${snapshot.playerPosition}, ${snapshot.points.gapRatio}, ${snapshot.distanceGap.gapRatio},
            ${snapshot.points.multiplier}, ${snapshot.distanceReward.tier}, ${rulesVersion}, 'shadow', ${`shadow_process:${source.sourceType}`},
            ${tx.json({
              process: B4_SHADOW_PROCESS_NAME,
              sourceType: source.sourceType,
              sourceRef: source.sourceRef,
              capturedAt: source.capturedAt,
              gameDayWindow: { opensAt: window.opensAt.toISOString(), closesAt: window.closesAt.toISOString() },
              points: snapshot.points,
              distanceGap: snapshot.distanceGap,
              distanceReward: snapshot.distanceReward,
              anchorTopProfileIds: snapshot.pointsAnchor.topProfileIds,
              distanceTopProfileIds: snapshot.distanceAnchor.topProfileIds,
            })}
          )
          on conflict (season_id, profile_id, game_date, rules_version, engine_mode) do nothing
          returning id
        `;
        if (snapRows.length) snapshotsInserted++; else snapshotsSkippedExisting++;
        const snapshotId = snapRows[0]?.id ?? null;

        const idempotencyKey = buildDistanceAwardIdempotencyKey({ seasonId, profileId: row.profileId, gameDate, rulesVersion: CATCHUP_DISTANCE_RULES_VERSION });
        const distRows = await tx`
          insert into public.catchup_distance_awards (
            season_id, profile_id, game_date, matchday_id,
            available_predictions, answered_predictions, prediction_coverage,
            qualified, distance_gap_ratio, reward_tier,
            cubes_wood, cubes_silver, cubes_total,
            bank_unused_before, bank_unused_after,
            snapshot_id, rules_version, engine_mode, status, idempotency_key, payload
          ) values (
            ${seasonId}::uuid, ${row.profileId}::uuid, ${gameDate}::date, null,
            ${row.availablePredictions}, ${row.answeredPredictions}, ${row.availablePredictions > 0 ? row.answeredPredictions / row.availablePredictions : 0},
            ${award.qualified}, ${award.gap.gapRatio}, ${award.reward.tier},
            ${award.reward.wood}, ${award.reward.silver}, ${award.reward.total},
            ${award.bankUnusedBefore}, ${award.bankUnusedAfter},
            ${snapshotId}, ${CATCHUP_DISTANCE_RULES_VERSION}, 'shadow', 'shadowed', ${idempotencyKey},
            ${tx.json({
              process: B4_SHADOW_PROCESS_NAME,
              qualificationReason: award.qualificationReason,
              bankCapApplied: award.bankCapApplied,
              sourceType: source.sourceType,
              sourceRef: source.sourceRef,
              capturedAt: source.capturedAt,
              noRealDiceRoll: true,
              noRealScoreEvent: true,
            })}
          )
          on conflict (idempotency_key) do nothing
          returning id
        `;
        if (distRows.length) distanceAwardsInserted++; else distanceAwardsSkippedExisting++;

        // Update in-memory bank state only for this run's shadow chain.
        bank.set(row.profileId, { unusedCompensationCubes: award.bankUnusedAfter, lastAwardGameDate: gameDate });
      }

      const summary = {
        process: B4_SHADOW_PROCESS_NAME,
        seasonId,
        gameDate,
        mode: 'shadow' as const,
        sourceType: source.sourceType,
        sourceRef: source.sourceRef,
        capturedAt: source.capturedAt,
        rulesVersion,
        participantsTotal: source.rows.length,
        activeParticipants: active.length,
        snapshotsInserted,
        snapshotsSkippedExisting,
        distanceAwardsInserted,
        distanceAwardsSkippedExisting,
        pointsAnchorTop3Avg: pointsAnchor.top3AveragePoints,
        distanceAnchorTop3Avg: distanceAnchor.top3AveragePosition,
        noTrustedSnapshot: false as const,
        noRealAccruals: true as const,
      };

      // Журнал запуска (идемпотентность/наблюдаемость). Таблица создаётся hardening-миграцией.
      await tx`
        insert into public.b4_shadow_runs (
          process, season_id, game_date, rules_version, engine_mode, source_type, source_ref, captured_at,
          idempotency_key, participants_total, active_participants, snapshots_inserted, snapshots_skipped_existing,
          distance_awards_inserted, distance_awards_skipped_existing, no_real_accruals, payload
        ) values (
          ${summary.process}, ${summary.seasonId}::uuid, ${summary.gameDate}::date, ${summary.rulesVersion}, 'shadow',
          ${summary.sourceType}, ${summary.sourceRef}, ${summary.capturedAt}::timestamptz,
          ${buildShadowRunIdempotencyKey(summary.seasonId, summary.gameDate as any, summary.rulesVersion)},
          ${summary.participantsTotal}, ${summary.activeParticipants}, ${summary.snapshotsInserted}, ${summary.snapshotsSkippedExisting},
          ${summary.distanceAwardsInserted}, ${summary.distanceAwardsSkippedExisting}, true,
          ${tx.json({ noRealAccruals: true, noScoreEvents: true, noDiceRolls: true, noSeasonPlayersUpdates: true, noAchievements: true, noChests: true })}
        ) on conflict (idempotency_key) do nothing
      `;

      return summary;
    });

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await closeDb();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
