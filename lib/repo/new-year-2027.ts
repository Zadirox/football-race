import { projectSantaMandatoryBonus } from '@/lib/game/triumph-santa-bonus-view';
import type { Sql, TransactionSql } from 'postgres';
import { serverEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { grantMandatoryCosmeticBonus, readMandatoryBonusReceipt } from '@/lib/repo/winter-cosmetics';
import { recordAchievementProgressInTransaction } from '@/lib/repo/achievements';

export const NY2027_CAMPAIGN_ID = 'ny2027' as const;

export type NewYearFoundationKey = 'secret_hunter' | 'curfew_battle' | 'holiday_week';
export type NewYearTaskKey = 'predictions_10' | 'exact_2' | 'steps_20' | 'packs_3' | 'visits_5' | 'tactics_2';

type Tx = TransactionSql;

type CampaignConfigRow = {
  campaign_id: string;
  enabled: boolean;
  greeting_title: string;
  greeting_body: string;
  greeting_signature: string;
};

type FoundationRow = {
  foundation_key: NewYearFoundationKey;
  earned_at: Date;
  chest_id: string | null;
  details: Record<string, unknown> | null;
};

type VisitRow = { msk_date: string | Date; first_seen_at: Date };
type TaskEventRow = { task_key: NewYearTaskKey; event_key: string; occurred_at: Date; msk_date: string | Date };

const TASK_KEYS: readonly NewYearTaskKey[] = ['predictions_10', 'exact_2', 'steps_20', 'packs_3', 'visits_5', 'tactics_2'];
const TASK_TARGETS: Record<NewYearTaskKey, number> = {
  predictions_10: 10,
  exact_2: 2,
  steps_20: 20,
  packs_3: 3,
  visits_5: 5,
  tactics_2: 2,
};

const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;

// Calendar windows (MSK), [start, endExclusive)
const CURFEW_START_MS = Date.parse('2026-12-31T00:00:00+03:00'); // 2026-12-31 00:00 MSK
const CURFEW_END_EXCLUSIVE_MS = Date.parse('2027-01-03T00:00:00+03:00'); // includes Jan 2
const HOLIDAY_START_MS = Date.parse('2027-01-01T00:00:00+03:00'); // 2027-01-01 00:00 MSK
const HOLIDAY_END_EXCLUSIVE_MS = Date.parse('2027-01-11T00:00:00+03:00'); // includes Jan 10

export function newYear2027Enabled(): boolean {
  return serverEnv().winterNewYear2027Enabled;
}

export function assertNewYear2027Enabled(): void {
  if (!newYear2027Enabled()) throw new AppError('FORBIDDEN', 'Новогодняя программа сейчас недоступна.');
}

export function mskDateString(at: Date): string {
  // YYYY-MM-DD in Europe/Moscow (fixed +03:00; MSK has no DST in this period)
  const d = new Date(at.getTime() + MSK_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function mskDateStringToDate(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function isWithinCurfewWindow(at: Date): boolean {
  const t = at.getTime();
  return t >= CURFEW_START_MS && t < CURFEW_END_EXCLUSIVE_MS;
}

export function isWithinHolidayWindow(at: Date): boolean {
  const t = at.getTime();
  return t >= HOLIDAY_START_MS && t < HOLIDAY_END_EXCLUSIVE_MS;
}

export function holidayWindowLabel(): { start: string; endInclusive: string } {
  return { start: '2027-01-01', endInclusive: '2027-01-10' };
}

export async function claimHolidayNotice(tx: Tx, profileId: string, now: Date) {
  if (!newYear2027Enabled()) return { claimed: false, retryAfterMs: null };
  if (now.getTime() < HOLIDAY_START_MS) {
    return { claimed: false, retryAfterMs: Math.min(86_400_000, HOLIDAY_START_MS - now.getTime()) };
  }
  if (!isWithinHolidayWindow(now) || !(await getConfig(tx)).enabled) {
    return { claimed: false, retryAfterMs: null };
  }
  await ensureProfileState(tx, profileId);
  const rows = await tx`
    update public.new_year_campaign_profiles
       set holiday_notice_shown_at = ${now}
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${profileId}
       and holiday_notice_shown_at is null
    returning profile_id
  `;
  return { claimed: rows.length === 1, retryAfterMs: null };
}

export function curfewWindowLabel(): { start: string; endInclusive: string } {
  return { start: '2026-12-31', endInclusive: '2027-01-02' };
}

async function getConfig(sql: any): Promise<CampaignConfigRow> {
  const rows = await sql<CampaignConfigRow[]>`
    select campaign_id, enabled, greeting_title, greeting_body, greeting_signature
      from public.new_year_campaign_config
     where campaign_id = ${NY2027_CAMPAIGN_ID}
     limit 1
  `;
  if (rows[0]) return rows[0];
  return {
    campaign_id: NY2027_CAMPAIGN_ID,
    enabled: false,
    greeting_title: 'С Новым 2027 годом!',
    greeting_body: 'С Новым годом, друзья! Спасибо за каждый прогноз, за споры о футболе и за то, что до последней минуты верите в свой счёт. Пусть в 2027-м ваши команды забивают в добавленное время, а кубики почаще показывают шестёрку. Встретимся на финише!',
    greeting_signature: 'Организатор FootballRace',
  };
}

async function ensureProfileState(tx: Tx, profileId: string): Promise<void> {
  await tx`
    insert into public.new_year_campaign_profiles (campaign_id, profile_id)
    values (${NY2027_CAMPAIGN_ID}, ${profileId})
    on conflict (campaign_id, profile_id) do nothing
  `;
}

async function lockProfileState(tx: Tx, profileId: string): Promise<{
  first_gift_claimed_at: Date | null;
  first_gift_chest_id: string | null;
  greeting_seen_at: Date | null;
}> {
  await ensureProfileState(tx, profileId);
  const rows = await tx<Array<{ first_gift_claimed_at: Date | null; first_gift_chest_id: string | null; greeting_seen_at: Date | null }>>`
    select first_gift_claimed_at, first_gift_chest_id, greeting_seen_at
      from public.new_year_campaign_profiles
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${profileId}
     for update
  `;
  return rows[0] ?? { first_gift_claimed_at: null, first_gift_chest_id: null, greeting_seen_at: null };
}

async function createSantaGiftChest(tx: Tx, args: {
  profileId: string;
  seasonId: string | null;
  foundation: NewYearFoundationKey;
  now: Date;
  hasMandatoryBonus: boolean;
}): Promise<string> {
  // Santa gift: separate type, outside F queue. Master II rules => level 2.
  // We grant as "available" directly (earned right already realized) so it is stored in collection/open later.
  const sourceEventId = `${NY2027_CAMPAIGN_ID}:${args.foundation}`;
  const rows = await tx<{ id: string }[]>`
    insert into public.triumph_chests (
      profile_id, season_id, source_kind, source_event_id, direction, chapter,
      level_earned, level_final, rules_version, status, offer, details, earned_at, available_at, updated_at
    ) values (
      ${args.profileId}, ${args.seasonId}, 'santa_gift', ${sourceEventId}, ${null}, ${null},
      2, 2, 'triumph-chests-v1', 'available', ${tx.json({ campaignId: NY2027_CAMPAIGN_ID, foundation: args.foundation, master: 'II', options: 6 })},
      ${tx.json({ campaignId: NY2027_CAMPAIGN_ID, foundation: args.foundation, hasMandatoryCosmeticBonus: args.hasMandatoryBonus, mandatoryCosmeticBonusAppliedAt: null })},
      ${args.now.toISOString()}::timestamptz, ${args.now.toISOString()}::timestamptz, ${args.now.toISOString()}::timestamptz
    )
    on conflict (profile_id, source_kind, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid), source_event_id) do nothing
    returning id
  `;
  if (rows[0]?.id) return rows[0].id;
  const existing = await tx<{ id: string }[]>`
    select id from public.triumph_chests
     where source_kind = 'santa_gift' and source_event_id = ${sourceEventId} and profile_id = ${args.profileId}
       and ((season_id is null and ${args.seasonId}::uuid is null) or season_id = ${args.seasonId}::uuid)
     limit 1
  `;
  if (!existing[0]?.id) throw new AppError('CONFLICT', 'Не удалось сохранить новогодний подарок.');
  return existing[0].id;
}

async function getActiveSeasonId(tx: Tx): Promise<string | null> {
  const rows = await tx<{ id: string }[]>`select id from public.seasons where status = 'active' order by starts_on desc limit 1`;
  return rows[0]?.id ?? null;
}

export async function awardNewYearFoundation(tx: Tx, args: {
  profileId: string;
  foundation: NewYearFoundationKey;
  now: Date;
  details?: Record<string, unknown>;
  earnedGameDate?: string | null;
  /** A4: when false, only fulfills an already-existing obligation (no retroaward). */
  createObligationIfMissing?: boolean;
}): Promise<{ awarded: boolean; chestId: string | null; firstGift: boolean; blockedReason?: string; pendingDelivery?: boolean }> {
  // secret_hunter is an already-earned winter-trial right (8/8). Its santa chest delivery
  // must not be blocked by NY2027 campaign feature toggle (047.9 root cause: disabled campaign
  // prevented 047.8 recovery/self-heal). Curfew/holiday campaign actions remain gated.
  const bypassCampaignGate = args.foundation === 'secret_hunter';
  if (!bypassCampaignGate && !newYear2027Enabled()) return { awarded: false, chestId: null, firstGift: false };
  const cfg = await getConfig(tx);
  if (!bypassCampaignGate && !cfg.enabled) return { awarded: false, chestId: null, firstGift: false };

  // Lock profile state first to decide "first received gift" atomically.
  const state = await lockProfileState(tx, args.profileId);
  const existing = await tx<{ chest_id: string | null }[]>`
    select chest_id from public.new_year_campaign_foundations
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId} and foundation_key = ${args.foundation}
     limit 1
  `;
  if (existing[0]?.chest_id) {
    if (args.foundation === 'curfew_battle') await ensureCurfewBadge(tx, args.profileId);
    return { awarded: false, chestId: existing[0].chest_id, firstGift: state.first_gift_chest_id === existing[0].chest_id };
  }

  // P3.2: block ONLY holiday_week start/award when fewer than 5 sources are KNOWN available.
  // Do not touch curfew_battle/secret_hunter or already earned rights/progress.
  if (args.foundation === 'holiday_week') {
    const blockReason = await getHolidayWeekStartBlockReason(tx as unknown as Sql, args.now);
    if (blockReason) return { awarded: false, chestId: null, firstGift: false, blockedReason: blockReason };
  }

  // A4: durable obligation fact in the same tx. If chest delivery fails, foundation row remains
  // (chest_id null) and can be fulfilled by a later idempotent server-side award/recovery call.
  const createObligation = args.createObligationIfMissing !== false;
  if (createObligation) {
    await tx`
      insert into public.new_year_campaign_foundations (campaign_id, profile_id, foundation_key, earned_at, earned_game_date, chest_id, details)
      values (${NY2027_CAMPAIGN_ID}, ${args.profileId}, ${args.foundation}, ${args.now.toISOString()}::timestamptz, ${args.earnedGameDate ?? null}, ${null}, ${tx.json((args.details ?? {}) as any)})
      on conflict (campaign_id, profile_id, foundation_key) do nothing
    `;
  }
  const obligation = await tx<{ chest_id: string | null }[]>`
    select chest_id from public.new_year_campaign_foundations
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId} and foundation_key = ${args.foundation}
     limit 1
     for update
  `;
  const row = obligation[0];
  if (!row) return { awarded: false, chestId: null, firstGift: false };
  if (row.chest_id) return { awarded: false, chestId: row.chest_id, firstGift: state.first_gift_chest_id === row.chest_id };

  const seasonId = await getActiveSeasonId(tx);
  const isFirstGift = !state.first_gift_claimed_at && !state.first_gift_chest_id;
  let chestId: string | null = null;
  try {
    await tx`savepoint ny2027_foundation_delivery`;
    const createdChestId = await createSantaGiftChest(tx, {
      profileId: args.profileId,
      seasonId,
      foundation: args.foundation,
      now: args.now,
      hasMandatoryBonus: isFirstGift,
    });

    const updated = await tx<{ chest_id: string | null }[]>`
      update public.new_year_campaign_foundations
         set chest_id = ${createdChestId},
             details = coalesce(details, '{}'::jsonb) || ${tx.json((args.details ?? {}) as any)}::jsonb
       where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId} and foundation_key = ${args.foundation}
         and chest_id is null
      returning chest_id
    `;

    const finalChestId = updated[0]?.chest_id ?? createdChestId;
    if (isFirstGift && updated[0]?.chest_id) {
      await tx`
        update public.new_year_campaign_profiles
           set first_gift_claimed_at = ${args.now.toISOString()}::timestamptz,
               first_gift_chest_id = ${finalChestId},
               updated_at = now()
         where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
           and first_gift_claimed_at is null and first_gift_chest_id is null
      `;
    }
    await tx`release savepoint ny2027_foundation_delivery`;
    chestId = finalChestId;
    if (!updated[0]?.chest_id) {
      // Another transaction attached a chest first; treat as idempotent.
      return { awarded: false, chestId, firstGift: state.first_gift_chest_id === chestId };
    }
  } catch (error) {
    await tx`rollback to savepoint ny2027_foundation_delivery`;
    console.warn('[ny2027-foundation-delivery-pending]', { profileId: args.profileId, foundation: args.foundation, error: (error as any)?.message ?? String(error) });
    return { awarded: false, chestId: null, firstGift: false, blockedReason: 'delivery_pending', pendingDelivery: true };
  }

  if (args.foundation === 'curfew_battle') await ensureCurfewBadge(tx, args.profileId);

  await tx`
    update public.new_year_campaign_profiles set updated_at = now()
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
  `;

  return { awarded: true, chestId, firstGift: isFirstGift };
}

async function ensureCurfewBadge(tx: Tx, profileId: string) {
  await recordAchievementProgressInTransaction(tx, {
    profileId,
    seasonId: null,
    metric: 'new_year_2027_curfew_visit',
    value: 1,
    absolute: true,
  });
}

export async function recordNewYearVisit(tx: Tx, args: { profileId: string; now: Date; source?: string }): Promise<{
  recorded: boolean; mskDate: string; curfewAwarded: boolean; holidayVisitCounted: boolean; holidayVisits: number;
}> {
  const mskDate = mskDateString(args.now);
  if (!newYear2027Enabled()) return { recorded: false, mskDate, curfewAwarded: false, holidayVisitCounted: false, holidayVisits: 0 };
  const cfg = await getConfig(tx);
  if (!cfg.enabled) return { recorded: false, mskDate, curfewAwarded: false, holidayVisitCounted: false, holidayVisits: 0 };

  await ensureProfileState(tx, args.profileId);
  const inserted = await tx<{ msk_date: string | Date }[]>`
    insert into public.new_year_campaign_visits (campaign_id, profile_id, msk_date, first_seen_at, source)
    values (${NY2027_CAMPAIGN_ID}, ${args.profileId}, ${mskDate}::date, ${args.now.toISOString()}::timestamptz, ${args.source ?? 'app'})
    on conflict (campaign_id, profile_id, msk_date) do nothing
    returning msk_date
  `;
  const recorded = inserted.length > 0;

  let curfewAwarded = false;
  if (isWithinCurfewWindow(args.now)) {
    const res = await awardNewYearFoundation(tx, {
      profileId: args.profileId,
      foundation: 'curfew_battle',
      now: args.now,
      earnedGameDate: mskDate,
      details: { mskDate, source: args.source ?? 'app' },
    });
    curfewAwarded = res.awarded;
  }

  // Holiday-week visit task counts only visits in holiday window and only distinct Moscow calendar dates.
  let holidayVisitCounted = false;
  if (isWithinHolidayWindow(args.now) && recorded) {
    const ev = await recordTaskEvent(tx, {
      profileId: args.profileId,
      taskKey: 'visits_5',
      eventKey: `visit:${mskDate}`,
      occurredAt: args.now,
      payload: { mskDate },
    });
    holidayVisitCounted = ev.counted;
  }

  const holidayVisits = await countTaskEvents(tx as any, { profileId: args.profileId, taskKey: 'visits_5' });
  return { recorded, mskDate, curfewAwarded, holidayVisitCounted, holidayVisits };
}

export async function recordTaskEvent(tx: Tx, args: {
  profileId: string;
  taskKey: NewYearTaskKey;
  eventKey: string;
  occurredAt: Date;
  payload?: Record<string, unknown>;
  requireHolidayWindow?: boolean;
}): Promise<{ counted: boolean; total: number; completedNow: boolean; awardedFoundation: boolean }> {
  if (!newYear2027Enabled()) return { counted: false, total: 0, completedNow: false, awardedFoundation: false };
  const cfg = await getConfig(tx);
  if (!cfg.enabled) return { counted: false, total: 0, completedNow: false, awardedFoundation: false };

  const inWindow = isWithinHolidayWindow(args.occurredAt);
  if (args.requireHolidayWindow !== false && !inWindow) {
    const total = await countTaskEvents(tx as any, { profileId: args.profileId, taskKey: args.taskKey });
    return { counted: false, total, completedNow: false, awardedFoundation: false };
  }

  const mskDate = mskDateString(args.occurredAt);
  // Different tasks completing together must see each other's committed progress.
  await lockProfileState(tx, args.profileId);
  const inserted = await tx<{ id: string }[]>`
    insert into public.new_year_campaign_task_events (campaign_id, profile_id, task_key, event_key, occurred_at, msk_date, payload)
    values (${NY2027_CAMPAIGN_ID}, ${args.profileId}, ${args.taskKey}, ${args.eventKey}, ${args.occurredAt.toISOString()}::timestamptz, ${mskDate}::date, ${tx.json((args.payload ?? {}) as any)})
    on conflict (campaign_id, profile_id, task_key, event_key) do nothing
    returning id
  `;
  const counted = inserted.length > 0;
  const total = await countTaskEvents(tx as any, { profileId: args.profileId, taskKey: args.taskKey });
  const completedNow = counted && total === TASK_TARGETS[args.taskKey];

  // Foundation 3: any 5 of 6 different tasks completed.
  const progress = await getTaskProgress(tx as any, args.profileId);
  const completedTasks = TASK_KEYS.filter((k) => progress.counts[k] >= TASK_TARGETS[k]).length;
  let awardedFoundation = false;
  if (completedTasks >= 5) {
    const res = await awardNewYearFoundation(tx, {
      profileId: args.profileId,
      foundation: 'holiday_week',
      now: args.occurredAt,
      earnedGameDate: mskDate,
      details: { completedTasks, counts: progress.counts },
    });
    awardedFoundation = res.awarded;
  }

  return { counted, total, completedNow, awardedFoundation };
}

async function countTaskEvents(tx: any, args: { profileId: string; taskKey: NewYearTaskKey }): Promise<number> {
  const rows = await tx<{ n: number | string }[]>`
    select count(*)::int as n
      from public.new_year_campaign_task_events
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId} and task_key = ${args.taskKey}
  `;
  return Number(rows[0]?.n ?? 0);
}

export async function getTaskProgress(sql: any, profileId: string): Promise<{ counts: Record<NewYearTaskKey, number> }> {
  const rows = await sql<{ task_key: NewYearTaskKey; n: number | string }[]>`
    select task_key, count(*)::int as n
      from public.new_year_campaign_task_events
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${profileId}
     group by task_key
  `;
  const counts = {} as Record<NewYearTaskKey, number>;
  for (const k of TASK_KEYS) counts[k] = 0;
  for (const r of rows) {
    if ((TASK_KEYS as readonly string[]).includes(String(r.task_key))) counts[r.task_key as NewYearTaskKey] = Number(r.n ?? 0);
  }
  return { counts };
}

async function resolveFirstReceivedSantaGiftChestId(tx: Tx, args: { profileId: string; campaignId: string }): Promise<string | null> {
  // P2: binding is "first RECEIVED gift" (award/earned order), never "first opened".
  await ensureProfileState(tx, args.profileId);
  const stateRows = await tx<Array<{ first_gift_chest_id: string | null }>>`
    select first_gift_chest_id
      from public.new_year_campaign_profiles
     where campaign_id = ${args.campaignId} and profile_id = ${args.profileId}
     for update
  `;
  const bound = stateRows[0]?.first_gift_chest_id ?? null;
  if (bound) return bound;

  // Legacy/inconsistent fallback: deterministic earliest earned foundation chest.
  const rows = await tx<Array<{ chest_id: string | null }>>`
    select chest_id
      from public.new_year_campaign_foundations
     where campaign_id = ${args.campaignId} and profile_id = ${args.profileId} and chest_id is not null
     order by earned_at asc, foundation_key asc
     limit 1
  `;
  const fallback = rows[0]?.chest_id ?? null;
  if (fallback) {
    await tx`
      update public.new_year_campaign_profiles
         set first_gift_chest_id = ${fallback},
             first_gift_claimed_at = coalesce(first_gift_claimed_at, now()),
             updated_at = now()
       where campaign_id = ${args.campaignId} and profile_id = ${args.profileId}
         and first_gift_chest_id is null
    `;
  }
  return fallback;
}

/** Read only: a projected bonus requires the receipt bound to this owned gift. */
export async function readBoundSantaBonus(db: Sql | Tx, chest: { source_kind: string; profile_id: string; season_id: string | null; details: unknown }) {
  if (chest.source_kind !== 'santa_gift') return null;
  const details = chest.details && typeof chest.details === 'object' ? chest.details as Record<string, unknown> : {};
  if (typeof details.mandatoryCosmeticBonusAppliedAt !== 'string' || !details.mandatoryCosmeticBonusAppliedAt) return null;
  const campaignId = typeof details.campaignId === 'string' ? details.campaignId : NY2027_CAMPAIGN_ID;
  const source = { kind: 'santa_gift_bonus' as const, id: `${campaignId}:${chest.profile_id}:first_gift_bonus` };
  if (details.mandatoryCosmeticBonusReceiptId !== `${source.kind}:${source.id}`) return null;
  const receipt = await readMandatoryBonusReceipt(db, chest.profile_id, source);
  if (!receipt || receipt.seasonId !== chest.season_id) return null;
  return projectSantaMandatoryBonus(receipt);
}

/** Defense against selecting a reward before explicitly opening the first gift. */
export async function requiresSantaGiftExplicitOpen(tx: Tx, chest: { id: string; source_kind: string; profile_id: string; status: string; details: unknown }) {
  if (chest.source_kind !== 'santa_gift' || chest.status !== 'available') return false;
  const details = chest.details && typeof chest.details === 'object' ? chest.details as Record<string, unknown> : {};
  if (typeof details.mandatoryCosmeticBonusAppliedAt === 'string' && details.mandatoryCosmeticBonusAppliedAt) return false;
  const campaignId = typeof details.campaignId === 'string' ? details.campaignId : NY2027_CAMPAIGN_ID;
  return (await resolveFirstReceivedSantaGiftChestId(tx, { campaignId, profileId: chest.profile_id })) === chest.id;
}

export async function ensureSantaMandatoryBonusApplied(tx: Tx, args: {
  chestId: string;
  profileId: string;
  campaignId?: string;
  now: Date;
}): Promise<{ applied: boolean; receiptId: string | null; skipped: boolean; reason?: string }> {
  // Idempotent. P2/A5: bonus belongs to the FIRST RECEIVED (awarded) santa_gift chest in campaign.
  // It is NOT determined by first open. Opening a later-received gift first gives no bonus.
  const chestRows = await tx<Array<{ id: string; profile_id: string; source_kind: string; season_id: string | null; details: any }>>`
    select id, profile_id, source_kind, season_id, details
      from public.triumph_chests
     where id = ${args.chestId}
     limit 1
     for update
  `;
  const chest = chestRows[0];
  if (!chest || chest.profile_id !== args.profileId) return { applied: false, receiptId: null, skipped: true, reason: 'not_found' };
  if (chest.source_kind !== 'santa_gift') return { applied: false, receiptId: null, skipped: true, reason: 'not_santa_gift' };
  const details = (chest.details && typeof chest.details === 'object') ? chest.details as Record<string, unknown> : {};
  if (typeof details.mandatoryCosmeticBonusAppliedAt === 'string' && details.mandatoryCosmeticBonusAppliedAt) {
    return { applied: false, receiptId: typeof details.mandatoryCosmeticBonusReceiptId === 'string' ? details.mandatoryCosmeticBonusReceiptId : null, skipped: true, reason: 'already_applied' };
  }

  const campaignId = args.campaignId ?? (typeof details.campaignId === 'string' ? details.campaignId : NY2027_CAMPAIGN_ID);
  const boundFirstGiftChestId = await resolveFirstReceivedSantaGiftChestId(tx, { profileId: args.profileId, campaignId });
  if (!boundFirstGiftChestId || boundFirstGiftChestId !== chest.id) {
    return { applied: false, receiptId: null, skipped: true, reason: 'not_first_received_gift' };
  }

  // Source key is independent from main chest choice (spec). Stable per campaign+profile+first-gift bonus.
  const source = { kind: 'santa_gift_bonus' as const, id: `${campaignId}:${args.profileId}:first_gift_bonus` };
  const receipt = await grantMandatoryCosmeticBonus(tx, {
    profileId: args.profileId,
    seasonId: chest.season_id,
    source,
    now: args.now,
  });

  // Only the bound first gift can reach this point. Recover a missing legacy
  // marker from the same authoritative receipt, without granting a second item.
  if (!receipt.idempotent || receipt.seasonId === chest.season_id) {
    await tx`
      update public.triumph_chests
         set details = coalesce(details, '{}'::jsonb) || ${tx.json({
           mandatoryCosmeticBonusAppliedAt: receipt.createdAt,
           mandatoryCosmeticBonusOutcomeKind: receipt.outcomeKind,
           mandatoryCosmeticBonusItemId: receipt.cosmeticItemId ?? null,
           mandatoryCosmeticBonusDiceGranted: receipt.diceCount ?? 0,
           mandatoryCosmeticBonusReceiptId: `${receipt.source.kind}:${receipt.source.id}`,
         } as any)}::jsonb,
             updated_at = now()
       where id = ${args.chestId}
    `;
    if (!receipt.idempotent) return { applied: true, receiptId: `${receipt.source.kind}:${receipt.source.id}`, skipped: false };
  }

  // Bonus already consumed by this same first-received chest earlier (idempotent receipt path).
  return { applied: false, receiptId: `${receipt.source.kind}:${receipt.source.id}`, skipped: true, reason: 'bonus_already_claimed' };
}

export async function getNewYearCampaignSnapshot(sql: Sql, args: { profileId: string; now: Date }) {
  const cfg = await getConfig(sql);
  const enabled = cfg.enabled && newYear2027Enabled();
  const profileRows = await sql<Array<{ first_gift_claimed_at: Date | null; first_gift_chest_id: string | null; greeting_seen_at: Date | null }>>`
    select first_gift_claimed_at, first_gift_chest_id, greeting_seen_at
      from public.new_year_campaign_profiles
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
     limit 1
  `;
  const profile = profileRows[0] ?? { first_gift_claimed_at: null, first_gift_chest_id: null, greeting_seen_at: null };
  const foundations = await sql<FoundationRow[]>`
    select foundation_key, earned_at, chest_id, details
      from public.new_year_campaign_foundations
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
     order by earned_at asc
  `;
  const progress = await getTaskProgress(sql, args.profileId);
  const visitsRows = await sql<{ n: number | string }[]>`
    select count(*)::int as n from public.new_year_campaign_visits
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
       and msk_date >= '2027-01-01'::date and msk_date <= '2027-01-10'::date
  `;
  const holidayVisitDays = Number(visitsRows[0]?.n ?? 0);

  const completedTaskKeys = TASK_KEYS.filter((k) => progress.counts[k] >= TASK_TARGETS[k]);
  const lastEvents = await sql<{ task_key: NewYearTaskKey; last_at: Date | string; last_msk_date: string | Date }[]>`
    select task_key, max(occurred_at) as last_at, max(msk_date)::text as last_msk_date
      from public.new_year_campaign_task_events
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
     group by task_key
  `;
  const lastByTask = new Map<string, { lastAt: string; lastMskDate: string }>();
  for (const r of lastEvents) lastByTask.set(String(r.task_key), { lastAt: new Date(r.last_at).toISOString(), lastMskDate: String(r.last_msk_date).slice(0, 10) });

  return {
    campaignId: NY2027_CAMPAIGN_ID,
    enabled,
    featureEnabled: newYear2027Enabled(),
    configEnabled: cfg.enabled,
    now: args.now.toISOString(),
    greeting: {
      title: cfg.greeting_title,
      body: cfg.greeting_body,
      signature: cfg.greeting_signature,
      seenAt: profile.greeting_seen_at ? new Date(profile.greeting_seen_at).toISOString() : null,
    },
    windows: {
      curfew: { ...curfewWindowLabel(), startAt: new Date(CURFEW_START_MS).toISOString(), endExclusiveAt: new Date(CURFEW_END_EXCLUSIVE_MS).toISOString() },
      holiday: { ...holidayWindowLabel(), startAt: new Date(HOLIDAY_START_MS).toISOString(), endExclusiveAt: new Date(HOLIDAY_END_EXCLUSIVE_MS).toISOString() },
    },
    foundations: {
      secret_hunter: foundations.find((f) => f.foundation_key === 'secret_hunter') ? { earned: true, ...mapFoundation(foundations.find((f) => f.foundation_key === 'secret_hunter')!) } : { earned: false },
      curfew_battle: foundations.find((f) => f.foundation_key === 'curfew_battle') ? { earned: true, ...mapFoundation(foundations.find((f) => f.foundation_key === 'curfew_battle')!) } : { earned: false },
      holiday_week: foundations.find((f) => f.foundation_key === 'holiday_week') ? { earned: true, ...mapFoundation(foundations.find((f) => f.foundation_key === 'holiday_week')!) } : { earned: false },
    },
    tasks: TASK_KEYS.map((k) => ({
      key: k,
      count: progress.counts[k],
      target: TASK_TARGETS[k],
      completed: progress.counts[k] >= TASK_TARGETS[k],
      lastAt: lastByTask.get(k)?.lastAt ?? null,
      lastMskDate: lastByTask.get(k)?.lastMskDate ?? null,
    })),
    completedTasks: completedTaskKeys.length,
    totalTasks: TASK_KEYS.length,
    holidayGoalReached: completedTaskKeys.length >= 5,
    holidayVisitDays,
    firstGift: {
      claimed: !!profile.first_gift_claimed_at,
      chestId: profile.first_gift_chest_id,
      claimedAt: profile.first_gift_claimed_at ? new Date(profile.first_gift_claimed_at).toISOString() : null,
    },
  };
}

function mapFoundation(row: FoundationRow) {
  return {
    earnedAt: new Date(row.earned_at).toISOString(),
    chestId: row.chest_id,
    details: row.details ?? {},
  };
}

export async function markGreetingSeen(tx: Tx, args: { profileId: string; now: Date }): Promise<void> {
  await ensureProfileState(tx, args.profileId);
  await tx`
    update public.new_year_campaign_profiles
       set greeting_seen_at = coalesce(greeting_seen_at, ${args.now.toISOString()}::timestamptz),
           updated_at = now()
     where campaign_id = ${NY2027_CAMPAIGN_ID} and profile_id = ${args.profileId}
  `;
}

type SourceAvailability = { byFlags: boolean; bySchedule: boolean; scheduleKnown: boolean; status: string; note: string; connected: boolean };

function computeHolidaySourceAvailability(now: Date, cfg: CampaignConfigRow): { sources: Array<{ key: NewYearTaskKey } & SourceAvailability>; availableKnownCount: number; knownUnavailableCount: number; unknownScheduleCount: number } {
  const envEnabled = newYear2027Enabled();
  const holidayWindowEnded = now.getTime() >= HOLIDAY_END_EXCLUSIVE_MS;
  const checks: Record<NewYearTaskKey, { connected: boolean; note: string }> = {
    predictions_10: { connected: true, note: 'Hook в submit prediction (server action), дедуп по question_id, только insert.' },
    exact_2: { connected: true, note: 'Идемпотентный ingest из resolved predictions в sync (resolve/re-resolve).' },
    steps_20: { connected: true, note: 'Hook в moveAndResolve (подтверждённое движение own roll).' },
    visits_5: { connected: true, note: 'Hook в recordNewYearVisit (уникальная МСК-дата).' },
    packs_3: { connected: true, note: 'Hook в завершение openPackGrant (completed opening).' },
    tactics_2: { connected: true, note: 'Hook в logTacticalAction только для applied manual_use/auto_shield/second_chance_reroll.' },
  };

  const sources = TASK_KEYS.map((key) => {
    const byFlags = envEnabled && cfg.enabled;
    // P3.2: unknown schedule must NOT be treated as unavailable. For known calendar window, after window is ended it is not reachable.
    const scheduleKnown = true;
    const bySchedule = !holidayWindowEnded;
    let status = 'доступно';
    if (!byFlags) status = 'недоступно (флаг/конфиг)';
    else if (!bySchedule) status = 'окно прошло (недоступно по расписанию)';
    return { key, ...checks[key], byFlags, bySchedule, scheduleKnown, status };
  });

  const availableKnownCount = sources.filter((s) => s.byFlags && s.bySchedule).length;
  const knownUnavailableCount = sources.filter((s) => !s.byFlags || (s.scheduleKnown && !s.bySchedule)).length;
  const unknownScheduleCount = sources.filter((s) => !s.scheduleKnown).length;
  return { sources, availableKnownCount, knownUnavailableCount, unknownScheduleCount };
}

export async function getHolidayWeekStartBlockReason(sql: Sql, now: Date): Promise<string | null> {
  // P3.2: block ONLY the start/award of holiday_week when fewer than 5 tasks are KNOWN available.
  // Unknown schedule does not block. Does not touch earned rights/progress.
  const cfg = await getConfig(sql);
  const avail = computeHolidaySourceAvailability(now, cfg);
  if (avail.availableKnownCount < 5) {
    return `Старт holiday_week заблокирован: заведомо доступно менее 5 из 6 источников (доступно: ${avail.availableKnownCount}).`;
  }
  return null;
}

export async function getNewYearOrganizerDiagnostics(sql: Sql, now: Date) {
  const cfg = await getConfig(sql);
  const envEnabled = newYear2027Enabled();
  const avail = computeHolidaySourceAvailability(now, cfg);
  const curfewReachable = now.getTime() < CURFEW_END_EXCLUSIVE_MS;
  const holidayReachable = now.getTime() < HOLIDAY_END_EXCLUSIVE_MS;
  const scheduleKnown = true;
  const blockers: string[] = [];
  if (!envEnabled) blockers.push('WINTER_NEW_YEAR_2027_ENABLED=false');
  if (!cfg.enabled) blockers.push('new_year_campaign_config.enabled=false');
  if (!holidayReachable) blockers.push('Окно каникул 01.01.2027-10.01.2027 уже прошло по текущему времени');

  // 8/8 trials availability (code audit facts)
  const trials = [
    { id: 'grinch', name: 'Украденное Рождество', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'snowman', name: 'Снежная перестрелка', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'gift', name: 'Погоня за подарками', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'fan', name: 'Фанатская трибуна', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'passenger', name: 'Безбилетный пассажир', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'magic', name: 'Сердце города', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'chimneySanta', name: 'Спасательная операция', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
    { id: 'manholeUltra', name: 'Подземный ультрас', inNormalGame: false, qaRoute: true, note: 'Маршрут есть в winter-master-qa; в app/(game) отдельного входа не найдено.' },
  ];

  const availableCount = avail.availableKnownCount;
  const holidayGoalBlockReason = await getHolidayWeekStartBlockReason(sql, now);
  return {
    now: now.toISOString(),
    envEnabled,
    configEnabled: cfg.enabled,
    scheduleKnown,
    windows: {
      curfew: { ...curfewWindowLabel(), reachableByNow: curfewReachable },
      holiday: { ...holidayWindowLabel(), reachableByNow: holidayReachable },
    },
    sources: avail.sources.map((s) => ({
      key: s.key,
      connected: s.connected,
      note: s.note,
      byFlags: s.byFlags,
      bySchedule: s.bySchedule,
      scheduleKnown: s.scheduleKnown,
      status: s.status,
    })),
    availableSourcesCount: availableCount,
    canCompleteHolidayGoal: availableCount >= 5,
    holidayGoalBlockReason,
    blockers,
    secretHunter: { trials, normalGameAvailabilityConfirmed: false },
  };
}

export async function updateNewYearGreetingConfig(sql: Sql, args: {
  title: string; body: string; signature: string; updatedBy?: string | null;
}) {
  const title = args.title.trim().slice(0, 120) || 'С Новым 2027 годом!';
  const body = args.body.trim().slice(0, 2000);
  const signature = args.signature.trim().slice(0, 120) || 'Организатор FootballRace';
  if (!body) throw new AppError('INVALID_INPUT', 'Текст поздравления не может быть пустым.');
  await sql`
    insert into public.new_year_campaign_config (campaign_id, greeting_title, greeting_body, greeting_signature, updated_by, updated_at)
    values (${NY2027_CAMPAIGN_ID}, ${title}, ${body}, ${signature}, ${args.updatedBy ?? null}, now())
    on conflict (campaign_id) do update
      set greeting_title = excluded.greeting_title,
          greeting_body = excluded.greeting_body,
          greeting_signature = excluded.greeting_signature,
          updated_by = excluded.updated_by,
          updated_at = now()
  `;
}

export async function setNewYearCampaignEnabled(sql: Sql, enabled: boolean) {
  await sql`
    insert into public.new_year_campaign_config (campaign_id, enabled)
    values (${NY2027_CAMPAIGN_ID}, ${enabled})
    on conflict (campaign_id) do update set enabled = excluded.enabled, updated_at = now()
  `;
}

export async function ingestNewYearMatchdayExactScores(tx: Tx, args: { matchdayId: string; now: Date }): Promise<{ counted: number }> {
  if (!newYear2027Enabled()) return { counted: 0 };
  const cfg = await getConfig(tx);
  if (!cfg.enabled) return { counted: 0 };

  const rows = await tx<Array<{ profile_id: string; question_id: string; submitted_at: Date | string }>>`
    select a.profile_id, q.id as question_id, a.submitted_at
      from public.answers a
      join public.questions q on q.id = a.question_id
     where q.matchday_id = ${args.matchdayId}
       and q.status = 'resolved'
       and q.kind = 'exact_score'
       and a.is_correct is true
     order by a.profile_id, q.id
  `;
  let counted = 0;
  for (const row of rows) {
    const submittedAt = row.submitted_at instanceof Date ? row.submitted_at : new Date(String(row.submitted_at));
    if (Number.isNaN(submittedAt.getTime())) continue;
    // Count by original acceptance time (submitted_at), even if resolved later.
    const res = await recordTaskEvent(tx, {
      profileId: row.profile_id,
      taskKey: 'exact_2',
      eventKey: `exact:${row.question_id}`,
      occurredAt: submittedAt,
      payload: { questionId: row.question_id, matchdayId: args.matchdayId, submittedAt: submittedAt.toISOString() },
      requireHolidayWindow: true,
    });
    if (res.counted) counted++;
  }
  return { counted };
}

export async function recordNewYearStepsProgress(tx: Tx, args: {
  profileId: string;
  eventKey: string;
  stepsForward: number;
  occurredAt: Date;
  payload?: Record<string, unknown>;
}): Promise<{ counted: number; total: number; awardedFoundation: boolean }> {
  if (!newYear2027Enabled()) return { counted: 0, total: 0, awardedFoundation: false };
  const cfg = await getConfig(tx);
  if (!cfg.enabled) return { counted: 0, total: 0, awardedFoundation: false };
  if (!isWithinHolidayWindow(args.occurredAt)) return { counted: 0, total: await countTaskEvents(tx as any, { profileId: args.profileId, taskKey: 'steps_20' }), awardedFoundation: false };
  const steps = Math.max(0, Math.floor(args.stepsForward));
  if (steps <= 0) return { counted: 0, total: await countTaskEvents(tx as any, { profileId: args.profileId, taskKey: 'steps_20' }), awardedFoundation: false };

  let total = await countTaskEvents(tx as any, { profileId: args.profileId, taskKey: 'steps_20' });
  let awardedFoundation = false;
  let counted = 0;
  for (let i = 0; i < steps; i++) {
    const evKey = `${args.eventKey}:step:${i + 1}`;
    const res = await recordTaskEvent(tx, {
      profileId: args.profileId,
      taskKey: 'steps_20',
      eventKey: evKey,
      occurredAt: args.occurredAt,
      payload: { ...(args.payload ?? {}), stepIndex: i + 1, stepsForward: steps },
      requireHolidayWindow: true,
    });
    total = res.total;
    if (res.counted) counted++;
    if (res.awardedFoundation) awardedFoundation = true;
  }
  return { counted, total, awardedFoundation };
}

