import type { Sql, TransactionSql } from 'postgres';
import { randomUUID } from 'node:crypto';
import { buildScoutPresentation, readSavedScoutOffer, resolveScoutPickCardIds, scoutCardClues, scoutOptionKey, type ScoutCardRow } from '@/lib/repo/triumph-scout-projection';
import { AppError } from '@/lib/errors';
import { DICE_SIDES, type DiceTier } from '@/lib/game/dice';
import { LARGE_SEASON_ROUTE } from '@/lib/game/season-route';
import { PROMOTION_REWARD_RULES } from '@/lib/game/winter-promotion-rules';
import { TACTICAL_ITEM_IDS, type TacticalItem } from '@/lib/game/tactical-inventory';
import { grantWinterCosmeticItem } from '@/lib/repo/winter-cosmetics';
import { grantMandatoryCosmeticBonus } from '@/lib/repo/winter-cosmetics';
import { ensureSantaMandatoryBonusApplied, readBoundSantaBonus, requiresSantaGiftExplicitOpen } from '@/lib/repo/new-year-2027';
import { grantTriumphChestPack, openPackGrant, NATIONAL_PACK_ID, CLUB_PACK_ID } from '@/lib/repo/cards';
import {
  TRIUMPH_CHEST_CONFIG,
  TRIUMPH_CHEST_RULES_VERSION,
  assertTriumphChestConfigBase,
  assertTriumphChestIndividualityCatalog,
  CHEST_FAMILY_LABEL,
  promotionLevelForChapter,
  racerDiceForLevel,
  rollExtraChestFinalLevel,
  rollTacticalItem,
  rollCaseOutcome,
  caseDefinitionFor,
  rollWeighted,
  normalizeRarityWeights,
  pickRandom,
  toPublicChestView,
  divisionByLevel,
  type TriumphChestFamily,
  type TriumphChestLevel,
  type TriumphChestPublicView,
  type TriumphChestReceiptView,
  type TriumphChestSourceKind,
  type TriumphChestStatus,
  type CollectionChoice,
  type CaseOutcome,
  type CosmeticCatalogEntry,
} from '@/lib/game/triumph-chests';
import { planExtraChestAvailability } from '@/lib/game/triumph-chest-queue';
import { gameDateOf } from '@/lib/time';

export type TriumphChestRow = {
  id: string;
  profile_id: string;
  season_id: string | null;
  source_kind: TriumphChestSourceKind;
  source_event_id: string;
  direction: string | null;
  chapter: number | null;
  level_earned: number;
  level_final: number | null;
  rules_version: string;
  status: TriumphChestStatus;
  selected_family: TriumphChestFamily | null;
  offer: unknown;
  receipt: unknown;
  details: unknown;
  earned_at: Date | string;
  available_at: Date | string | null;
  opened_at: Date | string | null;
  completed_at: Date | string | null;
  updated_at: Date | string;
};

type Db = Sql | TransactionSql;
type PublicSantaBonus = Awaited<ReturnType<typeof readBoundSantaBonus>>;
const FAMILIES = new Set<string>(TRIUMPH_CHEST_CONFIG.families);

function asIso(v: Date | string | null | undefined): string | null {
  if (v == null) return null;
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}
function assertFamily(family: string): asserts family is TriumphChestFamily {
  if (!FAMILIES.has(family)) throw new AppError('INVALID_INPUT', 'Неизвестное семейство награды.');
}
function promotionSourceEventId(chapter: number): string { return `chapter:${chapter}`; }
function assertPromotionChapter(chapter: number): TriumphChestLevel {
  const level = promotionLevelForChapter(chapter);
  if (!level) throw new AppError('INVALID_INPUT', 'Глава повышения не поддерживается.');
  return level;
}
function asObj(v: unknown): Record<string, unknown> | null { return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null; }
function nowIso(now?: Date) { return (now ?? new Date()).toISOString(); }

async function insertTransition(tx: TransactionSql, args: {
  chestId: string; profileId: string; fromStatus: TriumphChestStatus | null; toStatus: TriumphChestStatus;
  action: string; actorKind: 'system' | 'user' | 'test'; requestKey?: string | null; payload?: Record<string, unknown>;
}) {
  await tx`
    insert into public.triumph_chest_transitions (
      chest_id, profile_id, from_status, to_status, action, actor_kind, request_key, payload
    ) values (
      ${args.chestId}, ${args.profileId}, ${args.fromStatus}, ${args.toStatus}, ${args.action},
      ${args.actorKind}, ${args.requestKey ?? null}, ${tx.json((args.payload ?? {}) as never)}
    )
  `;
}

async function lockChestById(tx: TransactionSql, chestId: string): Promise<TriumphChestRow | null> {
  const rows = await tx<TriumphChestRow[]>`select * from public.triumph_chests where id = ${chestId} for update`;
  return rows[0] ?? null;
}
async function lockPromotionClaimRow(tx: TransactionSql, seasonId: string, profileId: string, chapter: number) {
  const rows = await tx<{ reward: string }[]>`
    select reward from public.season_promotion_claims
     where season_id = ${seasonId} and profile_id = ${profileId} and chapter = ${chapter}
     for update`;
  return rows[0] ?? null;
}
async function lockPromotionChestRow(tx: TransactionSql, seasonId: string, profileId: string, chapter: number) {
  const sourceEventId = promotionSourceEventId(chapter);
  const rows = await tx<TriumphChestRow[]>`
    select * from public.triumph_chests
     where profile_id = ${profileId} and source_kind = 'promotion' and season_id = ${seasonId} and source_event_id = ${sourceEventId}
     for update`;
  return rows[0] ?? null;
}

export type PromotionRewardReservation = { claimReward: string | null; chest: TriumphChestRow | null };
export async function lockPromotionRewardReservation(tx: TransactionSql, seasonId: string, profileId: string, chapter: number): Promise<PromotionRewardReservation> {
  const claim = await lockPromotionClaimRow(tx, seasonId, profileId, chapter);
  const chest = await lockPromotionChestRow(tx, seasonId, profileId, chapter);
  return { claimReward: claim?.reward ?? null, chest };
}
function assertPromotionNotReservedForLegacy(reservation: PromotionRewardReservation) {
  if (reservation.claimReward) {
    if (reservation.claimReward !== 'racer_pack') throw new AppError('CONFLICT', 'Награда за повышение уже выбрана.');
    throw new AppError('CONFLICT', 'Награда за повышение уже получена.');
  }
  const chest = reservation.chest;
  if (!chest) return;
  if (chest.status === 'completed') throw new AppError('CONFLICT', 'Награда за повышение уже получена.');
  throw new AppError('CONFLICT', 'Право на повышение уже зарезервировано сундуком.');
}
export function assertPromotionReservationForLegacy(reservation: PromotionRewardReservation) {
  assertPromotionNotReservedForLegacy(reservation);
}

export async function registerPromotionChestRight(tx: TransactionSql, args: {
  seasonId: string; profileId: string; chapter: number; rulesVersion?: string; requestKey?: string | null; makeAvailable?: boolean; now?: Date;
}): Promise<TriumphChestRow> {
  assertTriumphChestConfigBase();
  const level = assertPromotionChapter(args.chapter);
  const sourceEventId = promotionSourceEventId(args.chapter);
  const now = args.now ?? new Date();
  const rulesVersion = args.rulesVersion ?? TRIUMPH_CHEST_RULES_VERSION;
  const [entry] = await tx<{ chapter: number }[]>`
    select e.chapter
      from public.season_chapter_entries e
      join public.seasons s on s.id = e.season_id
      join public.season_players p on p.season_id = e.season_id and p.profile_id = e.profile_id
     where e.season_id = ${args.seasonId} and e.profile_id = ${args.profileId} and e.chapter = ${args.chapter}
       and s.route_version = ${LARGE_SEASON_ROUTE.version} and s.status = 'active' and p.is_active
     for update of p`;
  if (!entry) throw new AppError('NOT_FOUND', 'Запись входа в главу не найдена.');

  const reservation = await lockPromotionRewardReservation(tx, args.seasonId, args.profileId, args.chapter);
  if (reservation.claimReward) {
    if (reservation.chest) return reservation.chest;
    throw new AppError('CONFLICT', 'Награда за повышение уже получена старым путём.');
  }
  if (reservation.chest) return reservation.chest;

  const status: TriumphChestStatus = args.makeAvailable ? 'available' : 'earned';
  const rows = await tx<TriumphChestRow[]>`
    insert into public.triumph_chests (
      profile_id, season_id, source_kind, source_event_id, chapter,
      level_earned, level_final, rules_version, status, direction,
      earned_at, available_at, updated_at
    ) values (
      ${args.profileId}, ${args.seasonId}, 'promotion', ${sourceEventId}, ${args.chapter},
      ${level}, ${args.makeAvailable ? level : null}, ${rulesVersion}, ${status}, null,
      ${now.toISOString()}, ${args.makeAvailable ? now.toISOString() : null}, ${now.toISOString()}
    )
    returning *`;
  const chest = rows[0];
  if (!chest) throw new AppError('CONFLICT_RETRY', 'Не удалось создать право на сундук.');
  await insertTransition(tx, { chestId: chest.id, profileId: chest.profile_id, fromStatus: null, toStatus: 'earned', action: 'register_promotion_right', actorKind: 'system', requestKey: args.requestKey ?? null, payload: { sourceKind: 'promotion', chapter: args.chapter, levelEarned: level } });
  if (args.makeAvailable) {
    await insertTransition(tx, { chestId: chest.id, profileId: chest.profile_id, fromStatus: 'earned', toStatus: 'available', action: 'make_available', actorKind: 'system', requestKey: args.requestKey ?? null, payload: { levelFinal: level, reason: 'promotion_direct' } });
  }
  return chest;
}

export async function ensurePromotionChestAvailable(tx: TransactionSql, args: {
  seasonId: string; profileId: string; chapter: number; now?: Date; requestKey?: string | null;
}): Promise<TriumphChestRow> {
  const level = assertPromotionChapter(args.chapter);
  let chest = await registerPromotionChestRight(tx, { ...args, makeAvailable: true });
  if (chest.status !== 'earned') return chest;
  const now = nowIso(args.now);
  const rows = await tx<TriumphChestRow[]>`
    update public.triumph_chests
       set status = 'available', level_final = ${level}, available_at = coalesce(available_at, ${now}::timestamptz), updated_at = ${now}::timestamptz
     where id = ${chest.id} and status = 'earned'
     returning *`;
  chest = rows[0] ?? chest;
  if (rows[0]) {
    await insertTransition(tx, { chestId: chest.id, profileId: chest.profile_id, fromStatus: 'earned', toStatus: 'available', action: 'make_available', actorKind: 'system', requestKey: args.requestKey ?? null, payload: { levelFinal: level, reason: 'promotion_direct' } });
  }
  return chest;
}

export async function listOwnTriumphChests(sql: Db, profileId: string): Promise<TriumphChestPublicView[]> {
  const rows = await sql<TriumphChestRow[]>`
    select * from public.triumph_chests where profile_id = ${profileId}
     order by case status when 'pending_choice' then 0 when 'available' then 1 when 'earned' then 2 when 'completed' then 3 else 9 end,
       coalesce(available_at, earned_at) desc, id desc`;
  return rows.map(toPublicChestView);
}

export async function getOwnTriumphChestResult(sql: Db, profileId: string, chestId: string): Promise<{ chest: TriumphChestPublicView; receipt: TriumphChestReceiptView | null; pending?: Record<string, unknown> | null; publicSantaBonus: PublicSantaBonus } | null> {
  const rows = await sql<TriumphChestRow[]>`select * from public.triumph_chests where id = ${chestId} and profile_id = ${profileId} limit 1`;
  const chest = rows[0];
  if (!chest) return null;
  const view = toPublicChestView(chest);
  let receipt: TriumphChestReceiptView | null = null;
  if (chest.status === 'completed' && chest.receipt && typeof chest.receipt === 'object') {
    const r = chest.receipt as Record<string, unknown>;
    if (typeof r.summary === 'string' && typeof r.family === 'string') {
      const family = r.family as TriumphChestFamily;
      receipt = {
        chestId: chest.id,
        level: ((chest.level_final ?? chest.level_earned) as TriumphChestLevel),
        levelLabel: view.levelLabel,
        family,
        familyLabel: CHEST_FAMILY_LABEL[family],
        summary: r.summary,
        details: (r.details && typeof r.details === 'object' ? r.details as Record<string, unknown> : {}),
        completedAt: asIso(chest.completed_at) ?? view.completedAt ?? view.earnedAt,
        rulesVersion: chest.rules_version,
      };
    }
  }
  if (receipt?.family === 'scout_draft' && !receipt.details.presentation) {
    const order = receipt.details.options;
    if (Array.isArray(order) && order.length >= 1 && order.length <= 5 && order.every(id => typeof id === 'string')) {
      const presentation = buildScoutPresentation(receipt.details.collection, order, await loadScoutCards(sql, order));
      if (presentation) receipt.details = { ...receipt.details, presentation };
    }
  }
  return { chest: view, receipt, pending: await pendingForChest(sql, chest), publicSantaBonus: await readBoundSantaBonus(sql, chest) };
}

function ensureOwnedChest(chest: TriumphChestRow | null, profileId: string): TriumphChestRow {
  if (!chest) throw new AppError('NOT_FOUND', 'Сундук не найден.');
  if (chest.profile_id !== profileId) throw new AppError('FORBIDDEN', 'Чужой сундук.');
  return chest;
}

export type SantaMandatoryBonusView = { applied: boolean; receiptId: string | null; skipped?: boolean; reason?: string };

export type OpenTriumphChestResult = { chest: TriumphChestPublicView; state: 'available' | 'pending_choice' | 'completed'; receipt: TriumphChestReceiptView | null; pending?: Record<string, unknown> | null; santaBonus?: SantaMandatoryBonusView | null; publicSantaBonus: PublicSantaBonus };

async function pendingForChest(sql: Db, chest: TriumphChestRow): Promise<Record<string, unknown> | null> {
  if (chest.status !== 'pending_choice') return null;
  const offer = asObj(chest.offer);
  if (!offer) return null;
  if (chest.selected_family === 'scout_draft') return sanitizeScoutPending(sql, offer, chest.id, chestLevel(chest));
  if (chest.selected_family === 'mystery_case' && asObj(offer.pendingPromotionPack)) {
    return { ...offer, allowedCollections: await eligiblePromotionPackCollections(sql, chest) };
  }
  return offer;
}

export async function openTriumphChest(tx: TransactionSql, args: { chestId: string; profileId: string; now?: Date; requestKey?: string | null; }): Promise<OpenTriumphChestResult> {
  const now = args.now ?? new Date();
  let chest = ensureOwnedChest(await lockChestById(tx, args.chestId), args.profileId);
  ensureReceivable(chest, args.profileId);
  let santaBonus: SantaMandatoryBonusView | null = null;
  // A5: mandatory bonus is applied only on explicit open of the correct santa_gift chest, before options are formed.
  if (chest.source_kind === 'santa_gift' && chest.status !== 'completed') {
    santaBonus = await ensureSantaMandatoryBonusApplied(tx, { chestId: chest.id, profileId: args.profileId, now }) as SantaMandatoryBonusView;
    chest = ensureOwnedChest(await lockChestById(tx, args.chestId), args.profileId);
  }
  if (chest.status === 'completed') {
    const loaded = await getOwnTriumphChestResult(tx, args.profileId, args.chestId);
    if (!loaded) throw new AppError('NOT_FOUND');
    return { chest: loaded.chest, state: 'completed', receipt: loaded.receipt, pending: null, santaBonus, publicSantaBonus: loaded.publicSantaBonus };
  }
  const loaded = await getOwnTriumphChestResult(tx, args.profileId, args.chestId);
  if (!loaded) throw new AppError('NOT_FOUND');
  return { chest: loaded.chest, state: chest.status as 'available' | 'pending_choice', receipt: loaded.receipt, pending: loaded.pending, santaBonus, publicSantaBonus: loaded.publicSantaBonus };
}

function chestLevel(chest: TriumphChestRow): TriumphChestLevel {
  return ((chest.level_final ?? chest.level_earned) as TriumphChestLevel);
}

async function countAvailableCardTemplates(tx: Db, args: { profileId: string; seasonId: string; collection: CollectionChoice }): Promise<number> {
  const kind = args.collection === 'club' ? 'club' : 'national';
  const rows = await tx<{ n: number }[]>`
    select count(*)::int as n
      from public.cards c
      join public.card_sets cs on cs.id = c.set_id
     where cs.kind = ${kind} and cs.is_active = true
       and not exists (
         select 1 from public.card_instances ci
          where ci.owner_id = ${args.profileId}
            and ci.season_id = ${args.seasonId}
            and ci.card_id = c.id
       )
  `;
  return rows[0]?.n ?? 0;
}

async function pickPromotionPackCollection(tx: Db, chest: TriumphChestRow, collection: CollectionChoice): Promise<{ packId: string; setKind: CollectionChoice }> {
  // Validate collection is eligible for this player (active set exists, enough available templates).
  const seasonId = chest.season_id;
  if (!seasonId) throw new AppError('CONFLICT', 'Для этого сундука не определён сезон выдачи пака.');
  const level = chestLevel(chest);
  const cfg = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].promotionPack;
  const kind = collection;
  const available = await countAvailableCardTemplates(tx, { profileId: chest.profile_id, seasonId, collection: kind });
  if (available < cfg.cards) {
    throw new AppError('CONFLICT', 'В выбранной коллекции недостаточно новых карт для этого пака.');
  }
  const packId = kind === 'club' ? CLUB_PACK_ID : NATIONAL_PACK_ID;
  // Ensure active pack exists.
  const [pack] = await tx<{ id: string }[]>`
    select p.id from public.packs p join public.card_sets cs on cs.id = p.set_id
     where p.id = ${packId} and p.is_active = true and cs.is_active = true and cs.kind = ${kind}
     limit 1
  `;
  if (!pack) throw new AppError('CONFLICT', 'Выбранная коллекция сейчас недоступна.');
  return { packId, setKind: kind };
}

async function eligiblePromotionPackCollections(sql: Db, chest: TriumphChestRow): Promise<CollectionChoice[]> {
  const choices = await Promise.all((['national', 'club'] as const).map(async (collection) => {
    try {
      await pickPromotionPackCollection(sql, chest, collection);
      return collection;
    } catch (error) {
      if (error instanceof AppError && error.code === 'CONFLICT') return null;
      throw error;
    }
  }));
  return choices.filter((choice): choice is CollectionChoice => choice !== null);
}

async function grantPromotionPackToPlayer(tx: TransactionSql, args: {
  chest: TriumphChestRow; collection: CollectionChoice; now?: Date; grantIndex?: number; sourceLabel: string;
}): Promise<Record<string, unknown>> {
  const level = chestLevel(args.chest);
  const cfg = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].promotionPack;
  const { packId, setKind } = await pickPromotionPackCollection(tx, args.chest, args.collection);
  if (!args.chest.season_id) throw new AppError('CONFLICT', 'Season context is required to grant a pack.');
  const grant = await grantTriumphChestPack({
    seasonId: args.chest.season_id,
    profileId: args.chest.profile_id,
    packId,
    triumphChestId: args.chest.id,
    grantIndex: args.grantIndex ?? 1,
    oddsOverride: cfg.rarityWeightsBp,
    cardsCountOverride: cfg.cards,
  }, tx as unknown as any);
  if (!grant) throw new AppError('CONFLICT_RETRY', 'Failed to grant pack.');
  // Stage 04.2.2: pack is granted (saved to collection) but NOT auto-opened.
  // Actual opening happens later via normal openPackGrant path.
  return {
    grantId: grant.id,
    collection: setKind,
    cards: cfg.cards,
    level,
    source: args.sourceLabel,
    opened: false,
  };
}

function ensureReceivable(chest: TriumphChestRow, profileId: string) {
  ensureOwnedChest(chest, profileId);
  if (chest.status === 'earned') throw new AppError('CONFLICT', 'Сундук ещё не готов к выдаче.');
  if (chest.status === 'cancelled') throw new AppError('CONFLICT', 'Сундук отменён.');
}

async function finalizeChest(tx: TransactionSql, args: {
  chest: TriumphChestRow; fromStatus: TriumphChestStatus; family: TriumphChestFamily; now?: Date; requestKey?: string | null;
  receipt: Record<string, unknown>; offer?: unknown; action: string; actorKind?: 'system' | 'user' | 'test';
}): Promise<TriumphChestRow> {
  const now = nowIso(args.now);
  const rows = await tx<TriumphChestRow[]>`
    update public.triumph_chests
       set status = 'completed', selected_family = ${args.family},
           offer = ${args.offer === undefined ? args.chest.offer as any : tx.json(args.offer as never)},
           receipt = ${tx.json(args.receipt as never)},
           opened_at = coalesce(opened_at, ${now}::timestamptz),
           completed_at = ${now}::timestamptz,
           updated_at = ${now}::timestamptz
     where id = ${args.chest.id} and status in ('available','pending_choice')
     returning *`;
  const updated = rows[0];
  if (!updated) throw new AppError('CONFLICT_RETRY', 'Не удалось завершить сундук.');
  await insertTransition(tx, { chestId: updated.id, profileId: updated.profile_id, fromStatus: args.fromStatus, toStatus: 'completed', action: args.action, actorKind: args.actorKind ?? 'user', requestKey: args.requestKey ?? null, payload: { family: args.family } });
  return updated;
}

async function setPendingChoice(tx: TransactionSql, args: {
  chest: TriumphChestRow; fromStatus: TriumphChestStatus; family: TriumphChestFamily; now?: Date; requestKey?: string | null;
  offer: Record<string, unknown>; action: string; actorKind?: 'system' | 'user' | 'test';
}): Promise<TriumphChestRow> {
  const now = nowIso(args.now);
  const rows = await tx<TriumphChestRow[]>`
    update public.triumph_chests
       set status = 'pending_choice', selected_family = ${args.family},
           offer = ${tx.json(args.offer as never)},
           opened_at = coalesce(opened_at, ${now}::timestamptz),
           updated_at = ${now}::timestamptz
     where id = ${args.chest.id} and status in ('available','pending_choice')
     returning *`;
  const updated = rows[0];
  if (!updated) throw new AppError('CONFLICT_RETRY', 'Не удалось сохранить выбор сундука.');
  await insertTransition(tx, { chestId: updated.id, profileId: updated.profile_id, fromStatus: args.fromStatus, toStatus: 'pending_choice', action: args.action, actorKind: args.actorKind ?? 'user', requestKey: args.requestKey ?? null, payload: { family: args.family } });
  return updated;
}

function receiptView(chest: TriumphChestRow, receipt: Record<string, unknown>): TriumphChestReceiptView {
  const view = toPublicChestView(chest);
  const family = (receipt.family as TriumphChestFamily) ?? chest.selected_family ?? 'racer_pack';
  return {
    chestId: chest.id,
    level: ((chest.level_final ?? chest.level_earned) as TriumphChestLevel),
    levelLabel: view.levelLabel,
    family,
    familyLabel: CHEST_FAMILY_LABEL[family],
    summary: String(receipt.summary ?? 'Награда получена.'),
    details: (receipt.details && typeof receipt.details === 'object' ? receipt.details as Record<string, unknown> : {}),
    completedAt: asIso(chest.completed_at) ?? view.completedAt ?? view.earnedAt,
    rulesVersion: chest.rules_version,
  };
}

async function grantDice(tx: TransactionSql, args: { seasonId: string; profileId: string; diceByTier: Partial<Record<DiceTier, number>>; source: 'event' }) {
  const grants = (Object.keys(DICE_SIDES) as DiceTier[]).flatMap((tier) => {
    const count = args.diceByTier[tier] ?? 0;
    return Array.from({ length: count }, () => ({ season_id: args.seasonId, profile_id: args.profileId, tier, sides: DICE_SIDES[tier], source: args.source }));
  });
  if (grants.length === 0) return { diceCount: 0 };
  await tx`insert into public.dice ${tx(grants)}`;
  return { diceCount: grants.length };
}

async function getTacticalCapacity(tx: TransactionSql, seasonId: string, profileId: string) {
  const rows = await tx<{ item: TacticalItem; copy: number }[]>`
    select item, copy from public.season_tactical_items where season_id = ${seasonId} and profile_id = ${profileId} for update
  `;
  const used = rows.length;
  const counts = new Map<TacticalItem, number>();
  for (const r of rows) counts.set(r.item, (counts.get(r.item) ?? 0) + 1);
  const freeSlots = Math.max(0, 5 - used);
  return { used, freeSlots, counts, rows };
}

export async function deliverOneTactical(tx: TransactionSql, args: { seasonId: string; profileId: string; item: TacticalItem; now: Date; sourceChestId?: string | null; note?: string | null; }) {
  const state = await getTacticalCapacity(tx, args.seasonId, args.profileId);
  const current = state.counts.get(args.item) ?? 0;
  if (current >= 2 || state.freeSlots <= 0) return { delivered: false as const };
  // find slot
  const usedSlots = await tx<{ slot: number }[]>`select slot from public.season_tactical_items where season_id = ${args.seasonId} and profile_id = ${args.profileId} order by slot for update`;
  const usedSet = new Set(usedSlots.map(r => r.slot));
  let slot = 1; while (usedSet.has(slot) && slot <= 5) slot++;
  if (slot > 5) return { delivered: false as const };
  // A spent copy can leave a hole (e.g. copy 2 remains after copy 1).
  const copy = state.rows.some(row => row.item === args.item && row.copy === 1) ? 2 as const : 1 as const;
  const [inserted] = await tx<{ slot: number }[]>`
    insert into public.season_tactical_items (season_id, profile_id, slot, item, copy)
    values (${args.seasonId}, ${args.profileId}, ${slot}, ${args.item}, ${copy})
    on conflict do nothing
    returning slot
  `;
  if (!inserted) return { delivered: false as const };
  return { delivered: true as const, slot: inserted.slot, copy };
}

export async function applyTacticalPendingDelivery(tx: TransactionSql, args: { seasonId: string; profileId: string; now?: Date; limit?: number }) {
  const now = args.now ?? new Date();
  const nowS = now.toISOString();
  // Lock pending rows in FIFO order.
  const pending = await tx<{ id: string; item: TacticalItem; created_at: Date; deliver_after: Date }[]>`
    select id, item, created_at, deliver_after from public.season_tactical_pending
     where season_id = ${args.seasonId} and profile_id = ${args.profileId} and status = 'pending'
     order by created_at asc, id asc
     for update
  `;
  const delivered: Array<{ id: string; item: TacticalItem; slot: number | null; mode: 'slot' | 'overdue_issued' }> = [];
  for (const row of pending) {
    if (args.limit && delivered.length >= args.limit) break;
    const placed = await deliverOneTactical(tx, { seasonId: args.seasonId, profileId: args.profileId, item: row.item, now });
    if (placed.delivered) {
      await tx`update public.season_tactical_pending set status='delivered', delivered_at=${nowS}::timestamptz, delivered_slot=${placed.slot}, delivery_note='slot' where id=${row.id}`;
      delivered.push({ id: row.id, item: row.item, slot: placed.slot, mode: 'slot' });
      continue;
    }
    // Not placeable now. If 24h passed, issue without blocking (mark delivered/issued) per spec.
    const ageMs = now.getTime() - new Date(row.created_at as unknown as string).getTime();
    if (ageMs >= 24 * 60 * 60 * 1000) {
      await tx`update public.season_tactical_pending set status='delivered', delivered_at=${nowS}::timestamptz, delivered_slot=null, delivery_note='issued_after_24h_no_slot' where id=${row.id}`;
      delivered.push({ id: row.id, item: row.item, slot: null, mode: 'overdue_issued' });
      continue;
    }
    // still pending; keep queue order (do not block later items in logic? spec says "не останавливать очередь..." so continue scanning)
  }
  return { delivered };
}

async function grantTacticalItems(tx: TransactionSql, args: { seasonId: string; profileId: string; items: TacticalItem[]; now: Date; sourceChestId: string; }) {
  const deliveredNow: TacticalItem[] = [];
  const queued: TacticalItem[] = [];
  for (const item of args.items) {
    const placed = await deliverOneTactical(tx, { seasonId: args.seasonId, profileId: args.profileId, item, now: args.now, sourceChestId: args.sourceChestId });
    if (placed.delivered) {
      deliveredNow.push(item);
    } else {
      await tx`
        insert into public.season_tactical_pending (season_id, profile_id, item, source_chest_id, source_kind, status, created_at, deliver_after)
        values (${args.seasonId}, ${args.profileId}, ${item}, ${args.sourceChestId}, 'triumph_chest', 'pending', ${args.now.toISOString()}, ${args.now.toISOString()})
      `;
      queued.push(item);
    }
  }
  return { deliveredNow, queued };
}

function buildReceipt(family: TriumphChestFamily, chest: TriumphChestRow, summary: string, details: Record<string, unknown>) {
  return {
    version: TRIUMPH_CHEST_RULES_VERSION,
    family,
    level: chestLevel(chest),
    sourceKind: chest.source_kind,
    sourceEventId: chest.source_event_id,
    seasonId: chest.season_id,
    summary,
    details,
  };
}

async function ensureNoConflictingLegacyPromotion(tx: TransactionSql, chest: TriumphChestRow) {
  if (chest.source_kind !== 'promotion' || !chest.season_id || chest.chapter == null) return;
  const reservation = await lockPromotionRewardReservation(tx, chest.season_id, chest.profile_id, chest.chapter);
  const claim = reservation.claimReward;
  if (!claim) return;
  // Own claim already recorded by this same chest path (idempotent/re-entry).
  if (chest.selected_family && claim === chest.selected_family) return;
  // Foreign/legacy claim.
  if (claim === 'racer_pack') {
    throw new AppError('CONFLICT', 'Награда за повышение уже получена старым путём.');
  }
  throw new AppError('CONFLICT', 'Награда за повышение уже выбрана старым путём.');
}

async function markPromotionLegacyClaim(tx: TransactionSql, chest: TriumphChestRow, reward: string) {
  if (chest.source_kind !== 'promotion' || !chest.season_id || chest.chapter == null) return;
  await tx`
    insert into public.season_promotion_claims (season_id, profile_id, chapter, reward, rules_version)
    values (${chest.season_id}, ${chest.profile_id}, ${chest.chapter}, ${reward}, ${PROMOTION_REWARD_RULES.version})
    on conflict (season_id, profile_id, chapter) do nothing
  `;
  const [row] = await tx<{ reward: string }[]>`
    select reward from public.season_promotion_claims where season_id=${chest.season_id} and profile_id=${chest.profile_id} and chapter=${chest.chapter}
  `;
  if (!row || row.reward !== reward) {
    if (row?.reward === reward) return;
    throw new AppError('CONFLICT', 'Награда за повышение уже выбрана.');
  }
}

export async function completePromotionRacerPackChest(tx: TransactionSql, args: {
  chestId: string; profileId: string; now?: Date; requestKey?: string | null;
}): Promise<{ chest: TriumphChestPublicView; receipt: TriumphChestReceiptView; alreadyCompleted: boolean }> {
  assertTriumphChestConfigBase();
  const now = (args.now ?? new Date()).toISOString();
  const [chest0row] = await tx<TriumphChestRow[]>`select * from public.triumph_chests where id = ${args.chestId} limit 1`;
  const chest0 = ensureOwnedChest(chest0row ?? null, args.profileId);

  let chest: TriumphChestRow;
  let promotionReservation: PromotionRewardReservation | null = null;
  if (chest0.source_kind === 'promotion' && chest0.season_id && chest0.chapter != null) {
    promotionReservation = await lockPromotionRewardReservation(tx, chest0.season_id, args.profileId, chest0.chapter);
    chest = ensureOwnedChest(promotionReservation.chest?.id === args.chestId ? promotionReservation.chest : await lockChestById(tx, args.chestId), args.profileId);
  } else {
    chest = ensureOwnedChest(await lockChestById(tx, args.chestId), args.profileId);
    await ensureNoConflictingLegacyPromotion(tx, chest); // no-op for non-promotion
  }

  if (chest.status === 'completed') {
    if (chest.selected_family && chest.selected_family !== 'racer_pack') throw new AppError('CONFLICT', 'This chest is already completed with another family.');
    const existing = await getOwnTriumphChestResult(tx, args.profileId, args.chestId);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Chest receipt is corrupted.');
    return { chest: existing.chest, receipt: existing.receipt, alreadyCompleted: true };
  }
  if (chest.status !== 'available' && chest.status !== 'pending_choice') throw new AppError('CONFLICT', 'Chest cannot be opened now.');
  if (chest.selected_family && chest.selected_family !== 'racer_pack') throw new AppError('CONFLICT', 'Another reward family is already selected for this chest.');

  const level = chestLevel(chest);
  if (chest.source_kind === 'promotion') {
    const expectedLevel = assertPromotionChapter(chest.chapter!);
    if (level !== expectedLevel) throw new AppError('CONFLICT', 'Promotion chest level is inconsistent.');
    const claimReward = promotionReservation?.claimReward ?? null;
    if (claimReward && claimReward !== 'racer_pack') throw new AppError('CONFLICT', 'Promotion reward was already claimed by another path.');
    // if legacy racer_pack claim exists but chest not completed, fall through to idempotent completion path below
  }

  if (!chest.season_id) {
    throw new AppError('CONFLICT', 'Season context is required for racer pack.');
  }

  const diceByTier = racerDiceForLevel(level);
  const diceCount = Object.values(diceByTier).reduce((a, b) => a + (b ?? 0), 0);
  if (diceCount <= 0) throw new AppError('CONFLICT', 'Racer pack dice configuration is empty.');

  await markPromotionLegacyClaim(tx, chest, 'racer_pack');
  await grantDice(tx, { seasonId: chest.season_id, profileId: args.profileId, diceByTier, source: 'event' });

  const receipt = buildReceipt('racer_pack', chest, 'Racer pack granted.', { dice: diceByTier, diceCount });
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'racer_pack', now: new Date(now), requestKey: args.requestKey ?? null, receipt, action: 'complete_racer_pack' });
  await tx`insert into public.activity_log (season_id, profile_id, kind, message) values (${chest.season_id}, ${args.profileId}, 'reward', 'Racer pack granted from Triumph Chest.')`;
  return { chest: toPublicChestView(updated), receipt: receiptView(updated, receipt), alreadyCompleted: false };
}




export type SelectTriumphChestInput = {
  chestId: string;
  profileId: string;
  family: TriumphChestFamily;
  collection?: CollectionChoice | null;
  now?: Date;
  requestKey?: string | null;
  random?: () => number;
};

export type SelectTriumphChestResult = {
  chest: TriumphChestPublicView;
  state: 'completed' | 'pending_choice';
  receipt: TriumphChestReceiptView | null;
  pending?: Record<string, unknown> | null;
};

async function loadOwnedChestForMutation(tx: TransactionSql, chestId: string, profileId: string) {
  const chest = ensureOwnedChest(await lockChestById(tx, chestId), profileId);
  ensureReceivable(chest, profileId);
  await ensureNoConflictingLegacyPromotion(tx, chest);
  if (await requiresSantaGiftExplicitOpen(tx, chest)) {
    throw new AppError('CONFLICT', 'Сначала откройте подарок Санты.');
  }
  return chest;
}

function ensureFamilyChoiceAllowed(chest: TriumphChestRow, family: TriumphChestFamily) {
  if (chest.source_kind==='secret_wish' && family!=='scout_draft') throw new AppError('FORBIDDEN');
  const code = family === 'scout_draft' ? 'DRAFT_STATE_STALE' : 'CONFLICT';
  if (chest.status === 'pending_choice' && chest.selected_family && chest.selected_family !== family) {
    throw new AppError(code, 'Для этого сундука уже выбран другой путь награды.');
  }
  if (chest.status === 'completed' && chest.selected_family && chest.selected_family !== family) {
    throw new AppError(code, 'Для этого сундука уже выбрана другая награда.');
  }
}

async function completePromotionPack(tx: TransactionSql, args: SelectTriumphChestInput & { chest: TriumphChestRow; random: () => number }): Promise<SelectTriumphChestResult> {
  const { chest } = args;
  if (!args.collection || (args.collection !== 'national' && args.collection !== 'club')) {
    throw new AppError('INVALID_INPUT', 'Collection choice is required: national or club.');
  }
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Chest state is corrupted.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  const pack = await grantPromotionPackToPlayer(tx, { chest, collection: args.collection, now: args.now, grantIndex: 1, sourceLabel: 'promotion_pack' });
  await markPromotionLegacyClaim(tx, chest, 'promotion_pack');
  const receipt = buildReceipt('promotion_pack', chest, 'Promotion pack granted (saved to collection, not opened).', { pack, collection: args.collection });
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'promotion_pack', now: args.now, requestKey: args.requestKey ?? null, receipt, action: 'complete_promotion_pack' });
  await tx`insert into public.activity_log (season_id, profile_id, kind, message) values (${chest.season_id}, ${args.profileId}, 'reward', 'Promotion pack granted from Triumph Chest (saved to collection).')`;
  return { chest: toPublicChestView(updated), state: 'completed', receipt: receiptView(updated, receipt) };
}

async function completeTacticalSet(tx: TransactionSql, args: SelectTriumphChestInput & { chest: TriumphChestRow; random: () => number }): Promise<SelectTriumphChestResult> {
  const { chest, random } = args;
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Состояние сундука повреждено.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  if (!chest.season_id) throw new AppError('CONFLICT', 'Для этого сундука не определён сезон выдачи тактических предметов.');
  const level = chestLevel(chest);
  const count = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].tacticalItems;
  const items: TacticalItem[] = Array.from({ length: count }, () => rollTacticalItem(random));
  const granted = await grantTacticalItems(tx, { seasonId: chest.season_id, profileId: chest.profile_id, items, now: args.now ?? new Date(), sourceChestId: chest.id });
  await markPromotionLegacyClaim(tx, chest, 'tactical_set');
  const receipt = buildReceipt('tactical_set', chest, 'Получен тактический набор.', { items, deliveredNow: granted.deliveredNow, queued: granted.queued });
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'tactical_set', now: args.now, requestKey: args.requestKey ?? null, receipt, action: 'complete_tactical_set' });
  await tx`insert into public.activity_log (season_id, profile_id, kind, message) values (${chest.season_id}, ${args.profileId}, 'reward', 'Получен тактический набор из сундука триумфа.')`;
  return { chest: toPublicChestView(updated), state: 'completed', receipt: receiptView(updated, receipt) };
}

async function loadScoutCards(sql: Db, ids: string[]): Promise<ScoutCardRow[]> {
  const validIds = ids.filter(id => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id));
  if (!validIds.length) return [];
  return sql<ScoutCardRow[]>`
    select c.id, c.set_id, cs.kind as set_kind, c.player_name,
           c.national_team_id, nt.name as national_team_name, nt.slug as national_team_slug,
           c.nationality, c.club_id, coalesce(cl.name, c.club_name) as club_name, cl.slug as club_slug,
           c.role_group, c.position, c.rating, c.photo_url, c.rarity
      from public.cards c
      join public.card_sets cs on cs.id = c.set_id
      left join public.national_teams nt on nt.id = c.national_team_id
      left join public.clubs cl on cl.id = c.club_id
     where c.id = any(${sql.array(validIds)}::uuid[])
  `;
}

async function sanitizeScoutPending(sql: Db, offer: Record<string, unknown>, chestId: string, level: TriumphChestLevel): Promise<Record<string, unknown>> {
  const base = { version: offer.version ?? TRIUMPH_CHEST_RULES_VERSION, family: 'scout_draft', level, createdAt: offer.createdAt ?? null };
  const saved = readSavedScoutOffer(offer, level);
  if (!saved) return { ...base, recovery: 'saved_offer_incomplete' };
  const rows = new Map((await loadScoutCards(sql, saved.options.map(o => o.cardId))).map(row => [row.id, row]));
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const options = saved.options.map(o => {
    const row = rows.get(o.cardId);
    const optionKey = scoutOptionKey(chestId, o, secret);
    const clues = row && row.set_kind === saved.collection ? scoutCardClues(row) : undefined;
    return optionKey && clues ? { optionKey, clues } : null;
  });
  // Missing catalogue rows cannot be replenished by a new draw.
  if (options.some(o => o === null)) return { ...base, recovery: 'catalogue_unavailable' };
  return { ...base, collection: saved.collection, picks: saved.picks, options };
}

async function listOwnedCardIds(tx: TransactionSql, profileId: string, seasonId: string): Promise<Set<string>> {
  const rows = await tx<{ card_id: string }[]>`select card_id from public.card_instances where owner_id=${profileId} and season_id=${seasonId}`;
  return new Set(rows.map(r => r.card_id));
}

async function buildScoutPool(tx: TransactionSql, args: { seasonId: string; profileId: string; level: TriumphChestLevel; collection: CollectionChoice; random: () => number; excludeCardIds?: Set<string> }) {
  const level = args.level;
  const cfg = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].draft;
  const owned = await listOwnedCardIds(tx, args.profileId, args.seasonId);
  for (const id of args.excludeCardIds ?? []) owned.add(id);
  const kind = args.collection === 'club' ? 'club' : 'national';
  const candidates = await tx<{ id: string; rarity: 'common'|'rare'|'epic'|'legend'; player_name: string; set_id: string }[]>`
    select c.id, c.rarity, c.player_name, c.set_id
      from public.cards c
      join public.card_sets cs on cs.id = c.set_id
     where cs.kind = ${kind} and cs.is_active = true
  `;
  const available = candidates.filter(c => !owned.has(c.id));
  if (available.length < cfg.picks) {
    return { ok: false as const, reason: 'not_enough_cards' as const, available: available.length, needed: cfg.picks };
  }
  const desiredOptions = Math.min(cfg.options, available.length);
  if (desiredOptions < cfg.picks) {
    return { ok: false as const, reason: 'not_enough_cards' as const, available: available.length, needed: cfg.picks };
  }
  // Weighted pick without replacement; reroll from remaining when rarity bucket empty.
  const remaining = [...available];
  const picked: typeof available = [];
  const weightsByLevel = ({ 1: { common:5500, rare:3200, epic:1200, legend:100 }, 2: { common:4500, rare:3700, epic:1600, legend:200 }, 3: { common:3500, rare:4000, epic:2200, legend:300 }, 4: { common:2500, rare:4000, epic:3000, legend:500 } } as const)[level];
  while (picked.length < desiredOptions && remaining.length > 0) {
    const present = new Set(remaining.map(r => r.rarity));
    const effective = normalizeRarityWeights(weightsByLevel as any, present as any) as Record<string, number>;
    const rarity = rollWeighted(effective as any, args.random) as string;
    const bucket = remaining.filter(r => r.rarity === rarity);
    const pool = bucket.length > 0 ? bucket : remaining;
    const chosen = pickRandom(pool, args.random);
    picked.push(chosen);
    const idx = remaining.findIndex(r => r.id === chosen.id);
    if (idx >= 0) remaining.splice(idx, 1);
  }
  if (picked.length < cfg.picks) return { ok: false as const, reason: 'not_enough_cards' as const, available: picked.length, needed: cfg.picks };
  return {
    ok: true as const,
    picks: cfg.picks,
    options: picked.map((c) => ({ optionKey: randomUUID(), cardId: c.id, rarity: c.rarity, playerName: c.player_name, setId: c.set_id })),
  };
}

async function hasNewScoutDraftRight(tx: TransactionSql, chest: TriumphChestRow): Promise<boolean> {
  if (chest.source_kind !== 'promotion') return true;
  if (!chest.season_id || chest.chapter == null) return false;
  const [chapter] = await tx<{ chapter: number }[]>`
    select chapter from public.season_chapter_entries
    where season_id=${chest.season_id} and profile_id=${chest.profile_id} and chapter=${chest.chapter}
  `;
  return chapter !== undefined;
}

function isMissingScoutPromotionChapter(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const pg = error as { code?: string; constraint_name?: string; table_name?: string };
  return pg.code === '23503' && pg.table_name === 'season_promotion_claims' &&
    pg.constraint_name === 'season_promotion_claims_season_id_profile_id_chapter_fkey';
}

async function completeScoutDraftStart(tx: TransactionSql, args: SelectTriumphChestInput & { chest: TriumphChestRow; random: () => number }): Promise<SelectTriumphChestResult> {
  const { chest } = args;
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Chest state is corrupted.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  if (chest.status === 'pending_choice' && chest.selected_family === 'scout_draft') {
    // Stage 04.2.2: pool is fixed after collection confirmation; do not reroll/change collection.
    const offer = asObj(chest.offer) ?? {};
    return { chest: toPublicChestView(chest), state: 'pending_choice', receipt: null, pending: await sanitizeScoutPending(tx, offer, chest.id, chestLevel(chest)) };
  }
  if (!chest.season_id) throw new AppError('CONFLICT', 'Season context is required for scout draft.');
  if (!args.collection || (args.collection !== 'national' && args.collection !== 'club')) {
    throw new AppError('INVALID_INPUT', 'Collection choice is required before scout draft pool formation: national or club.');
  }
  const level = chestLevel(chest);
  if (!await hasNewScoutDraftRight(tx, chest)) throw new AppError('DRAFT_RIGHT_UNAVAILABLE');
  const pool = await buildScoutPool(tx, { seasonId: chest.season_id, profileId: chest.profile_id, level, collection: args.collection, random: args.random });
  if (!pool.ok) throw new AppError('DRAFT_POOL_UNAVAILABLE');
  const offer = { version: TRIUMPH_CHEST_RULES_VERSION, family: 'scout_draft', level, collection: args.collection, picks: pool.picks, options: pool.options, createdAt: nowIso(args.now) };
  const updated = await setPendingChoice(tx, { chest, fromStatus: chest.status, family: 'scout_draft', now: args.now, requestKey: args.requestKey ?? null, offer, action: 'start_scout_draft' });
  try {
    await markPromotionLegacyClaim(tx, chest, 'scout_draft');
  } catch (error) {
    // If the prerequisite disappeared after the SELECT, the caller's
    // transaction rolls the pending offer back. Do not repair or recreate it.
    if (isMissingScoutPromotionChapter(error)) throw new AppError('DRAFT_RIGHT_UNAVAILABLE');
    throw error;
  }
  return { chest: toPublicChestView(updated), state: 'pending_choice', receipt: null, pending: await sanitizeScoutPending(tx, offer, chest.id, chestLevel(chest)) };
}

export async function confirmTriumphChestScoutDraft(tx: TransactionSql, args: { chestId: string; profileId: string; pickOptionKeys?: string[]; pickCardIds?: string[]; now?: Date; requestKey?: string | null; }): Promise<SelectTriumphChestResult> {
  const chest = await loadOwnedChestForMutation(tx, args.chestId, args.profileId);
  if (chest.status === 'completed') {
    if (chest.selected_family !== 'scout_draft') throw new AppError('DRAFT_STATE_STALE', 'Это не завершённый скаутский драфт.');
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('DRAFT_STATE_STALE', 'Состояние сундука повреждено.');
    const completedOffer = asObj(chest.offer);
    const savedPicks = existing.receipt.details.picks;
    if (completedOffer && Array.isArray(savedPicks)) {
      const original = readSavedScoutOffer(completedOffer, chestLevel(chest));
      if (!original) throw new AppError('DRAFT_STATE_STALE', 'Этот драфт уже получен. Его можно посмотреть в истории.');
      const repeated = resolveScoutPickCardIds(original.options, chest.id,
        args.pickOptionKeys ?? [], args.pickCardIds ?? [], original.picks,
        process.env.SUPABASE_SERVICE_ROLE_KEY);
      if (repeated.length !== savedPicks.length || repeated.some(id => !savedPicks.includes(id))) {
        throw new AppError('DRAFT_STATE_STALE', 'В этом драфте уже подтверждён другой выбор.');
      }
    }
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  if (chest.status !== 'pending_choice' || chest.selected_family !== 'scout_draft') {
    throw new AppError('DRAFT_STATE_STALE', 'Этот сундук не ожидает выбора скаутского драфта.');
  }
  const offer = asObj(chest.offer);
  if (!offer) throw new AppError('DRAFT_STATE_STALE', 'Состояние скаутского драфта повреждено.');
  const saved = readSavedScoutOffer(offer, chestLevel(chest));
  if (!saved) throw new AppError('DRAFT_STATE_STALE', 'Сохранённые досье неполные. Новую выдачу не запускали.');
  const {options, picks, collection} = saved;
  const optionCardIds = options.map(o => o.cardId);
  const wanted = resolveScoutPickCardIds(options, chest.id, args.pickOptionKeys ?? [], args.pickCardIds ?? [],
    picks, process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!chest.season_id) throw new AppError('DRAFT_STATE_STALE', 'Не передан сезон выдачи карты.');

  // Serializes concurrent claims on different scout chests owned by this profile.
  await tx`select id from public.profiles where id = ${chest.profile_id} for update`;
  const owned = await listOwnedCardIds(tx, args.profileId, chest.season_id);
  for (const id of wanted) {
    if (owned.has(id)) throw new AppError('DRAFT_STATE_STALE', 'Выбранная карта уже есть в коллекции.');
  }
  const cards = await loadScoutCards(tx, optionCardIds);
  const cardById = new Map(cards.map(c => [c.id, c]));
  const presentation = buildScoutPresentation(collection, optionCardIds, cards);
  if (!presentation || cards.some(card => !scoutCardClues(card))) {
    throw new AppError('DRAFT_STATE_STALE', 'Сохранённые досье пока не сверяются с каталогом. Награда не выдана.');
  }

  for (const cardId of wanted) {
    await tx`insert into public.card_instances (card_id, owner_id, season_id, obtained_from) values (${cardId}, ${args.profileId}, ${chest.season_id}, 'reward')`;
    if ((process.env.WINTER_TRIUMPH_CHESTS_ENABLED ?? '').toLowerCase() === 'true') {
      try {
        const { ingestCollectionCardReceipt } = await import('@/lib/repo/triumph-achievements');
        const card = cardById.get(cardId);
        if (card) {
          await ingestCollectionCardReceipt(tx, {
            profileId: args.profileId,
            seasonId: chest.season_id,
            occurredAt: args.now ?? new Date(),
            sourceEventKey: `scout_draft:${chest.id}:card:${cardId}`,
            cardId: card.id,
            rarity: card.rarity as any,
            setId: card.set_id,
            nationalTeamId: card.national_team_id,
            clubId: card.club_id,
            clubName: card.club_name,
            playerName: card.player_name,
          });
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/relation .*triumph_achievement|triumph_achievement_launch/i.test(msg)) {
          console.warn('[triumph-achievements] scout draft collection hook skipped:', msg);
        } else {
          throw e;
        }
      }
    }
  }
  const pickedCards = wanted.map((id) => {
    const c = cardById.get(id)!;
    return { cardId: c.id, rarity: c.rarity, playerName: c.player_name, setId: c.set_id };
  });
  const receipt = buildReceipt('scout_draft', chest, 'Скаутский драфт завершён.', {
    picks: wanted,
    options: optionCardIds,
    pickedCards,
    collection: offer.collection ?? null,
    ...(presentation ? { presentation } : {}),
  });
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'scout_draft', now: args.now, requestKey: args.requestKey ?? null, receipt, action: 'complete_scout_draft' });
  await tx`insert into public.activity_log (season_id, profile_id, kind, message) values (${chest.season_id}, ${args.profileId}, 'reward', 'Получена награда скаутского драфта из сундука славы.')`;
  return { chest: toPublicChestView(updated), state: 'completed', receipt: receiptView(updated, receipt) };
}

async function completeIndividualitySet(tx: TransactionSql, args: SelectTriumphChestInput & { chest: TriumphChestRow; random: () => number }): Promise<SelectTriumphChestResult> {
  const { chest, random } = args;
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Chest state is corrupted.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  const level = chestLevel(chest);
  try {
    assertTriumphChestIndividualityCatalog();
  } catch {
    throw new AppError('CONFLICT', 'Individuality reward is temporarily unavailable due to catalog configuration error.');
  }
  const catalog = TRIUMPH_CHEST_CONFIG.individualityCatalog as readonly CosmeticCatalogEntry[];
  // lock profile row to serialize ownership grants
  await tx`select id from public.profiles where id = ${chest.profile_id} for update`;
  const ownedRows = await tx<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id = ${chest.profile_id}`;
  const owned = new Set(ownedRows.map(r => r.item_id));
  const available = catalog.filter(item => !owned.has(item.id));
  if (available.length === 0) {
    // Stage 04.2.2: voluntary individuality choice is BLOCKED when all 24 ordinary items are owned.
    // No gold-die compensation for voluntary choice. Compensation is only for mandatory guaranteed cosmetic bonus (e.g. Santa Gift).
    throw new AppError('CONFLICT', 'Individuality set is unavailable: all ordinary cosmetic items are already owned. Voluntary choice is blocked.');
  }
  const weights = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].individualityWeightsBp;
  const presentRarities = new Set(available.map(a => a.rarity));
  const effective = normalizeRarityWeights(weights as any, presentRarities as any) as Record<string, number>;
  const rarity = rollWeighted(effective as any, random) as string;
  const pool = available.filter(a => a.rarity === rarity);
  const picked = pickRandom(pool.length > 0 ? pool : available, random);
  const source = { kind: 'promotion_reward' as const, id: `triumph-chest:${chest.id}` };
  // Grant first; unique index on (profile_id,item_id) protects against races.
  const granted = await grantWinterCosmeticItem(tx, chest.profile_id, picked.id, source);
  if (!granted.granted) {
    // Another concurrent request won this exact item; keep chest available for another choice.
    throw new AppError('CONFLICT', 'Selected individuality item is no longer available. Please choose another reward.');
  }
  await markPromotionLegacyClaim(tx, chest, 'individuality_set');
  const receipt = buildReceipt('individuality_set', chest, 'Individuality cosmetic item granted.', { itemId: picked.id, slot: picked.slot, rarity: picked.rarity });
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'individuality_set', now: args.now, requestKey: args.requestKey ?? null, receipt, action: 'complete_individuality_set' });
  return { chest: toPublicChestView(updated), state: 'completed', receipt: receiptView(updated, receipt) };
}

async function completeMysteryCase(tx: TransactionSql, args: SelectTriumphChestInput & { chest: TriumphChestRow; random: () => number }): Promise<SelectTriumphChestResult> {
  const { chest, random } = args;
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Состояние сундука повреждено.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  // If pending_choice for mystery_case, it means embedded promotion pack collection is pending.
  if (chest.status === 'pending_choice' && chest.selected_family === 'mystery_case') {
    return { chest: toPublicChestView(chest), state: 'pending_choice', receipt: null, pending: await pendingForChest(tx, chest) };
  }
  const level = chestLevel(chest);
  const outcome = rollCaseOutcome(level, random);
  const def = caseDefinitionFor(level, outcome);
  const details: Record<string, unknown> = { outcome, contents: [] as unknown[] };
  const contentResults: unknown[] = [];
  let pendingPromotionPack: { level: TriumphChestLevel; grantIndex: number } | null = null;

  for (let i = 0; i < def.contents.length; i++) {
    const c = def.contents[i]!;
    if (c.kind === 'dice') {
      if (!chest.season_id) throw new AppError('CONFLICT', 'Для выдачи кубиков из кейса не определён сезон.');
      await grantDice(tx, { seasonId: chest.season_id, profileId: chest.profile_id, diceByTier: { [c.tier]: c.count } as any, source: 'event' });
      contentResults.push({ kind: 'dice', tier: c.tier, count: c.count });
    } else if (c.kind === 'ordinary_pack') {
      if (!chest.season_id) throw new AppError('CONFLICT', 'Season context is required for case pack grant.');
      const grantedPacks = [] as any[];
      for (let n = 0; n < c.count; n++) {
        const collection: CollectionChoice = random() < 0.5 ? 'national' : 'club';
        const packId = collection === 'club' ? CLUB_PACK_ID : NATIONAL_PACK_ID;
        const grant = await grantTriumphChestPack({ seasonId: chest.season_id, profileId: chest.profile_id, packId, triumphChestId: chest.id, grantIndex: 100 + i * 10 + n + 1, oddsOverride: null, cardsCountOverride: null }, tx as any);
        if (!grant) throw new AppError('CONFLICT_RETRY', 'Failed to grant case pack.');
        // Stage 04.2.2: do not auto-open. Pack is saved to collection.
        grantedPacks.push({ grantId: grant.id, collection, opened: false });
      }
      contentResults.push({ kind: 'ordinary_pack', packs: grantedPacks });
    } else if (c.kind === 'tactical') {
      if (!chest.season_id) throw new AppError('CONFLICT', 'Для выдачи тактики из кейса не определён сезон.');
      const items = Array.from({ length: c.count }, () => rollTacticalItem(random));
      const granted = await grantTacticalItems(tx, { seasonId: chest.season_id, profileId: chest.profile_id, items, now: args.now ?? new Date(), sourceChestId: chest.id });
      contentResults.push({ kind: 'tactical', items, deliveredNow: granted.deliveredNow, queued: granted.queued });
    } else if (c.kind === 'promotion_pack') {
      // Needs collection choice later if no collection provided; keep chest pending.
      pendingPromotionPack = { level: c.level, grantIndex: 200 + i };
      contentResults.push({ kind: 'promotion_pack', level: c.level, pendingCollectionChoice: true });
    }
  }
  details.contentResults = contentResults;
  details.caseOutcome = outcome;

  await markPromotionLegacyClaim(tx, chest, 'mystery_case');

  if (pendingPromotionPack) {
    const offer = { version: TRIUMPH_CHEST_RULES_VERSION, family: 'mystery_case', outcome, level, case: details, pendingPromotionPack };
    const updated = await setPendingChoice(tx, { chest, fromStatus: chest.status, family: 'mystery_case', now: args.now, requestKey: args.requestKey ?? null, offer, action: 'mystery_case_pending_collection' });
    return { chest: toPublicChestView(updated), state: 'pending_choice', receipt: null, pending: await pendingForChest(tx, updated) };
  }

  const receipt = buildReceipt('mystery_case', chest, 'Таинственный кейс открыт.', details);
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'mystery_case', now: args.now, requestKey: args.requestKey ?? null, receipt, action: 'complete_mystery_case' });
  return { chest: toPublicChestView(updated), state: 'completed', receipt: receiptView(updated, receipt) };
}

export async function resolveTriumphChestCaseCollectionChoice(tx: TransactionSql, args: { chestId: string; profileId: string; collection: CollectionChoice; now?: Date; requestKey?: string | null; random?: () => number; }): Promise<SelectTriumphChestResult> {
  const chest = await loadOwnedChestForMutation(tx, args.chestId, args.profileId);
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Chest state is corrupted.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }
  if (chest.status !== 'pending_choice' || chest.selected_family !== 'mystery_case') {
    throw new AppError('CONFLICT', 'This chest is not waiting for mystery-case collection choice.');
  }
  const offer = asObj(chest.offer);
  const pending = asObj(offer?.pendingPromotionPack);
  if (!pending) throw new AppError('CONFLICT', 'No pending embedded promotion pack choice for this chest.');
  const grantIndex = Number(pending.grantIndex ?? 201);
  // Stage 04.2.2: grant only (no auto-open). If chosen collection is exhausted, pickPromotionPackCollection throws CONFLICT and chest remains pending_choice.
  const pack = await grantPromotionPackToPlayer(tx, { chest, collection: args.collection, now: args.now, grantIndex, sourceLabel: 'mystery_case_promotion_pack' });
  const details = { ...(asObj(offer?.case) ?? {}), embeddedPromotionPack: pack, caseOutcome: offer?.outcome ?? null };
  const receipt = buildReceipt('mystery_case', chest, 'Mystery case completed (embedded promotion pack granted, not opened).', details);
  const updated = await finalizeChest(tx, { chest, fromStatus: chest.status, family: 'mystery_case', now: args.now, requestKey: args.requestKey ?? null, receipt, offer, action: 'complete_mystery_case_collection' });
  return { chest: toPublicChestView(updated), state: 'completed', receipt: receiptView(updated, receipt) };
}

export async function selectTriumphChestFamily(tx: TransactionSql, args: SelectTriumphChestInput): Promise<SelectTriumphChestResult> {
  assertTriumphChestConfigBase();
  assertFamily(args.family);
  const random = args.random ?? Math.random;
  const chest = await loadOwnedChestForMutation(tx, args.chestId, args.profileId);
  ensureFamilyChoiceAllowed(chest, args.family);

  // Idempotent: completed same family => return existing result.
  if (chest.status === 'completed') {
    const existing = await getOwnTriumphChestResult(tx, args.profileId, chest.id);
    if (!existing?.receipt) throw new AppError('CONFLICT', 'Chest state is corrupted.');
    return { chest: existing.chest, state: 'completed', receipt: existing.receipt };
  }

  if (args.family === 'individuality_set') {
    try {
      assertTriumphChestIndividualityCatalog();
    } catch {
      // Catalog error: close only individuality family, no chest consumption.
      throw new AppError('CONFLICT', 'Individuality reward is temporarily unavailable due to catalog configuration error.');
    }
  }

  switch (args.family) {
    case 'racer_pack': {
      const r = await completePromotionRacerPackChest(tx, { chestId: args.chestId, profileId: args.profileId, now: args.now, requestKey: args.requestKey ?? null });
      return { chest: r.chest, state: 'completed', receipt: r.receipt };
    }
    case 'promotion_pack':
      return completePromotionPack(tx, { ...args, chest, random });
    case 'tactical_set':
      return completeTacticalSet(tx, { ...args, chest, random });
    case 'scout_draft':
      return completeScoutDraftStart(tx, { ...args, chest, random });
    case 'individuality_set':
      return completeIndividualitySet(tx, { ...args, chest, random });
    case 'mystery_case':
      return completeMysteryCase(tx, { ...args, chest, random });
    default:
      throw new AppError('INVALID_INPUT', 'Семейство награды пока не поддерживается.');
  }
}

export type TriumphChestFamilyOption = {
  family: TriumphChestFamily;
  label: string;
  available: boolean;
  reasonCode: 'ok' | 'chest_not_available' | 'already_selected_other_family' | 'collection_required' | 'collection_unavailable' | 'scout_pool_insufficient' | 'promotion_right_missing' | 'individuality_catalog_complete' | 'season_missing' | 'unsupported';
  reason: string | null;
  requiresCollectionChoice: boolean;
  allowedCollections?: CollectionChoice[];
  /** Short player-facing summary (<=240 chars). No hidden outcomes/weights/IDs. */
  publicContents?: string;
  /** Structured player-facing details for "Подробнее" (stable keys, no hidden outcomes/weights/IDs). */
  publicDetails?: import('@/lib/game/triumph-chest-details').TriumphRewardPublicDetails;
};

export async function listTriumphChestFamilyOptions(tx: TransactionSql, args: { chestId: string; profileId: string }): Promise<{ chest: TriumphChestPublicView; options: TriumphChestFamilyOption[]; publicSantaBonus: PublicSantaBonus }> {
  const chest = ensureOwnedChest(await lockChestById(tx, args.chestId), args.profileId);
  // A5: do NOT apply bonus here (list/options can be prefetched). Bonus is applied only on explicit open.
  const view = toPublicChestView(chest);
  const level = chestLevel(chest);
  const options: TriumphChestFamilyOption[] = [];
  for (const family of TRIUMPH_CHEST_CONFIG.families) {
    if (chest.source_kind==='secret_wish' && family!=='scout_draft') continue;
    const base = { family, label: CHEST_FAMILY_LABEL[family], requiresCollectionChoice: family === 'promotion_pack' || family === 'scout_draft' };
    if (chest.status === 'earned' || chest.status === 'cancelled') {
      options.push({ ...base, available: false, reasonCode: 'chest_not_available', reason: 'Сундук ещё не готов к выдаче.' });
      continue;
    }
    if (chest.status === 'completed') {
      const ok = chest.selected_family === family;
      options.push({ ...base, available: ok, reasonCode: ok ? 'ok' : 'already_selected_other_family', reason: ok ? null : 'Сундук уже завершён.' });
      continue;
    }
    if (chest.status === 'pending_choice' && chest.selected_family && chest.selected_family !== family) {
      options.push({ ...base, available: false, reasonCode: 'already_selected_other_family', reason: 'Для этого сундука уже выбран другой путь награды.' });
      continue;
    }

    if (family === 'promotion_pack') {
      if (!chest.season_id) {
        options.push({ ...base, available: false, reasonCode: 'season_missing', reason: 'Не определён сезон для выдачи пака.' });
        continue;
      }
      const cfg = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].promotionPack;
      const allowed: CollectionChoice[] = [];
      for (const col of ['national', 'club'] as const) {
        const available = await countAvailableCardTemplates(tx, { profileId: chest.profile_id, seasonId: chest.season_id, collection: col });
        if (available >= cfg.cards) {
          // also ensure active pack exists
          const packId = col === 'club' ? CLUB_PACK_ID : NATIONAL_PACK_ID;
          const [pack] = await tx<{ id: string }[]>`select p.id from public.packs p join public.card_sets cs on cs.id=p.set_id where p.id=${packId} and p.is_active=true and cs.is_active=true and cs.kind=${col} limit 1`;
          if (pack) allowed.push(col);
        }
      }
      if (allowed.length === 0) {
        options.push({ ...base, available: false, reasonCode: 'collection_unavailable', reason: 'Нет доступной коллекции с достаточным числом новых карт.', allowedCollections: [] });
      } else {
        options.push({ ...base, available: true, reasonCode: 'ok', reason: null, allowedCollections: allowed, requiresCollectionChoice: true });
      }
      continue;
    }

    if (family === 'scout_draft') {
      if (chest.status === 'pending_choice' && chest.selected_family === 'scout_draft') {
        const offer = asObj(chest.offer) ?? {};
        options.push({ ...base, available: true, reasonCode: 'ok', reason: null, requiresCollectionChoice: false, allowedCollections: offer.collection ? [offer.collection as CollectionChoice] : undefined });
        continue;
      }
      if (!chest.season_id) {
        options.push({ ...base, available: false, reasonCode: 'season_missing', reason: 'Season context is required for scout draft.', requiresCollectionChoice: true });
        continue;
      }
      if (!await hasNewScoutDraftRight(tx, chest)) {
        const { message } = new AppError('DRAFT_RIGHT_UNAVAILABLE');
        options.push({ ...base, available: false, reasonCode: 'promotion_right_missing', reason: message, allowedCollections: [] });
        continue;
      }
      const cfg = TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].draft;
      const allowed: CollectionChoice[] = [];
      for (const col of ['national', 'club'] as const) {
        const availRows = await tx<{ n: number }[]>`
          select count(*)::int as n from public.cards c join public.card_sets cs on cs.id=c.set_id
           where cs.kind=${col} and cs.is_active=true
             and not exists (select 1 from public.card_instances ci where ci.owner_id=${args.profileId} and ci.season_id=${chest.season_id} and ci.card_id=c.id)`;
        const availableN = availRows[0]?.n ?? 0;
        if (availableN >= cfg.picks) allowed.push(col);
      }
      if (allowed.length === 0) {
        options.push({ ...base, available: false, reasonCode: 'scout_pool_insufficient', reason: 'Для драфта нет достаточного количества новых футболистов.', allowedCollections: [], requiresCollectionChoice: true });
      } else {
        options.push({ ...base, available: true, reasonCode: 'ok', reason: null, allowedCollections: allowed, requiresCollectionChoice: true });
      }
      continue;
    }

    if (family === 'individuality_set') {
      try {
        assertTriumphChestIndividualityCatalog();
      } catch {
        options.push({ ...base, available: false, reasonCode: 'unsupported', reason: 'Individuality reward is temporarily unavailable due to catalog configuration error.' });
        continue;
      }
      const catalog = TRIUMPH_CHEST_CONFIG.individualityCatalog as readonly CosmeticCatalogEntry[];
      const ownedRows = await tx<{ item_id: string }[]>`select item_id from public.winter_cosmetic_grants where profile_id = ${chest.profile_id}`;
      const owned = new Set(ownedRows.map(r => r.item_id));
      const available = catalog.filter(item => !owned.has(item.id));
      if (available.length === 0) {
        // Stage 04.2.2: voluntary choice blocked for any source. No compensation for voluntary choice.
        options.push({ ...base, available: false, reasonCode: 'individuality_catalog_complete', reason: 'У тебя уже есть все 24 предмета. Выбери другую награду.' });
      } else {
        options.push({ ...base, available: true, reasonCode: 'ok', reason: null });
      }
      continue;
    }

    if (family === 'mystery_case') {
      if (!chest.season_id) {
        options.push({ ...base, available: false, reasonCode: 'season_missing', reason: 'Season context is required for mystery case.' });
        continue;
      }
      if (chest.status === 'pending_choice' && chest.selected_family === 'mystery_case') {
        options.push({ ...base, available: true, reasonCode: 'ok', reason: null, requiresCollectionChoice: true });
      } else {
        options.push({ ...base, available: true, reasonCode: 'ok', reason: null });
      }
      continue;
    }

    // racer_pack, tactical_set
    if (!chest.season_id) {
      options.push({ ...base, available: false, reasonCode: 'season_missing', reason: 'Season context is required for this reward family.' });
      continue;
    }
    options.push({ ...base, available: true, reasonCode: 'ok', reason: null });
  }
  // Add player-facing reward descriptions (server truth from same rules; no hidden outcomes/weights/IDs).
  const { buildTriumphRewardSummary } = await import('@/lib/game/triumph-chest-details');
  for (const opt of options) {
    const summary = buildTriumphRewardSummary({ family: opt.family, level, allowedCollections: opt.allowedCollections });
    opt.publicContents = summary.publicContents;
    opt.publicDetails = summary.publicDetails;
  }
  return { chest: view, options, publicSantaBonus: await readBoundSantaBonus(tx, chest) };
}

export async function advanceEarnedTriumphQueueForProfile(tx: TransactionSql, args: {
  profileId: string; now?: Date; random?: () => number; requestKey?: string | null;
}): Promise<{ madeAvailable: string[]; blocked: string[] }> {
  assertTriumphChestConfigBase();
  const now = args.now ?? new Date();
  const random = args.random ?? Math.random;
  await tx`select id from public.profiles where id = ${args.profileId} for update`;

  const rows = await tx<TriumphChestRow[]>`
    select * from public.triumph_chests
     where profile_id = ${args.profileId}
       and source_kind in ('achievement_threshold', 'manual_test')
       and status in ('earned', 'available', 'pending_choice', 'completed')
     order by earned_at asc, id asc
     for update
  `;
  const earned = rows.filter((r) => r.status === 'earned');
  if (earned.length === 0) return { madeAvailable: [], blocked: [] };

  const existingGlobalAvailability = rows.filter((r) => r.status !== 'earned' && r.available_at).map((r) => new Date(r.available_at as string | Date));
  const existingDirectionAvailability: Record<string, Date | null> = {};
  for (const r of rows) {
    if (!r.direction || !r.available_at) continue;
    const d = new Date(r.available_at as string | Date);
    const prev = existingDirectionAvailability[r.direction];
    if (!prev || d > prev) existingDirectionAvailability[r.direction] = d;
  }

  const plan = planExtraChestAvailability({
    rights: earned.map((r) => ({ key: r.id, direction: r.direction ?? `manual:${r.id}`, baseLevel: (r.level_earned as TriumphChestLevel), earnedAt: new Date(r.earned_at as string | Date), priority: 0 })),
    now,
    existingDirectionAvailability,
    existingGlobalAvailability,
  });

  const madeAvailable: string[] = [];
  const blocked = new Set<string>([...plan.blockedByDirectionCooldown, ...plan.blockedByGlobalWindow]);
  for (const item of plan.available) {
    const row = earned.find((r) => r.id === item.key);
    if (!row) continue;
    const finalLevel = rollExtraChestFinalLevel((row.level_earned as TriumphChestLevel), random);
    const at = item.availableAt.toISOString();
    const updated = await tx<TriumphChestRow[]>`
      update public.triumph_chests
         set status = 'available', level_final = ${finalLevel}, available_at = ${at}::timestamptz, updated_at = ${at}::timestamptz
       where id = ${row.id} and status = 'earned'
       returning *`;
    const chest = updated[0];
    if (!chest) continue;
    await insertTransition(tx, { chestId: chest.id, profileId: chest.profile_id, fromStatus: 'earned', toStatus: 'available', action: 'make_available_queue', actorKind: 'system', requestKey: args.requestKey ?? null, payload: { levelEarned: row.level_earned, levelFinal: finalLevel, direction: row.direction, availableAt: at, rulesVersion: TRIUMPH_CHEST_RULES_VERSION } });
    madeAvailable.push(chest.id);
    blocked.delete(chest.id);
  }
  return { madeAvailable, blocked: [...blocked] };
}

function safePastGameDateBeforeNow(now: Date): string {
  // Project game day: 09:00:00 MSK (D) .. 08:59:59.999 MSK (D+1) = gameDate D.
  // A day is safely past only when current project game date is strictly after it.
  return gameDateOf(now);
}

export async function advanceDueTriumphChestQueues(sql: Sql, args?: { now?: Date; limitProfiles?: number; random?: () => number; profileId?: string }) {
  // Callable server-side operation. Safe to run repeatedly; advances only already-earned rights.
  // Stage 04.3.2: also used by periodic cron maintenance (no F5/snapshot/player action required).
  if ((process.env.WINTER_TRIUMPH_CHESTS_ENABLED ?? '').toLowerCase() !== 'true') {
    return { enabled: false, scanned: 0, profiles: 0, madeAvailable: 0, finalizedAwards: 0, ingestRecovery: null };
  }
  assertTriumphChestConfigBase();
  const now = args?.now ?? new Date();
  const limit = Math.max(1, Math.min(args?.limitProfiles ?? 200, 1000));
  const onlyProfileId = args?.profileId ?? null;

  // Stage 04.3.3: recover missed triumph ingest for resolved matchdays (RPC committed, ingest failed/missed).
  // Runs before day finalization and queue F. Bounded, idempotent, no player-history scan.
  let ingestRecovery: Record<string, unknown> | null = null;
  try {
    const { recoverPendingTriumphMatchdayIngests } = await import('@/lib/repo/triumph-achievements');
    ingestRecovery = await recoverPendingTriumphMatchdayIngests(sql, { limit: 50, now }) as unknown as Record<string, unknown>;
  } catch (e) {
    ingestRecovery = { ok: false, error: e instanceof Error ? e.message : String(e) };
    // best-effort; continue to finalization/queue so independent progress is not blocked globally
  }

  // 04.3.1/04.3.2: finalize pending day-award candidates for past game dates (even without next player event).
  // 04.3.3: use project game calendar (Europe/Moscow, 09:00 MSK boundary) - do not finalize active day.
  // 04.3.3 guard inside finalization blocks matchday-driven directions while source ingest job is pending.
  const beforeGameDate = safePastGameDateBeforeNow(now);
  let finalizedAwards = 0;
  try {
    const { finalizePendingTriumphAchievementDayAwards } = await import('@/lib/repo/triumph-achievements');
    const pendingProfiles = onlyProfileId
      ? [{ profile_id: onlyProfileId }]
      : await sql<{ profile_id: string }[]>`
          select distinct profile_id
            from public.triumph_achievement_day_awards
           where finalized_at is null
             and game_date < ${beforeGameDate}::date
           order by profile_id asc
           limit ${limit}
        `;
    for (const row of pendingProfiles) {
      const r = await sql.begin((tx) => finalizePendingTriumphAchievementDayAwards(tx, { profileId: row.profile_id, beforeGameDate, now }));
      finalizedAwards += r.finalized;
    }
  } catch {
    // best-effort; do not block queue advancement
  }

  const rows = onlyProfileId
    ? [{ profile_id: onlyProfileId }]
    : await sql<{ profile_id: string }[]>`
        select distinct profile_id
          from public.triumph_chests
         where source_kind in ('achievement_threshold', 'manual_test')
           and status = 'earned'
         order by profile_id asc
         limit ${limit}
      `;
  let profiles = 0;
  let madeAvailable = 0;
  for (const row of rows) {
    const res = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: row.profile_id, now, random: args?.random }));
    profiles += 1;
    madeAvailable += res.madeAvailable.length;
  }
  return { enabled: true, scanned: rows.length, profiles, madeAvailable, finalizedAwards, beforeGameDate, ingestRecovery };
}
