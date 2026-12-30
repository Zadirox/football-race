import type { TransactionSql } from 'postgres';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { ACHIEVEMENTS_CATALOG } from '@/lib/achievements/catalog';
import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import { countFullTeamsForProfile } from '@/lib/repo/full-team';
import {
  highestTierForProgress,
  rewardForTier,
  shouldReplaceTier,
  tierRank,
} from '@/lib/achievements/evaluate';
import { canViewerSeeAchievements } from '@/lib/achievements/privacy';
import type {
  AchievementDef,
  AchievementReward,
  AchievementTier,
} from '@/lib/achievements/types';
import type {
  AchievementGrantView,
  AchievementItemView,
  AchievementPrivacyMode,
  AchievementRewardView,
  AchievementsStateView,
  AchievementTierStateView,
} from '@/lib/types';

type DbClient = ReturnType<typeof db>;

function isAchievementSchemaMissingError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === '42P01' || code === '42703') return true;
  const msg = error instanceof Error ? error.message : String(error);
  return /achievement_(user_state|grants|unlock_seen|privacy)|relation .*does not exist|column .*does not exist/i.test(msg);
}

export function logAchievementStorageError(context: string, error: unknown): void {
  const msg = error instanceof Error ? error.message : String(error);
  console.error(`[achievements] ${context}: ${msg}`);
}

type AchievementUserStateRow = {
  id: string;
  profile_id: string;
  season_id: string | null;
  achievement_id: string;
  progress: number | string;
  highest_tier: AchievementTier | null;
  unlocked_at: string | Date | null;
  updated_at: string | Date;
};

type AchievementGrantRow = {
  id: string;
  profile_id: string;
  season_id: string | null;
  achievement_id: string;
  tier: AchievementTier;
  reward_kind: AchievementReward['kind'];
  reward_amount: number | string | null;
  reward_note: string | null;
  reward_status?: 'issued' | 'pending' | 'failed';
  granted_at: string | Date;
  seen_at: string | Date | null;
};

type AchievementPrivacyRow = {
  profile_id: string;
  mode: AchievementPrivacyMode;
  showcase_achievement_ids: string[] | null;
  updated_at: string | Date;
};

const LIFETIME_SEASON_KEY = '00000000-0000-0000-0000-000000000000';

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toNum(value: number | string | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function normalizePrivacyMode(value: unknown): AchievementPrivacyMode {
  return value === 'hidden' || value === 'showcase_only' || value === 'public' ? value : 'public';
}

function rewardView(reward: AchievementReward): AchievementRewardView {
  return {
    kind: reward.kind,
    ...(reward.amount !== undefined ? { amount: reward.amount } : {}),
    ...(reward.note ? { note: reward.note } : {}),
  };
}

function grantRowToView(row: AchievementGrantRow): AchievementGrantView {
  const grantedAt = toIso(row.granted_at) ?? new Date(0).toISOString();
  const seenAt = toIso(row.seen_at);
  const reward: AchievementRewardView = {
    kind: row.reward_kind,
    ...(row.reward_amount !== null && row.reward_amount !== undefined ? { amount: toNum(row.reward_amount) } : {}),
    ...(row.reward_note ? { note: row.reward_note } : {}),
  };
  return {
    id: row.id,
    achievementId: row.achievement_id,
    tier: row.tier,
    seasonId: row.season_id,
    reward,
    grantedAt,
    seenAt,
    isNew: !seenAt,
  };
}

function scopeSeasonId(def: AchievementDef, seasonId: string | null): string | null {
  return def.scope === 'seasonal' ? seasonId : null;
}

function scopeMatchesRow(def: AchievementDef, seasonId: string | null, rowSeasonId: string | null): boolean {
  if (def.scope === 'lifetime') return rowSeasonId == null;
  return seasonId != null && rowSeasonId === seasonId;
}

function maskSecret(def: AchievementDef, earned: boolean): Pick<AchievementItemView, 'title' | 'description'> {
  if (def.secret && !earned) {
    return {
      title: 'Секретное достижение',
      description: 'Откроется после получения.',
    };
  }
  return { title: def.title, description: def.description };
}

function buildAchievementItemView(args: {
  def: AchievementDef;
  progress: number;
  highestTier: AchievementTier | null;
  unlockedAt: string | null;
  grantRows: AchievementGrantRow[];
  discloseExclusiveReward: boolean;
}): AchievementItemView {
  const { def, progress, highestTier, unlockedAt, grantRows, discloseExclusiveReward } = args;
  const earned = highestTier != null;
  const masked = maskSecret(def, earned);

  // B2b: locked secrets hide almost everything until unlock.
  if (def.secret && !earned) {
    return {
      id: def.id,
      category: def.category,
      kind: def.kind,
      scope: def.scope,
      secret: true,
      title: masked.title,
      description: masked.description,
      metric: 'secret',
      retroactive: def.retroactive,
      progress: 0,
      highestTier: null,
      tiers: [],
      unlockedAt: null,
      isNew: false,
    };
  }

  const earnedTiers = new Set(grantRows.map((g) => g.tier));
  const earnedAtByTier = new Map<AchievementTier, string | null>();
  for (const g of grantRows) {
    if (!earnedAtByTier.has(g.tier)) earnedAtByTier.set(g.tier, toIso(g.granted_at));
  }
  const tiers: AchievementTierStateView[] = def.tiers.map((t) => ({
    tier: t.tier,
    threshold: t.threshold,
    reward: rewardView(def.id === SECRET_HUNTER_ID && t.tier === 'diamond' && !discloseExclusiveReward
      ? { kind: t.reward.kind } : t.reward),
    earned: earnedTiers.has(t.tier),
    earnedAt: earnedAtByTier.get(t.tier) ?? null,
  }));
  const isNew = grantRows.some((g) => !g.seen_at);
  return {
    id: def.id,
    category: def.category,
    kind: def.kind,
    scope: def.scope,
    secret: def.secret,
    title: masked.title,
    description: masked.description,
    metric: def.metric,
    retroactive: def.retroactive,
    progress,
    highestTier,
    tiers,
    unlockedAt,
    isNew,
  };
}

async function getPrivacyRow(profileId: string, sql: DbClient): Promise<AchievementPrivacyRow | null> {
  const rows = await sql<AchievementPrivacyRow[]>`
    select profile_id, mode, showcase_achievement_ids, updated_at
    from achievement_privacy
    where profile_id = ${profileId}
    limit 1
  `;
  return rows[0] ?? null;
}

async function listStateRows(profileId: string, seasonId: string, sql: DbClient): Promise<AchievementUserStateRow[]> {
  return await sql<AchievementUserStateRow[]>`
    select id, profile_id, season_id, achievement_id, progress, highest_tier, unlocked_at, updated_at
    from achievement_user_state
    where profile_id = ${profileId}
      and (season_id is null or season_id = ${seasonId})
  `;
}

async function listGrantRows(profileId: string, seasonId: string, sql: DbClient): Promise<AchievementGrantRow[]> {
  return await sql<AchievementGrantRow[]>`
    select g.id, g.profile_id, g.season_id, g.achievement_id, g.tier, g.reward_kind, g.reward_amount, g.reward_note, g.reward_status, g.granted_at,
           s.seen_at
    from achievement_grants g
    left join achievement_unlock_seen s on s.grant_id = g.id and s.profile_id = ${profileId}
    where g.profile_id = ${profileId}
      and (g.season_id is null or g.season_id = ${seasonId})
    order by g.granted_at desc, g.id desc
  `;
}

function visibleAchievementIdsForPrivacy(
  defs: readonly AchievementDef[],
  privacyMode: AchievementPrivacyMode,
  showcaseIds: readonly string[] | null | undefined,
): Set<string> | null {
  if (privacyMode === 'public') return null;
  if (privacyMode === 'hidden') return new Set();
  const allowed = new Set((showcaseIds ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0));
  // Showcase mode: only explicitly selected ids. If selection is empty, show nothing.
  for (const def of defs) {
    if (!allowed.has(def.id)) continue;
  }
  return allowed;
}

export async function getAchievementsStateForProfile(
  profileId: string,
  seasonId: string,
  viewerId?: string | null,
  sql: DbClient = db(),
): Promise<AchievementsStateView> {
  const isOwner = !!viewerId && viewerId === profileId;
  if (!hasDatabase()) {
    return {
      profileId,
      viewerId: viewerId ?? null,
      canView: isOwner,
      privacyMode: 'public',
      isOwner,
      unseenCount: 0,
      achievements: [],
      recentGrants: [],
    };
  }

  try {
    const privacyRow = await getPrivacyRow(profileId, sql);
    const privacyMode = normalizePrivacyMode(privacyRow?.mode);
    const canView = canViewerSeeAchievements({ ownerId: profileId, viewerId: viewerId ?? null, mode: privacyMode });
    const visibleIdSet = isOwner ? null : visibleAchievementIdsForPrivacy(ACHIEVEMENTS_CATALOG, privacyMode, privacyRow?.showcase_achievement_ids);

    if (!canView) {
      return {
        profileId,
        viewerId: viewerId ?? null,
        canView: false,
        privacyMode,
        isOwner,
        unseenCount: 0,
        achievements: [],
        recentGrants: [],
      };
    }

    const [stateRows, grantRows] = await Promise.all([
      listStateRows(profileId, seasonId, sql),
      listGrantRows(profileId, seasonId, sql),
    ]);

    const stateByAchievement = new Map<string, AchievementUserStateRow>();
    for (const row of stateRows) {
      const def = ACHIEVEMENTS_CATALOG.find((d) => d.id === row.achievement_id);
      if (!def) continue;
      if (!scopeMatchesRow(def, seasonId, row.season_id)) continue;
      stateByAchievement.set(def.id, row);
    }

    const grantsByAchievement = new Map<string, AchievementGrantRow[]>();
    for (const row of grantRows) {
      const def = ACHIEVEMENTS_CATALOG.find((d) => d.id === row.achievement_id);
      if (!def) continue;
      if (!scopeMatchesRow(def, seasonId, row.season_id)) continue;
      const list = grantsByAchievement.get(def.id) ?? [];
      list.push(row);
      grantsByAchievement.set(def.id, list);
    }

    // The title of the exclusive cosmetic is not a public reward preview. Database
    // grant semantics are unchanged; only notes in this read projection are redacted.
    const discloseExclusiveReward = isOwner && (grantsByAchievement.get(SECRET_HUNTER_ID) ?? [])
      .some(grant => grant.tier === 'diamond' && grant.reward_kind === 'cosmetic' && grant.reward_status === 'issued');
    const achievements = ACHIEVEMENTS_CATALOG
      .filter((def) => (visibleIdSet ? visibleIdSet.has(def.id) : true))
      .map((def) => {
        const state = stateByAchievement.get(def.id);
        const grants = grantsByAchievement.get(def.id) ?? [];
        const highestTier = (state?.highest_tier as AchievementTier | null) ?? null;
        return buildAchievementItemView({
          def,
          progress: toNum(state?.progress ?? 0),
          highestTier,
          unlockedAt: toIso(state?.unlocked_at),
          grantRows: grants,
          discloseExclusiveReward,
        });
      });

    const visibleGrantRows = grantRows.filter((row) => {
      const def = ACHIEVEMENTS_CATALOG.find((d) => d.id === row.achievement_id);
      if (!def) return false;
      if (!scopeMatchesRow(def, seasonId, row.season_id)) return false;
      if (visibleIdSet && !visibleIdSet.has(def.id)) return false;
      return true;
    });
    const recentGrants = visibleGrantRows.slice(0, 20).map(row => grantRowToView(
      row.achievement_id === SECRET_HUNTER_ID && row.tier === 'diamond' && !discloseExclusiveReward
        ? {...row, reward_note:null} : row));
    const unseenCount = visibleGrantRows.filter((row) => !toIso(row.seen_at)).length;

    return {
      profileId,
      viewerId: viewerId ?? null,
      canView: true,
      privacyMode,
      isOwner,
      unseenCount,
      achievements,
      recentGrants,
    };
  } catch (error) {
    logAchievementStorageError(`getAchievementsStateForProfile profile=${profileId}`, error);
    return {
      profileId,
      viewerId: viewerId ?? null,
      canView: isOwner,
      privacyMode: 'public',
      isOwner,
      unseenCount: 0,
      achievements: [],
      recentGrants: [],
    };
  }
}

export async function markAchievementUnlocksSeen(
  profileId: string,
  ids?: string[],
  sql: DbClient = db(),
): Promise<void> {
  if (!hasDatabase()) return;
  try {
    const cleanIds = (ids ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (ids && cleanIds.length === 0) return;
    if (!ids) {
      await sql`
        insert into achievement_unlock_seen (grant_id, profile_id, seen_at)
        select g.id, ${profileId}, now()
        from achievement_grants g
        where g.profile_id = ${profileId}
          and not exists (
            select 1 from achievement_unlock_seen s where s.grant_id = g.id and s.profile_id = ${profileId}
          )
        on conflict (grant_id, profile_id) do update set seen_at = now()
      `;
      return;
    }
    await sql`
      insert into achievement_unlock_seen (grant_id, profile_id, seen_at)
      select g.id, ${profileId}, now()
      from achievement_grants g
      where g.id in ${sql(cleanIds)}
        and g.profile_id = ${profileId}
      on conflict (grant_id, profile_id) do update set seen_at = now()
    `;
  } catch (error) {
    logAchievementStorageError(`markAchievementUnlocksSeen profile=${profileId}`, error);
  }
}

export async function setAchievementPrivacy(
  profileId: string,
  mode: 'public' | 'hidden' | 'showcase_only',
  sql: DbClient = db(),
): Promise<void> {
  if (!hasDatabase()) return;
  try {
    const normalized = normalizePrivacyMode(mode);
    await sql`
      insert into achievement_privacy (profile_id, mode, updated_at)
      values (${profileId}, ${normalized}, now())
      on conflict (profile_id)
      do update set mode = excluded.mode, updated_at = now()
    `;
  } catch (error) {
    logAchievementStorageError(`setAchievementPrivacy profile=${profileId}`, error);
    throw error;
  }
}

type RecordProgressInput = {
  profileId: string;
  seasonId: string | null;
  metric: string;
  value: number;
  absolute?: boolean;
  /** When set, only achievements whose retroactive flag is in this list are considered. */
  retroactiveAllow?: ReadonlyArray<AchievementDef['retroactive']>;
};

type ProgressStateRow = {
  id: string;
  progress: number | string;
  highest_tier: AchievementTier | null;
};

type RewardIssueResult = { status: 'issued' | 'pending' | 'failed'; issuedAt: string | null; error: string | null };

async function markRewardStatus(
  tx: DbClient,
  grantId: string,
  result: RewardIssueResult,
): Promise<void> {
  await tx`
    update achievement_grants
       set reward_status = ${result.status},
           reward_issued_at = ${result.issuedAt ? result.issuedAt : null}::timestamptz,
           reward_error = ${result.error}
     where id = ${grantId}
  `;
}

async function issueAchievementReward(
  tx: DbClient,
  input: {
    grantId: string;
    profileId: string;
    seasonId: string | null;
    reward: AchievementReward;
  },
): Promise<RewardIssueResult> {
  const { grantId, profileId, seasonId, reward } = input;

  if (reward.kind === 'points') {
    if (!seasonId) {
      const res: RewardIssueResult = { status: 'pending', issuedAt: null, error: 'season_required_for_points' };
      await markRewardStatus(tx, grantId, res);
      return res;
    }
    const amount = Math.max(0, toNum(reward.amount ?? 0));
    if (amount <= 0) {
      const res: RewardIssueResult = { status: 'issued', issuedAt: new Date().toISOString(), error: null };
      await markRewardStatus(tx, grantId, res);
      return res;
    }
    await tx`
      insert into score_events (season_id, profile_id, kind, points, ref_table, ref_id)
      values (${seasonId}, ${profileId}, 'achievement_reward', ${amount}, 'achievement_grant', ${grantId})
      on conflict (season_id, profile_id, kind, ref_table, ref_id)
      do update set points = excluded.points
    `;
    const res: RewardIssueResult = { status: 'issued', issuedAt: new Date().toISOString(), error: null };
    await markRewardStatus(tx, grantId, res);
    return res;
  }

  if (reward.kind === 'pack' || reward.kind === 'valuable_pack') {
    if (!seasonId) {
      const res: RewardIssueResult = { status: 'pending', issuedAt: null, error: 'season_required_for_pack_reward' };
      await markRewardStatus(tx, grantId, res);
      return res;
    }
    const amount = Math.max(1, Math.floor(toNum(reward.amount ?? 1)));
    const packRows = await tx<{ id: string }[]>`
      select p.id
      from packs p
      join card_sets cs on cs.id = p.set_id
      where p.is_active = true
        and cs.is_active = true
      order by case
        when cs.kind = 'club' and p.id <> '00000000-0000-0000-0000-00000000a999'::uuid then 0
        when cs.kind = 'national' then 1
        else 2
      end, p.id
      limit 1
    `;
    const packId = packRows[0]?.id;
    if (!packId) {
      const res: RewardIssueResult = { status: 'pending', issuedAt: null, error: 'no_active_pack_available' };
      await markRewardStatus(tx, grantId, res);
      return res;
    }
    for (let i = 0; i < amount; i += 1) {
      // I2: deterministic idempotent guard keyed by achievement grant.
      const grantIndex = i + 1;
      await tx`
        insert into pack_grants (season_id, profile_id, pack_id, source, grant_index, reward_ref_id)
        values (${seasonId}, ${profileId}, ${packId}, 'admin', ${grantIndex}, ${grantId}::uuid)
        on conflict (reward_ref_id, grant_index) where reward_ref_id is not null
        do nothing
      `;
    }
    const res: RewardIssueResult = { status: 'issued', issuedAt: new Date().toISOString(), error: null };
    await markRewardStatus(tx, grantId, res);
    return res;
  }

  const res: RewardIssueResult = { status: 'issued', issuedAt: new Date().toISOString(), error: null };
  await markRewardStatus(tx, grantId, res);
  return res;
}

export async function reconcilePendingAchievementRewards(
  profileId: string,
  seasonId: string | null,
  sql: DbClient = db(),
): Promise<number> {
  if (!hasDatabase()) return 0;
  try {
    const pending = await sql<{
      id: string; profile_id: string; season_id: string | null; reward_kind: AchievementReward['kind']; reward_amount: number | string | null;
    }[]>`
      select id, profile_id, season_id, reward_kind, reward_amount
      from achievement_grants
      where profile_id = ${profileId}
        and reward_status = 'pending'
        and reward_kind in ('pack', 'valuable_pack', 'points')
      order by granted_at asc
      limit 20
    `;
    let issued = 0;
    for (const row of pending) {
      const reward: AchievementReward = { kind: row.reward_kind, amount: row.reward_amount == null ? undefined : toNum(row.reward_amount) };
      const result = await issueAchievementReward(sql, {
        grantId: row.id,
        profileId: row.profile_id,
        seasonId: row.season_id ?? seasonId,
        reward,
      });
      if (result.status === 'issued') issued += 1;
    }
    return issued;
  } catch (error) {
    logAchievementStorageError(`reconcilePendingAchievementRewards profile=${profileId}`, error);
    return 0;
  }
}

export async function recordAchievementProgressSafe(
  input: RecordProgressInput,
  sql: DbClient = db(),
): Promise<AchievementGrantView[]> {
  if (!hasDatabase()) return [];
  try {
    const canSavepoint = typeof (sql as unknown as { savepoint?: unknown }).savepoint === 'function';
    const grants = canSavepoint
      ? await (sql as unknown as { savepoint: <T>(fn: (tx: TransactionSql) => Promise<T>) => Promise<T> }).savepoint((sp) =>
          recordAchievementProgressInTransaction(sp, input),
        )
      : await recordAchievementProgress(input, sql);
    // Opportunistic B1b reconciliation: only outside tx/savepoint to avoid tx poisoning/lifecycle issues.
    if (!canSavepoint) {
      void reconcilePendingAchievementRewards(input.profileId, input.seasonId, sql).catch(() => {});
    }
    return grants;
  } catch (error) {
    logAchievementStorageError(
      `recordAchievementProgressSafe metric=${input.metric} profile=${input.profileId}`,
      error,
    );
    return [];
  }
}

function achievementDefinitions(input: RecordProgressInput): AchievementDef[] {
  return ACHIEVEMENTS_CATALOG.filter((definition) =>
    definition.metric === input.metric &&
    (!input.retroactiveAllow || input.retroactiveAllow.includes(definition.retroactive)),
  );
}

export async function recordAchievementProgress(
  input: RecordProgressInput,
  sql: DbClient = db(),
): Promise<AchievementGrantView[]> {
  if (!hasDatabase() || typeof input.metric !== 'string' || input.metric.length === 0) return [];
  const defs = achievementDefinitions(input);
  if (defs.length === 0) return [];
  return sql.begin((tx) => applyAchievementProgress(tx, input, defs));
}

export function recordAchievementProgressInTransaction(
  tx: TransactionSql,
  input: RecordProgressInput,
): Promise<AchievementGrantView[]> {
  return applyAchievementProgress(tx, input, achievementDefinitions(input));
}

async function applyAchievementProgress(
  tx: TransactionSql,
  input: RecordProgressInput,
  defs: readonly AchievementDef[],
): Promise<AchievementGrantView[]> {
  const delta = toNum(input.value);
  const absolute = input.absolute === true;
  const grantedViews: AchievementGrantView[] = [];

  for (const def of defs) {
    const scopedSeasonId = scopeSeasonId(def, input.seasonId);
    if (def.scope === 'seasonal' && !scopedSeasonId) continue;

    const stateRows = await tx<ProgressStateRow[]>`
      select id, progress, highest_tier
      from achievement_user_state
      where profile_id = ${input.profileId}
        and achievement_id = ${def.id}
        and coalesce(season_id, ${LIFETIME_SEASON_KEY}::uuid) = coalesce(${scopedSeasonId}::uuid, ${LIFETIME_SEASON_KEY}::uuid)
      limit 1
      for update
    `;

    const current = stateRows[0];
    const currentProgress = toNum(current?.progress ?? 0);
    const nextProgress = absolute ? Math.max(0, Math.floor(delta)) : Math.max(0, currentProgress + Math.floor(delta));

    const thresholds = def.tiers.map((t) => t.threshold);
    // This commemorative badge is a single gold tier, not a bronze-first ladder.
    // Keep the legacy evaluation of unrelated achievements outside this correction.
    const nextHighest = def.id === 'new_year_2027_curfew_badge'
      ? def.tiers.find(tier => nextProgress >= tier.threshold)?.tier ?? null
      : highestTierForProgress(thresholds, nextProgress);
    const currentHighest = (current?.highest_tier as AchievementTier | null) ?? null;
    const finalHighest =
      nextHighest && (!currentHighest || shouldReplaceTier(currentHighest, nextHighest))
        ? nextHighest
        : currentHighest ?? nextHighest;

    if (current) {
      await tx`
        update achievement_user_state
        set progress = ${nextProgress},
            highest_tier = ${finalHighest},
            unlocked_at = case when ${finalHighest}::text is null then unlocked_at else coalesce(unlocked_at, now()) end,
            updated_at = now()
        where id = ${current.id}
      `;
    } else {
      await tx`
        insert into achievement_user_state (profile_id, season_id, achievement_id, progress, highest_tier, unlocked_at, updated_at)
        values (
          ${input.profileId},
          ${scopedSeasonId},
          ${def.id},
          ${nextProgress},
          ${finalHighest},
          ${finalHighest ? tx`now()` : null},
          now()
        )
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

    if (!finalHighest) continue;
    const highestRank = tierRank(finalHighest);

    for (const tierDef of def.tiers) {
      if (tierRank(tierDef.tier) > highestRank) continue;
      const reward = rewardForTier({ kind: def.kind, tier: tierDef.tier, catalogReward: tierDef.reward });
      const initialRewardStatus: 'issued' | 'pending' =
        reward.kind === 'points' || reward.kind === 'pack' || reward.kind === 'valuable_pack' ? 'pending' : 'issued';
      const inserted = await tx<AchievementGrantRow[]>`
        insert into achievement_grants (
          profile_id, season_id, achievement_id, tier, reward_kind, reward_amount, reward_note, granted_at, reward_status
        )
        values (
          ${input.profileId},
          ${scopedSeasonId},
          ${def.id},
          ${tierDef.tier},
          ${reward.kind},
          ${reward.amount ?? null},
          ${reward.note ?? null},
          now(),
          ${initialRewardStatus}
        )
        on conflict (profile_id, achievement_id, tier, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid))
        do nothing
        returning id, profile_id, season_id, achievement_id, tier, reward_kind, reward_amount, reward_note, granted_at, null::timestamptz as seen_at
      `;
      const grant = inserted[0];
      if (!grant) continue;

      await issueAchievementReward(tx as unknown as DbClient, {
        grantId: grant.id,
        profileId: input.profileId,
        seasonId: scopedSeasonId ?? input.seasonId,
        reward,
      });

      grantedViews.push(grantRowToView(grant));
    }
  }

  grantedViews.sort((a, b) => {
    const ta = Date.parse(a.grantedAt);
    const tb = Date.parse(b.grantedAt);
    if (tb !== ta) return tb - ta;
    return a.id.localeCompare(b.id);
  });
  return grantedViews;
}

type AbsoluteMetric = { metric: string; value: number; seasonId: string | null };

async function loadAdditionalAchievementMetrics(
  profileId: string,
  seasonId: string | null,
  sql: DbClient,
): Promise<AbsoluteMetric[]> {
  const out: AbsoluteMetric[] = [];

  // Perfect day: matchday with >=5 answered questions and all correct.
  const perfectRows = await sql<{ cnt: number | string }[]>`
    select count(*)::int as cnt
    from (
      select q.matchday_id
      from answers a
      join questions q on q.id = a.question_id
      where a.profile_id = ${profileId}
      group by q.matchday_id
      having count(*) >= 5 and count(*) filter (where a.is_correct = true) = count(*)
    ) t
  `;
  out.push({ metric: 'perfect_matchdays', value: toNum(perfectRows[0]?.cnt ?? 0), seasonId: null });

  // Full team: specific team (stable ID: club_id/national_team_id; legacy name only when unambiguous),
  // 11 different players and all GK/DEF/MID/FWD; if team has <11 total cards, all team cards + all available roles.
  // Ownership by profile; real schema has no cards.team_name (uses club_id/club_name/national_team_id).
  const fullTeamsCompleted = await countFullTeamsForProfile(sql, profileId);
  out.push({ metric: 'full_teams_completed', value: fullTeamsCompleted, seasonId: null });

  // Perfect bet: any match where all selected lineup slots for profile were awarded.
  const perfectBetRows = await sql<{ cnt: number | string }[]>`
    select count(*)::int as cnt
    from (
      select ls.match_id
      from lineup_slots ls
      join lineup_card_results lcr on lcr.lineup_slot_id = ls.id
      where ls.profile_id = ${profileId}
      group by ls.match_id
      having count(*) > 0 and count(*) filter (where lcr.awarded = true) = count(*)
    ) t
  `;
  out.push({ metric: 'max_lineup_bonus_received', value: toNum(perfectBetRows[0]?.cnt ?? 0), seasonId: null });

  // Secret: "День наоборот" - matchday with >=5 answers and 0 correct.
  const secretOwnGoalRows = await sql<{ cnt: number | string }[]>`
    select count(*)::int as cnt
    from (
      select q.matchday_id
      from answers a
      join questions q on q.id = a.question_id
      where a.profile_id = ${profileId}
      group by q.matchday_id
      having count(*) >= 5 and count(*) filter (where a.is_correct = true) = 0
    ) t
  `;
  out.push({ metric: 'secret_own_goal', value: toNum(secretOwnGoalRows[0]?.cnt ?? 0) > 0 ? 1 : 0, seasonId: null });

  // Secret: "Два точных" - 2 exact-score correct answers in same matchday.
  const secretHatTrickRows = await sql<{ cnt: number | string }[]>`
    select count(*)::int as cnt
    from (
      select q.matchday_id
      from answers a
      join questions q on q.id = a.question_id
      where a.profile_id = ${profileId}
        and a.is_correct = true
        and q.kind = 'exact_score'
      group by q.matchday_id
      having count(*) >= 2
    ) t
  `;
  out.push({ metric: 'secret_hat_trick_week', value: toNum(secretHatTrickRows[0]?.cnt ?? 0) > 0 ? 1 : 0, seasonId: null });

  if (!seasonId) {
    // Seasonal metrics cannot be computed reliably without season scope.
    out.push(
      { metric: 'consecutive_active_matchdays', value: 0, seasonId: null },
      { metric: 'season_participation_majority', value: 0, seasonId: null },
      { metric: 'top3_finishes', value: 0, seasonId: null },
      { metric: 'season_first_place', value: 0, seasonId: null },
      { metric: 'negative_recoveries', value: 0, seasonId: null },
      { metric: 'rating_climb', value: 0, seasonId: null },
      { metric: 'secret_comeback_kid', value: 0, seasonId: null },
    );
    return out;
  }

  // Season-scoped metrics
  const seasonRows = await sql<
    Array<{
      season_matchdays: number | string;
      participated_matchdays: number | string;
      max_streak: number | string;
      finished: number | string;
      top3: number | string;
      first_place: number | string;
      negative_recovery: number | string;
      rating_climb: number | string;
      secret_comeback: number | string;
    }>
  >`
    with season_md as (
      select id, game_date, row_number() over (order by game_date asc, id asc) as rn
      from matchdays
      where season_id = ${seasonId}
    ),
    active_md as (
      select distinct q.matchday_id
      from answers a
      join questions q on q.id = a.question_id
      join matchdays md on md.id = q.matchday_id
      where a.profile_id = ${profileId}
        and md.season_id = ${seasonId}
    ),
    active_ordered as (
      select sm.rn
      from season_md sm
      join active_md am on am.matchday_id = sm.id
    ),
    streaks as (
      select (rn - row_number() over (order by rn)) as grp
      from active_ordered
    ),
    streak_len as (
      select count(*)::int as len from streaks group by grp
    ),
    totals as (
      select count(*)::int as season_matchdays from season_md
    ),
    part as (
      select count(*)::int as participated_matchdays from active_md
    ),
    finish as (
      select case when exists (
        select 1 from season_players sp
        where sp.season_id = ${seasonId} and sp.profile_id = ${profileId} and sp.finished_at is not null
      ) then 1 else 0 end as finished
    ),
    points as (
      select sp.profile_id, coalesce(sum(se.points), 0)::int as pts
      from season_players sp
      left join score_events se on se.profile_id = sp.profile_id and se.season_id = sp.season_id
      where sp.season_id = ${seasonId}
      group by sp.profile_id
    ),
    ranked as (
      select profile_id, pts, dense_rank() over (order by pts desc) as rnk
      from points
    ),
    my_rank as (
      select rnk from ranked where profile_id = ${profileId}
    ),
    negative as (
      select case when exists (
        select 1
        from cell_events ce
        join cells c on c.season_id = ce.season_id and c.idx = ce.cell_idx
        where ce.season_id = ${seasonId}
          and ce.profile_id = ${profileId}
          and (c.kind in ('trap', 'penalty') or coalesce(c.mechanic_code, '') in ('trap', 'penalty', 'risk', 'lose_dice', 'lose_points'))
      ) then 1 else 0 end as has_negative
    ),
    md_answers as (
      select sm.rn, q.matchday_id,
             count(*)::int as total_answers,
             count(*) filter (where a.is_correct = true)::int as correct_answers
      from answers a
      join questions q on q.id = a.question_id
      join season_md sm on sm.id = q.matchday_id
      where a.profile_id = ${profileId}
      group by sm.rn, q.matchday_id
    ),
    comeback as (
      select case when exists (
        select 1
        from md_answers cur
        join md_answers prev on prev.rn = (
          select max(p2.rn) from md_answers p2 where p2.rn < cur.rn
        )
        where prev.correct_answers = 0 and prev.total_answers >= 3
          and cur.correct_answers >= 3
      ) then 1 else 0 end as secret_comeback
    )
    select
      (select season_matchdays from totals) as season_matchdays,
      (select participated_matchdays from part) as participated_matchdays,
      coalesce((select max(len) from streak_len), 0) as max_streak,
      (select finished from finish) as finished,
      case when exists (select 1 from my_rank where rnk <= 3) then 1 else 0 end as top3,
      case when exists (select 1 from my_rank where rnk = 1) then 1 else 0 end as first_place,
      case when (select has_negative from negative) = 1 and (select finished from finish) = 1 then 1 else 0 end as negative_recovery,
      0 as rating_climb,
      (select secret_comeback from comeback) as secret_comeback
  `;

  const s = seasonRows[0];
  const seasonMatchdays = toNum(s?.season_matchdays ?? 0);
  const participated = toNum(s?.participated_matchdays ?? 0);
  const majority = seasonMatchdays > 0 && participated > seasonMatchdays / 2 ? 1 : 0;

  out.push(
    { metric: 'consecutive_active_matchdays', value: toNum(s?.max_streak ?? 0), seasonId },
    { metric: 'season_participation_majority', value: majority, seasonId },
    { metric: 'top3_finishes', value: toNum(s?.top3 ?? 0), seasonId },
    { metric: 'season_first_place', value: toNum(s?.first_place ?? 0), seasonId },
    { metric: 'negative_recoveries', value: toNum(s?.negative_recovery ?? 0), seasonId },
    { metric: 'rating_climb', value: toNum(s?.rating_climb ?? 0), seasonId },
    { metric: 'secret_comeback_kid', value: toNum(s?.secret_comeback ?? 0), seasonId },
  );

  return out;
}

async function loadReliableAbsoluteMetrics(
  profileId: string,
  seasonId: string | null,
  sql: DbClient,
): Promise<AbsoluteMetric[]> {
  const [counts] = await sql<
    Array<{
      predictions_made: number | string;
      correct_answers: number | string;
      exact_score_hits: number | string;
      matchdays_participated: number | string;
      active_matchdays: number | string;
      board_moves: number | string;
      packs_opened: number | string;
      cards_collected: number | string;
      epic_legend_cards_obtained: number | string;
      lineups_saved: number | string;
      lineup_bonuses_received: number | string;
      season_finished: number | string;
    }>
  >`
    select
      (select count(*) from answers a where a.profile_id = ${profileId}) as predictions_made,
      (select count(*) from answers a where a.profile_id = ${profileId} and a.is_correct = true) as correct_answers,
      (
        select count(*)
        from answers a
        join questions q on q.id = a.question_id
        where a.profile_id = ${profileId}
          and a.is_correct = true
          and q.kind = 'exact_score'
      ) as exact_score_hits,
      (
        select count(distinct q.matchday_id)
        from answers a
        join questions q on q.id = a.question_id
        where a.profile_id = ${profileId}
      ) as matchdays_participated,
      (
        select count(distinct q.matchday_id)
        from answers a
        join questions q on q.id = a.question_id
        where a.profile_id = ${profileId}
      ) as active_matchdays,
      (
        select count(*)
        from cell_events ce
        where ce.profile_id = ${profileId}
          and ce.roll_id is not null
      ) as board_moves,
      (
        select count(*)
        from pack_grants pg
        where pg.profile_id = ${profileId}
          and pg.opened_at is not null
      ) as packs_opened,
      (
        select count(*)
        from card_instances ci
        where ci.owner_id = ${profileId}
      ) as cards_collected,
      (
        select count(*)
        from card_instances ci
        join cards c on c.id = ci.card_id
        where ci.owner_id = ${profileId}
          and c.rarity in ('epic', 'legend')
      ) as epic_legend_cards_obtained,
      (select count(*) from lineup_slots ls where ls.profile_id = ${profileId}) as lineups_saved,
      (
        select count(*)
        from lineup_card_results lcr
        where lcr.profile_id = ${profileId}
          and lcr.awarded = true
      ) as lineup_bonuses_received,
      (
        select count(*)
        from season_players sp
        where sp.profile_id = ${profileId}
          and sp.season_id = ${seasonId}
          and sp.finished_at is not null
      ) as season_finished
  `;

  const c = counts ?? {
    predictions_made: 0,
    correct_answers: 0,
    exact_score_hits: 0,
    matchdays_participated: 0,
    active_matchdays: 0,
    board_moves: 0,
    packs_opened: 0,
    cards_collected: 0,
    epic_legend_cards_obtained: 0,
    lineups_saved: 0,
    lineup_bonuses_received: 0,
    season_finished: 0,
  };

  const extra = await loadAdditionalAchievementMetrics(profileId, seasonId, sql);

  return [
    { metric: 'predictions_made', value: toNum(c.predictions_made), seasonId },
    { metric: 'correct_answers', value: toNum(c.correct_answers), seasonId },
    { metric: 'exact_score_hits', value: toNum(c.exact_score_hits), seasonId },
    { metric: 'matchdays_participated', value: toNum(c.matchdays_participated), seasonId },
    { metric: 'active_matchdays', value: toNum(c.active_matchdays), seasonId },
    { metric: 'board_moves', value: toNum(c.board_moves), seasonId },
    { metric: 'packs_opened', value: toNum(c.packs_opened), seasonId },
    { metric: 'cards_collected', value: toNum(c.cards_collected), seasonId },
    { metric: 'epic_legend_cards_obtained', value: toNum(c.epic_legend_cards_obtained), seasonId },
    { metric: 'lineups_saved', value: toNum(c.lineups_saved), seasonId },
    { metric: 'lineup_bonuses_received', value: toNum(c.lineup_bonuses_received), seasonId },
    { metric: 'season_finished', value: toNum(c.season_finished), seasonId },
    ...extra,
  ];
}

export async function syncReliableAchievementMetricsForProfile(
  profileId: string,
  seasonId: string | null,
  sql: DbClient = db(),
  options?: { retroactiveAllow?: ReadonlyArray<AchievementDef['retroactive']> },
): Promise<AchievementGrantView[]> {
  if (!hasDatabase()) return [];
  const metrics = await loadReliableAbsoluteMetrics(profileId, seasonId, sql);
  const grants: AchievementGrantView[] = [];
  for (const m of metrics) {
    const next = await recordAchievementProgress(
      {
        profileId,
        seasonId: m.seasonId,
        metric: m.metric,
        value: m.value,
        absolute: true,
        ...(options?.retroactiveAllow ? { retroactiveAllow: options.retroactiveAllow } : {}),
      },
      sql,
    );
    grants.push(...next);
  }
  return grants;
}

export async function syncResolvedMatchdayAchievementMetrics(
  matchdayId: string,
  seasonId: string | null,
  sql: DbClient = db(),
  options?: { retroactiveAllow?: ReadonlyArray<AchievementDef['retroactive']> },
): Promise<void> {
  if (!hasDatabase()) return;
  const profileRows = await sql<{ profile_id: string }[]>`
    select distinct a.profile_id
    from answers a
    join questions q on q.id = a.question_id
    where q.matchday_id = ${matchdayId}
  `;
  for (const row of profileRows) {
    await syncReliableAchievementMetricsForProfile(row.profile_id, seasonId, sql, options);
  }
}
