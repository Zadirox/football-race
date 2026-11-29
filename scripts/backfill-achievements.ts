/**
 * Retroactive achievements backfill (Phase 1).
 *
 * Safety:
 * - Dry-run by default (no DB writes).
 * - Real writes require BOTH: --write and --confirm BACKFILL_ACHIEVEMENTS
 * - No auto-run. Do not run against real DB without explicit user approval.
 * - Only achievements with retroactive yes/partial are eligible in write mode.
 * - Only reliable metrics from existing data are synced; unreliable/draft metrics are skipped.
 * - B3b: Write mode may issue retroactive rewards (points/packs) idempotently when deserved by reliable data.
 *   Reward issuance uses deterministic grant keys and conflict guards to avoid duplicates.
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


async function issueBackfillReward(
  tx: ReturnType<typeof postgres>,
  input: { grantId: string; profileId: string; seasonId: string | null; reward: { kind: string; amount?: number; note?: string } },
): Promise<'issued' | 'pending'> {
  const { grantId, profileId, seasonId, reward } = input;
  if (reward.kind === 'points') {
    const amount = Math.max(0, Math.floor(toNum(reward.amount ?? 0)));
    if (!seasonId || amount <= 0) {
      await tx`update achievement_grants set reward_status='pending', reward_error=${!seasonId ? 'season_required_for_points' : 'invalid_amount'} where id=${grantId}`;
      return 'pending';
    }
    await tx`
      insert into score_events (season_id, profile_id, kind, points, ref_table, ref_id)
      values (${seasonId}, ${profileId}, 'achievement_reward', ${amount}, 'achievement_grant', ${grantId})
      on conflict (season_id, profile_id, kind, ref_table, ref_id)
      do update set points = excluded.points
    `;
    await tx`update achievement_grants set reward_status='issued', reward_issued_at=now(), reward_error=null where id=${grantId}`;
    return 'issued';
  }

  if (reward.kind === 'pack' || reward.kind === 'valuable_pack') {
    if (!seasonId) {
      await tx`update achievement_grants set reward_status='pending', reward_error='season_required_for_pack_reward' where id=${grantId}`;
      return 'pending';
    }
    const amount = Math.max(1, Math.floor(toNum(reward.amount ?? 1)));
    const packRows = await tx<{ id: string }[]>`
      select p.id
      from packs p
      join card_sets cs on cs.id = p.set_id
      where p.is_active = true and cs.is_active = true
      order by case
        when ${reward.kind} = 'valuable_pack' and cs.kind = 'club' then 0
        when ${reward.kind} = 'pack' and cs.kind = 'national' then 0
        else 1
      end, p.id
      limit 1
    `;
    const packId = packRows[0]?.id;
    if (!packId) {
      await tx`update achievement_grants set reward_status='pending', reward_error='no_active_pack_available' where id=${grantId}`;
      return 'pending';
    }
    for (let i = 0; i < amount; i += 1) {
      await tx`
        insert into pack_grants (season_id, profile_id, pack_id, source, grant_index, reward_ref_id)
        values (${seasonId}, ${profileId}, ${packId}, 'admin', ${i + 1}, ${grantId}::uuid)
        on conflict (reward_ref_id, grant_index) where reward_ref_id is not null
        do nothing
      `;
    }
    await tx`update achievement_grants set reward_status='issued', reward_issued_at=now(), reward_error=null where id=${grantId}`;
    return 'issued';
  }

  await tx`update achievement_grants set reward_status='issued', reward_issued_at=now(), reward_error=null where id=${grantId}`;
  return 'issued';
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
          do update set
            progress = excluded.progress,
            highest_tier = case
              when achievement_user_state.highest_tier is null then excluded.highest_tier
              when excluded.highest_tier is null then achievement_user_state.highest_tier
              when case excluded.highest_tier when 'bronze' then 0 when 'silver' then 1 when 'gold' then 2 when 'diamond' then 3 else -1 end
                 > case achievement_user_state.highest_tier when 'bronze' then 0 when 'silver' then 1 when 'gold' then 2 when 'diamond' then 3 else -1 end
              then excluded.highest_tier
              else achievement_user_state.highest_tier
            end,
            unlocked_at = coalesce(achievement_user_state.unlocked_at, excluded.unlocked_at),
            updated_at = now()
        `;
      }

      if (!highest) return;
      const highestRank = tierRank(highest);
      for (const tierDef of def.tiers) {
        if (tierRank(tierDef.tier) > highestRank) continue;
        const reward = tierDef.reward;
        const initialRewardStatus: 'issued' | 'pending' =
          reward.kind === 'points' || reward.kind === 'pack' || reward.kind === 'valuable_pack' ? 'pending' : 'issued';
        const inserted = await tx<{ id: string }[]>`
          insert into achievement_grants (profile_id, season_id, achievement_id, tier, reward_kind, reward_amount, reward_note, granted_at, reward_status)
          values (${profileId}, ${scopedSeasonId}, ${def.id}, ${tierDef.tier}, ${reward.kind}, ${reward.amount ?? null}, ${reward.note ?? null}, now(), ${initialRewardStatus})
          on conflict (profile_id, achievement_id, tier, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid))
          do nothing
          returning id
        `;
        if (inserted[0]) {
          newGrants += 1;
          await issueBackfillReward(tx as any, {
            grantId: inserted[0].id,
            profileId,
            seasonId: scopedSeasonId ?? seasonId,
            reward,
          });
        }
      }
    });
  }

  // B1b/B3b: reconcile pending reward grants for this profile (idempotent).
  if (write) {
    await sql.begin(async (tx) => {
      const pending = await tx<{ id: string; profile_id: string; season_id: string | null; reward_kind: string; reward_amount: number | string | null }[]>`
        select id, profile_id, season_id, reward_kind, reward_amount
        from achievement_grants
        where profile_id = ${profileId}
          and (season_id is null or season_id = ${seasonId})
          and reward_status = 'pending'
          and reward_kind in ('pack', 'valuable_pack', 'points')
        order by granted_at asc
        limit 50
      `;
      for (const row of pending) {
        await issueBackfillReward(tx as any, {
          grantId: row.id,
          profileId: row.profile_id,
          seasonId: row.season_id ?? seasonId,
          reward: { kind: row.reward_kind, amount: row.reward_amount == null ? undefined : toNum(row.reward_amount) },
        });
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
    '[achievements-backfill] B3b: write mode will issue retroactive rewards idempotently (points/pack grants) for newly inserted achievement grants.',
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
      console.warn('[achievements-backfill] WRITE COMPLETE: idempotent retroactive reward issuance attempted for inserted grants. Review logs/DB for pending rewards.');
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
