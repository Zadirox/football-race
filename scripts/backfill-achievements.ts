/**
 * Retroactive achievements backfill (Phase 1).
 *
 * Safety:
 * - Dry-run by default (no DB writes).
 * - Real writes require BOTH: --write and --confirm BACKFILL_ACHIEVEMENTS
 * - No auto-run. Do not run against real DB without explicit user approval.
 * - Only achievements with retroactive yes/partial are eligible in write mode.
 * - Only reliable metrics from existing data are synced; unreliable/draft metrics are skipped.
 * - Write mode inserts idempotent grant/state rows only; it does NOT auto-issue pack/point rewards to avoid accidental reward side effects. Review grants after backfill if reward issuance is needed.
 *
 * Usage:
 *   npx tsx scripts/backfill-achievements.ts
 *   npx tsx scripts/backfill-achievements.ts --season <season-uuid> --profile <profile-uuid>
 *   npx tsx scripts/backfill-achievements.ts --write --confirm BACKFILL_ACHIEVEMENTS
 */

import { existsSync, readFileSync } from 'node:fs';
import postgres from 'postgres';
import { ACHIEVEMENTS_CATALOG } from '../lib/achievements/catalog';
import { highestTierForProgress, tierRank } from '../lib/achievements/evaluate';

type Args = {
  write: boolean;
  confirm: string | null;
  seasonId: string | null;
  profileId: string | null;
};

const RELIABLE_METRICS = [
  'predictions_made',
  'correct_answers',
  'exact_score_hits',
  'matchdays_participated',
  'active_matchdays',
  'board_moves',
  'packs_opened',
  'cards_collected',
  'epic_legend_cards_obtained',
  'lineups_saved',
  'lineup_bonuses_received',
  'season_finished',
] as const;

type ReliableMetric = (typeof RELIABLE_METRICS)[number];
type MetricMap = Record<ReliableMetric, number>;

const LIFETIME_SEASON_KEY = '00000000-0000-0000-0000-000000000000';

function loadEnvFiles(): void {
  for (const file of ['.env.local', '.env']) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      const key = match[1] as string;
      if (process.env[key]) continue;
      let value = (match[2] as string).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

function parseArgs(argv: string[]): Args {
  const args: Args = { write: false, confirm: null, seasonId: null, profileId: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--write') args.write = true;
    else if (a === '--confirm') args.confirm = argv[++i] ?? null;
    else if (a === '--season') args.seasonId = argv[++i] ?? null;
    else if (a === '--profile') args.profileId = argv[++i] ?? null;
  }
  return args;
}

function toNum(value: number | string | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

async function loadReliableMetrics(sql: ReturnType<typeof postgres>, profileId: string, seasonId: string): Promise<MetricMap> {
  const [row] = await sql<Record<string, number | string>[]>`
    select
      (select count(*) from answers a where a.profile_id = ${profileId}) as predictions_made,
      (select count(*) from answers a where a.profile_id = ${profileId} and a.is_correct = true) as correct_answers,
      (
        select count(*) from answers a
        join questions q on q.id = a.question_id
        where a.profile_id = ${profileId} and a.is_correct = true and q.kind = 'exact_score'
      ) as exact_score_hits,
      (select count(distinct q.matchday_id) from answers a join questions q on q.id = a.question_id where a.profile_id = ${profileId}) as matchdays_participated,
      (select count(distinct q.matchday_id) from answers a join questions q on q.id = a.question_id where a.profile_id = ${profileId}) as active_matchdays,
      (select count(*) from cell_events ce where ce.profile_id = ${profileId} and ce.roll_id is not null) as board_moves,
      (select count(*) from pack_grants pg where pg.profile_id = ${profileId} and pg.opened_at is not null) as packs_opened,
      (select count(*) from card_instances ci where ci.owner_id = ${profileId}) as cards_collected,
      (select count(*) from card_instances ci join cards c on c.id = ci.card_id where ci.owner_id = ${profileId} and c.rarity in ('epic','legend')) as epic_legend_cards_obtained,
      (select count(*) from lineup_slots ls where ls.profile_id = ${profileId}) as lineups_saved,
      (select count(*) from lineup_card_results lcr where lcr.profile_id = ${profileId} and lcr.awarded = true) as lineup_bonuses_received,
      (select count(*) from season_players sp where sp.profile_id = ${profileId} and sp.season_id = ${seasonId} and sp.finished_at is not null) as season_finished
  `;

  const result = {} as MetricMap;
  for (const metric of RELIABLE_METRICS) result[metric] = toNum(row?.[metric]);
  return result;
}

async function backfillProfile(sql: ReturnType<typeof postgres>, profileId: string, seasonId: string, write: boolean): Promise<number> {
  const metrics = await loadReliableMetrics(sql, profileId, seasonId);
  let newGrants = 0;

  const retroAllowed = new Set(['yes', 'partial']);
  for (const def of ACHIEVEMENTS_CATALOG) {
    if (!retroAllowed.has(def.retroactive)) continue;
    if (!RELIABLE_METRICS.includes(def.metric as ReliableMetric)) continue;
    const value = metrics[def.metric as ReliableMetric] ?? 0;
    const thresholds = def.tiers.map((t) => t.threshold);
    const highest = highestTierForProgress(thresholds, value);
    const scopedSeasonId = def.scope === 'seasonal' ? seasonId : null;

    if (!write) {
      if (highest) {
        const reached = def.tiers.filter((t) => value >= t.threshold).length;
        newGrants += reached; // dry-run: "potential tiers reached" count
      }
      continue;
    }

    await sql.begin(async (tx) => {
      const [state] = await tx<{ id: string; highest_tier: string | null }[]>`
        select id, highest_tier from achievement_user_state
        where profile_id = ${profileId}
          and achievement_id = ${def.id}
          and coalesce(season_id, ${LIFETIME_SEASON_KEY}::uuid) = coalesce(${scopedSeasonId}::uuid, ${LIFETIME_SEASON_KEY}::uuid)
        limit 1 for update
      `;

      if (state) {
        await tx`
          update achievement_user_state
          set progress = ${Math.max(0, Math.floor(value))},
              highest_tier = case
                when ${highest}::text is null then highest_tier
                when highest_tier is null then ${highest}
                when case ${highest} when 'bronze' then 0 when 'silver' then 1 when 'gold' then 2 when 'diamond' then 3 else -1 end
                   > case highest_tier when 'bronze' then 0 when 'silver' then 1 when 'gold' then 2 when 'diamond' then 3 else -1 end
                then ${highest}
                else highest_tier
              end,
              unlocked_at = case when ${highest}::text is null then unlocked_at else coalesce(unlocked_at, now()) end,
              updated_at = now()
          where id = ${state.id}
        `;
      } else {
        await tx`
          insert into achievement_user_state (profile_id, season_id, achievement_id, progress, highest_tier, unlocked_at, updated_at)
          values (${profileId}, ${scopedSeasonId}, ${def.id}, ${Math.max(0, Math.floor(value))}, ${highest}, ${highest ? sql`now()` : null}, now())
          on conflict (profile_id, achievement_id, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid))
          do update set progress = excluded.progress, updated_at = now()
        `;
      }

      if (!highest) return;
      const highestRank = tierRank(highest);
      for (const tierDef of def.tiers) {
        if (tierRank(tierDef.tier) > highestRank) continue;
        const reward = tierDef.reward;
        const inserted = await tx<{ id: string }[]>`
          insert into achievement_grants (profile_id, season_id, achievement_id, tier, reward_kind, reward_amount, reward_note, granted_at)
          values (${profileId}, ${scopedSeasonId}, ${def.id}, ${tierDef.tier}, ${reward.kind}, ${reward.amount ?? null}, ${reward.note ?? null}, now())
          on conflict (profile_id, achievement_id, tier, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid))
          do nothing
          returning id
        `;
        if (inserted[0]) newGrants += 1;
      }
    });
  }

  return newGrants;
}

async function main(): Promise<void> {
  loadEnvFiles();
  const args = parseArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL?.trim() || process.env.SUPABASE_DB_URL?.trim();
  if (!databaseUrl) throw new Error('DATABASE_URL/SUPABASE_DB_URL is required');

  const sql = postgres(databaseUrl, { max: 3, prepare: false, onnotice: () => {} });
  const isWrite = args.write && args.confirm === 'BACKFILL_ACHIEVEMENTS';
  if (args.write && !isWrite) throw new Error('Refusing to write: pass --confirm BACKFILL_ACHIEVEMENTS with --write');

  console.log(`[achievements-backfill] mode=${isWrite ? 'WRITE' : 'DRY_RUN'}`);
  console.log(`[achievements-backfill] reliable metrics: ${RELIABLE_METRICS.join(', ')}`);
  console.log('[achievements-backfill] retroactive: yes/partial only');
  console.warn(
    '[achievements-backfill] WARNING: this script inserts idempotent achievement grant/state rows only. It does NOT issue pack/point reward side effects. If retroactive rewards are required, run a separate deliberate, idempotent reward issuance step after review.',
  );

  try {
    const seasonRows = args.seasonId
      ? await sql<{ id: string }[]>`select id from seasons where id = ${args.seasonId} limit 1`
      : await sql<{ id: string }[]>`select id from seasons order by starts_on desc limit 1`;
    const seasonId = seasonRows[0]?.id ?? null;
    if (!seasonId) throw new Error('No season found. Pass --season <uuid>.');

    const profiles = args.profileId
      ? await sql<{ id: string }[]>`select id from profiles where id = ${args.profileId} limit 1`
      : await sql<{ id: string }[]>`select distinct sp.profile_id as id from season_players sp where sp.season_id = ${seasonId} order by sp.profile_id`;

    console.log(`[achievements-backfill] season=${seasonId} profiles=${profiles.length}`);
    let total = 0;
    for (const p of profiles) {
      const n = await backfillProfile(sql, p.id, seasonId, isWrite);
      total += n;
      console.log(`[${isWrite ? 'write' : 'dry-run'}] profile=${p.id} ${isWrite ? 'newGrants' : 'potentialTierReaches'}=${n}`);
    }
    console.log(`[achievements-backfill] done total=${total} ${isWrite ? 'newGrants' : 'potentialTierReaches'}`);
    if (isWrite) {
      console.warn(
        '[achievements-backfill] WRITE COMPLETE: grant/state rows may exist without pack/point reward side effects. Review grants before any reward issuance.',
      );
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
