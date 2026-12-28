import type { Sql, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import {
  isWinterEquipmentId,
  winterEquipmentSlot,
  type WinterEquipmentId,
  type WinterEquipmentIntent,
  type WinterEquipmentSnapshot,
  type WinterEquipmentSlots,
} from '@/lib/game/winter-equipment-contract';
import { readWinterMapLoadout, type WinterMapCosmeticLoadout } from '@/lib/game/winter-cosmetics-map';
import {
  WINTER_ORDINARY_COSMETIC_CATALOG,
  assertWinterOrdinaryCosmeticCatalog,
  type WinterCosmeticRarity,
  type WinterOrdinaryCosmeticEntry,
} from '@/lib/game/winter-cosmetic-catalog';
import { DICE_SIDES, type DiceTier } from '@/lib/game/dice';
import { TRIUMPH_CHEST_CONFIG } from '@/lib/game/triumph-chests';

type LoadoutRow = {
  revision: number | string;
  token_item_id: string | null;
  dice_item_id: string | null;
  trail_item_id: string | null;
  aura_item_id: string | null;
};

const ORDINARY_ITEM_IDS = new Set<WinterEquipmentId>([
  'token-01', 'token-02', 'token-03', 'token-04', 'token-05', 'token-06',
  'dice-absolute-zero', 'dice-magma', 'dice-emperor', 'dice-matrix', 'dice-christmas', 'dice-singularity',
  'trail-01', 'trail-02', 'trail-03', 'trail-04', 'trail-05', 'trail-06',
  'aura-01', 'aura-02', 'aura-03', 'aura-04', 'aura-05', 'aura-06',
]);

export type WinterCosmeticGrantSource = {
  kind: 'promotion_reward' | 'santa_gift_bonus' | 'test_fixture' | 'secret_wish';
  id: string;
};

function asRevision(value: number | string): string {
  return String(value);
}

function asItemId(value: unknown): WinterEquipmentId | null {
  return isWinterEquipmentId(value) ? value : null;
}

function readLoadoutSlots(row: LoadoutRow | undefined): WinterEquipmentSlots {
  return {
    token: asItemId(row?.token_item_id ?? null) ?? undefined,
    dice: asItemId(row?.dice_item_id ?? null) ?? undefined,
    trail: asItemId(row?.trail_item_id ?? null) ?? undefined,
    aura: asItemId(row?.aura_item_id ?? null) ?? undefined,
  };
}

async function lockProfile(tx: TransactionSql, profileId: string) {
  const [profile] = await tx<[{ id: string; role: string }?]>`
    select id, role from profiles where id = ${profileId} for update
  `;
  if (!profile || profile.role === 'spectator') throw new AppError('FORBIDDEN');
  return profile;
}

async function loadExclusiveGrant(tx: Sql | TransactionSql, profileId: string) {
  const [row] = await tx<{ grant_id: string }[]>`
    select id as grant_id
      from achievement_grants
     where profile_id = ${profileId} and achievement_id = ${SECRET_HUNTER_ID}
       and season_id is null and tier = 'diamond' and reward_kind = 'cosmetic'
       and reward_status = 'issued'
     limit 1
  `;
  return row ?? null;
}

async function ensureLoadoutRow(tx: TransactionSql, profileId: string) {
  await tx`
    insert into winter_cosmetic_loadout (profile_id)
    values (${profileId})
    on conflict (profile_id) do nothing
  `;
}

async function loadLoadoutRow(tx: Sql | TransactionSql, profileId: string) {
  const [row] = await tx<LoadoutRow[]>`
    select revision, token_item_id, dice_item_id, trail_item_id, aura_item_id
      from winter_cosmetic_loadout
     where profile_id = ${profileId}
  `;
  return row;
}

async function syncExclusiveAuraMirror(tx: TransactionSql, profileId: string, grantId: string | null, equipped: boolean) {
  if (!grantId) {
    await tx`delete from winter_aura_equipment where profile_id = ${profileId}`;
    return;
  }
  if (equipped) {
    await tx`
      insert into winter_aura_equipment (profile_id, grant_id)
      values (${profileId}, ${grantId})
      on conflict (profile_id) do update set grant_id = excluded.grant_id
    `;
  } else {
    await tx`delete from winter_aura_equipment where profile_id = ${profileId}`;
  }
}

export async function loadWinterCosmeticSnapshot(sql: Sql | TransactionSql, profileId: string): Promise<WinterEquipmentSnapshot> {
  const [ordinaryRows, exclusiveGrant, loadout] = await Promise.all([
    sql<{ item_id: string }[]>`
      select item_id from winter_cosmetic_grants
       where profile_id = ${profileId}
       order by granted_at asc, item_id asc
    `,
    loadExclusiveGrant(sql, profileId),
    loadLoadoutRow(sql, profileId),
  ]);

  const ownedIds: WinterEquipmentId[] = [];
  for (const row of ordinaryRows) {
    const id = asItemId(row.item_id);
    if (id && ORDINARY_ITEM_IDS.has(id)) ownedIds.push(id);
  }
  if (exclusiveGrant) ownedIds.push('christmas-thief');

  const active = readLoadoutSlots(loadout);
  const filteredActive: Partial<Record<'token' | 'dice' | 'trail' | 'aura', WinterEquipmentId>> = {};
  for (const slot of ['token', 'dice', 'trail', 'aura'] as const) {
    const id = active[slot];
    if (!id) continue;
    if (!ownedIds.includes(id)) continue;
    if (winterEquipmentSlot(id) !== slot) continue;
    // Exclusive aura must still be backed by issued grant (already checked by ownedIds).
    filteredActive[slot] = id;
  }

  return {
    revision: asRevision(loadout?.revision ?? 1),
    ownedIds,
    active: filteredActive,
  };
}

export async function loadWinterPublicCosmeticsForSeason(sql: Sql, seasonId: string): Promise<Map<string, WinterMapCosmeticLoadout>> {
  const rows = await sql<{
    profile_id: string;
    token_item_id: string | null;
    dice_item_id: string | null;
    trail_item_id: string | null;
    aura_item_id: string | null;
  }[]>`
    select l.profile_id, l.token_item_id, l.dice_item_id, l.trail_item_id, l.aura_item_id
      from winter_cosmetic_loadout l
      join season_players p on p.profile_id = l.profile_id and p.season_id = ${seasonId}
     where p.is_active
  `;
  const map = new Map<string, WinterMapCosmeticLoadout>();
  for (const row of rows) {
    const aura = asItemId(row.aura_item_id);
    map.set(row.profile_id, readWinterMapLoadout({
      token: row.token_item_id?.slice(-2),
      dice: row.dice_item_id ? ({
        'dice-absolute-zero': '01',
        'dice-magma': '02',
        'dice-emperor': '03',
        'dice-matrix': '04',
        'dice-christmas': '05',
        'dice-singularity': '06',
      } as Record<string, string>)[row.dice_item_id] : undefined,
      trail: row.trail_item_id?.slice(-2),
      aura: aura && aura !== 'christmas-thief' ? row.aura_item_id?.slice(-2) : undefined,
    }));
  }
  return map;
}

export async function grantWinterCosmeticItem(
  tx: TransactionSql,
  profileId: string,
  itemId: WinterEquipmentId,
  source: WinterCosmeticGrantSource,
): Promise<{ granted: boolean; itemId: WinterEquipmentId; profileId: string; source: WinterCosmeticGrantSource }> {
  if (!ORDINARY_ITEM_IDS.has(itemId)) throw new AppError('INVALID_INPUT', 'Обычный предмет не найден.');
  if (itemId === 'christmas-thief') throw new AppError('FORBIDDEN', 'Эксклюзивная награда не выдаётся обычным путём.');
  const slot = winterEquipmentSlot(itemId);
  const sourceId = source.id.trim();
  if (!sourceId || sourceId.length > 200) throw new AppError('INVALID_INPUT', 'Источник выдачи недействителен.');
  if (source.kind !== 'promotion_reward' && source.kind !== 'santa_gift_bonus' && source.kind !== 'test_fixture' && source.kind !== 'secret_wish') {
    throw new AppError('INVALID_INPUT', 'Unsupported cosmetic grant source kind.');
  }
  if (source.kind === 'test_fixture' && process.env.NODE_ENV !== 'test' && process.env.VITEST !== 'true') {
    throw new AppError('FORBIDDEN', 'Test fixture cosmetic grants are allowed only in test runtime.');
  }

  await lockProfile(tx, profileId);
  const rows = await tx<{ id: string }[]>`
    insert into winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id)
    values (${profileId}, ${itemId}, ${slot}, ${source.kind}, ${sourceId})
    on conflict (profile_id, item_id) do nothing
    returning id
  `;
  // Idempotent on same (source,profile,item) too because of unique index.
  // If conflict happened due to same owner+item with different source, it's still "already owned" (no dup).
  return { granted: rows.length > 0, itemId, profileId, source: { kind: source.kind, id: sourceId } };
}

function assertIntentShape(intent: WinterEquipmentIntent) {
  if (!isWinterEquipmentId(intent.itemId)) throw new AppError('INVALID_INPUT', 'Предмет не найден.');
  if (winterEquipmentSlot(intent.itemId) !== intent.slot) throw new AppError('INVALID_INPUT', 'Слот предмета не совпадает.');
  if (intent.op !== 'equip' && intent.op !== 'unequip') throw new AppError('INVALID_INPUT', 'Недопустимая операция.');
  if (typeof intent.revision !== 'string' || !intent.revision.trim() || intent.revision.length > 128) {
    throw new AppError('INVALID_INPUT', 'Состояние экипировки устарело.');
  }
}

async function readOwnedOrdinarySet(tx: TransactionSql, profileId: string) {
  const rows = await tx<{ item_id: string }[]>`
    select item_id from winter_cosmetic_grants where profile_id = ${profileId}
  `;
  const owned = new Set<WinterEquipmentId>();
  for (const row of rows) {
    const id = asItemId(row.item_id);
    if (id && ORDINARY_ITEM_IDS.has(id)) owned.add(id);
  }
  return owned;
}

export async function applyWinterEquipmentIntent(
  tx: TransactionSql,
  profileId: string,
  intent: WinterEquipmentIntent,
): Promise<WinterEquipmentSnapshot> {
  assertIntentShape(intent);
  await lockProfile(tx, profileId);
  await ensureLoadoutRow(tx, profileId);

  const [loadout] = await tx<LoadoutRow[]>`
    select revision, token_item_id, dice_item_id, trail_item_id, aura_item_id
      from winter_cosmetic_loadout
     where profile_id = ${profileId}
     for update
  `;
  if (!loadout) throw new AppError('CONFLICT_RETRY');

  const currentRevision = asRevision(loadout.revision);
  if (intent.revision !== currentRevision) {
    throw new AppError('CONFLICT_RETRY', 'Состояние экипировки изменилось. Обновите страницу и попробуйте снова.');
  }

  const exclusiveGrant = await loadExclusiveGrant(tx, profileId);
  const ownedOrdinary = await readOwnedOrdinarySet(tx, profileId);

  const ownsItem = intent.itemId === 'christmas-thief'
    ? Boolean(exclusiveGrant)
    : ownedOrdinary.has(intent.itemId);

  if (intent.op === 'equip' && !ownsItem) {
    throw new AppError('FORBIDDEN', 'Предмет не получен.');
  }

  const currentSlots = readLoadoutSlots(loadout);
  const currentInSlot = currentSlots[intent.slot] ?? null;

  if (intent.op === 'equip') {
    // Idempotent same-request: if already equipped, return current snapshot.
    if (currentInSlot === intent.itemId) {
      return loadWinterCosmeticSnapshot(tx, profileId);
    }
    // Slot must accept the item type (already checked) and item must be owned.
  } else {
    // unequip: only if this exact item is active
    if (currentInSlot !== intent.itemId) {
      // Idempotent: if already unequipped / different state, treat as conflict-safe no-op? No.
      // Stale/invalid unequip should be rejected to avoid accidental removal.
      throw new AppError('CONFLICT_RETRY', 'Этот предмет сейчас не экипирован.');
    }
  }

  const nextToken = intent.slot === 'token' ? (intent.op === 'equip' ? intent.itemId : null) : (loadout.token_item_id);
  const nextDice = intent.slot === 'dice' ? (intent.op === 'equip' ? intent.itemId : null) : (loadout.dice_item_id);
  const nextTrail = intent.slot === 'trail' ? (intent.op === 'equip' ? intent.itemId : null) : (loadout.trail_item_id);
  const nextAura = intent.slot === 'aura' ? (intent.op === 'equip' ? intent.itemId : null) : (loadout.aura_item_id);

  // Validate next aura is consistent.
  if (nextAura === 'christmas-thief' && !exclusiveGrant) {
    throw new AppError('FORBIDDEN', 'Эксклюзивная аура не открыта.');
  }
  if (nextAura && nextAura !== 'christmas-thief' && !ownedOrdinary.has(nextAura as WinterEquipmentId)) {
    throw new AppError('FORBIDDEN', 'Предмет не получен.');
  }

  const updated = await tx<{ revision: number | string }[]>`
    update winter_cosmetic_loadout
       set token_item_id = ${nextToken},
           dice_item_id = ${nextDice},
           trail_item_id = ${nextTrail},
           aura_item_id = ${nextAura},
           revision = revision + 1,
           updated_at = now()
     where profile_id = ${profileId} and revision = ${loadout.revision}
     returning revision
  `;
  if (updated.length === 0) {
    throw new AppError('CONFLICT_RETRY', 'Состояние экипировки изменилось. Обновите страницу и попробуйте снова.');
  }

  // Keep exclusive aura mirror in sync (separate existing path compatibility).
  const auraEquippedExclusive = nextAura === 'christmas-thief';
  await syncExclusiveAuraMirror(tx, profileId, exclusiveGrant?.grant_id ?? null, auraEquippedExclusive);

  return loadWinterCosmeticSnapshot(tx, profileId);
}

export async function equipChristmasThiefAuraCompat(tx: TransactionSql, profileId: string, equipped: boolean) {
  // Legacy adapter: preserve old action behavior but enforce one-aura invariant and sync unified loadout.
  await lockProfile(tx, profileId);
  await ensureLoadoutRow(tx, profileId);
  const [loadout] = await tx<LoadoutRow[]>`
    select revision, token_item_id, dice_item_id, trail_item_id, aura_item_id
      from winter_cosmetic_loadout
     where profile_id = ${profileId}
     for update
  `;
  if (!loadout) throw new AppError('CONFLICT_RETRY');
  const exclusiveGrant = await loadExclusiveGrant(tx, profileId);
  if (!exclusiveGrant) throw new AppError('NOT_FOUND', 'Аура открывается за восемь побед.');

  const nextAura = equipped ? 'christmas-thief' : (loadout.aura_item_id === 'christmas-thief' ? null : loadout.aura_item_id);
  // If equipping exclusive, it atomically replaces any ordinary aura. If unequipping, only remove if it was exclusive.
  await tx`
    update winter_cosmetic_loadout
       set aura_item_id = ${nextAura},
           revision = revision + 1,
           updated_at = now()
     where profile_id = ${profileId} and revision = ${loadout.revision}
  `;
  await syncExclusiveAuraMirror(tx, profileId, exclusiveGrant.grant_id, equipped);
}


export type MandatoryCosmeticBonusSource = {
  kind: 'santa_gift_bonus' | 'test_fixture';
  id: string;
};

export type MandatoryCosmeticBonusSelectionPolicy =
  | { kind: 'explicit_rarity_weights'; rarityWeightsBp: Record<WinterCosmeticRarity, number> }
  | { kind: 'test_uniform' };

/** Canonical Santa Gift (NY2027) mandatory bonus policy: Individuality Set level II (Master). */
export function santaGiftMandatoryBonusLevel2Policy(): MandatoryCosmeticBonusSelectionPolicy {
  const weights = TRIUMPH_CHEST_CONFIG.divisions.master.individualityWeightsBp;
  return {
    kind: 'explicit_rarity_weights',
    rarityWeightsBp: {
      rare: weights.rare,
      epic: weights.epic,
      legendary: weights.legendary,
      mythic: weights.mythic,
    },
  };
}

export function resolveMandatoryCosmeticBonusPolicy(
  source: MandatoryCosmeticBonusSource,
  selectionPolicy?: MandatoryCosmeticBonusSelectionPolicy,
): MandatoryCosmeticBonusSelectionPolicy {
  if (selectionPolicy?.kind === 'test_uniform' && source.kind === 'santa_gift_bonus') {
    throw new AppError('INVALID_INPUT', 'Test uniform policy is not allowed for santa_gift_bonus.');
  }
  return selectionPolicy ?? (source.kind === 'santa_gift_bonus'
    ? santaGiftMandatoryBonusLevel2Policy()
    : { kind: 'test_uniform' as const });
}

export type MandatoryCosmeticBonusReceipt = {
  profileId: string;
  source: MandatoryCosmeticBonusSource;
  seasonId: string | null;
  outcomeKind: 'cosmetic_item' | 'gold_die';
  cosmeticItemId: WinterEquipmentId | null;
  diceTier: DiceTier | null;
  diceCount: number | null;
  createdAt: string;
  idempotent: boolean;
};

function isTestRuntime() {
  return process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';
}

function normalizeRarityWeights<T extends string>(weights: Record<T, number>, available: Set<T>): Record<T, number> {
  const out = {} as Record<T, number>;
  let sum = 0;
  for (const [k, v] of Object.entries(weights) as [T, number][]) {
    const w = available.has(k) ? Math.max(0, v) : 0;
    out[k] = w;
    sum += w;
  }
  if (sum <= 0) {
    const avail = [...available];
    const even = avail.length > 0 ? Math.floor(10000 / avail.length) : 0;
    for (const k of Object.keys(weights) as T[]) out[k] = 0;
    for (let i = 0; i < avail.length; i++) out[avail[i]!] = even + (i === 0 ? 10000 - even * avail.length : 0);
    return out;
  }
  let acc = 0;
  const keys = Object.keys(weights) as T[];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!;
    if (i === keys.length - 1) out[k] = Math.max(0, 10000 - acc);
    else { out[k] = Math.round((out[k] / sum) * 10000); acc += out[k]; }
  }
  return out;
}

function rollWeighted<T extends string>(weights: Record<T, number>, random: () => number): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((n, [, w]) => n + Math.max(0, w), 0);
  if (total <= 0) throw new AppError('CONFLICT', 'Invalid cosmetic bonus weights.');
  const roll = Math.floor(random() * total);
  let acc = 0;
  for (const [key, weight] of entries) {
    acc += Math.max(0, weight);
    if (roll < acc) return key;
  }
  return entries[entries.length - 1]![0];
}

function pickRandom<T>(items: readonly T[], random: () => number): T {
  if (items.length === 0) throw new AppError('CONFLICT', 'No cosmetic items available.');
  return items[Math.floor(random() * items.length)]!;
}

/** Deterministic selector for mandatory cosmetic bonus (<24 owned). */
export function pickMandatoryCosmeticBonusItem(args: {
  available: readonly WinterOrdinaryCosmeticEntry[];
  policy: MandatoryCosmeticBonusSelectionPolicy;
  random: () => number;
}): WinterOrdinaryCosmeticEntry {
  if (args.available.length === 0) {
    throw new AppError('CONFLICT', 'No available cosmetic items for mandatory bonus.');
  }
  const presentRarities = new Set(args.available.map((a) => a.rarity));
  const baseWeights: Record<WinterCosmeticRarity, number> = args.policy.kind === 'test_uniform'
    ? { rare: 2500, epic: 2500, legendary: 2500, mythic: 2500 }
    : args.policy.rarityWeightsBp;
  const effective = normalizeRarityWeights(baseWeights as Record<string, number>, presentRarities as Set<string>) as Record<string, number>;
  const rarity = rollWeighted(effective, args.random) as WinterCosmeticRarity;
  const pool = args.available.filter((a) => a.rarity === rarity);
  if (pool.length === 0) {
    throw new AppError('CONFLICT', 'Selected rarity has no available cosmetic items.');
  }
  return pickRandom(pool, args.random) as WinterOrdinaryCosmeticEntry;
}

export async function readMandatoryBonusReceipt(tx: Sql | TransactionSql, profileId: string, source: MandatoryCosmeticBonusSource): Promise<MandatoryCosmeticBonusReceipt | null> {
  const [row] = await tx<{
    profile_id: string; source_kind: string; source_id: string; season_id: string | null;
    outcome_kind: 'cosmetic_item' | 'gold_die'; cosmetic_item_id: string | null; dice_tier: string | null; dice_count: number | null; created_at: Date | string;
  }[]>`
    select profile_id, source_kind, source_id, season_id, outcome_kind, cosmetic_item_id, dice_tier, dice_count, created_at
      from public.winter_mandatory_cosmetic_bonus_receipts
     where profile_id = ${profileId} and source_kind = ${source.kind} and source_id = ${source.id}
     limit 1
  `;
  if (!row) return null;
  return {
    profileId: row.profile_id,
    source: { kind: row.source_kind as MandatoryCosmeticBonusSource['kind'], id: row.source_id },
    seasonId: row.season_id ?? null,
    outcomeKind: row.outcome_kind,
    cosmeticItemId: (row.cosmetic_item_id as WinterEquipmentId | null) ?? null,
    diceTier: (row.dice_tier as DiceTier | null) ?? null,
    diceCount: row.dice_count ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    idempotent: true,
  };
}

/**
 * Internal trusted operation only. No public action.
 * Mandatory cosmetic bonus (e.g. Santa Gift): grants one ordinary cosmetic if any is missing,
 * otherwise grants exactly 1 gold die to a confirmed season. Idempotent by (profile,source_kind,source_id).
 */
export async function grantMandatoryCosmeticBonus(tx: TransactionSql, args: {
  profileId: string;
  source: MandatoryCosmeticBonusSource;
  seasonId?: string | null;
  now?: Date;
  random?: () => number;
  selectionPolicy?: MandatoryCosmeticBonusSelectionPolicy;
}): Promise<MandatoryCosmeticBonusReceipt> {
  const sourceId = args.source.id.trim();
  if (!sourceId || sourceId.length > 200) throw new AppError('INVALID_INPUT', 'Invalid bonus source id.');
  if (args.source.kind !== 'santa_gift_bonus' && args.source.kind !== 'test_fixture') {
    throw new AppError('INVALID_INPUT', 'Unsupported mandatory cosmetic bonus source kind.');
  }
  if (args.source.kind === 'test_fixture' && !isTestRuntime()) {
    throw new AppError('FORBIDDEN', 'Test fixture bonus source is allowed only in test runtime.');
  }
  const source: MandatoryCosmeticBonusSource = { kind: args.source.kind, id: sourceId };

  await lockProfile(tx, args.profileId);
  const existing = await readMandatoryBonusReceipt(tx, args.profileId, source);
  if (existing) return existing;

  // Catalog must be valid; if broken, do not consume right / do not create receipt.
  try {
    assertWinterOrdinaryCosmeticCatalog(WINTER_ORDINARY_COSMETIC_CATALOG);
  } catch {
    throw new AppError('CONFLICT', 'Mandatory cosmetic bonus is unavailable due to catalog configuration error.');
  }

  const ownedRows = await tx<{ item_id: string }[]>`
    select item_id from public.winter_cosmetic_grants where profile_id = ${args.profileId}
  `;
  const owned = new Set(ownedRows.map((r) => r.item_id));
  const available = WINTER_ORDINARY_COSMETIC_CATALOG.filter((item) => !owned.has(item.id));

  const now = (args.now ?? new Date()).toISOString();

  if (available.length === 0) {
    // 24/24: exactly 1 gold die to a confirmed season. No arbitrary season.
    const seasonId = (args.seasonId ?? '').trim();
    if (!seasonId) {
      throw new AppError('CONFLICT', 'Confirmed season is required for 24/24 mandatory bonus gold-die compensation.');
    }
    // lock/confirm season context exists (avoid arbitrary/fake season)
    const [season] = await tx<{ id: string }[]>`select id from public.seasons where id = ${seasonId} limit 1 for share`;
    if (!season) {
      throw new AppError('CONFLICT', 'Confirmed season was not found for 24/24 mandatory bonus gold-die compensation.');
    }
    // Insert receipt first (idempotency key), then side effect.
    const rows = await tx<{ profile_id: string; source_kind: string; source_id: string; season_id: string | null; outcome_kind: 'cosmetic_item' | 'gold_die'; cosmetic_item_id: string | null; dice_tier: string | null; dice_count: number | null; created_at: Date | string }[]>`
      insert into public.winter_mandatory_cosmetic_bonus_receipts
        (profile_id, source_kind, source_id, season_id, outcome_kind, cosmetic_item_id, dice_tier, dice_count, created_at)
      values (${args.profileId}, ${source.kind}, ${source.id}, ${seasonId}, 'gold_die', null, 'gold', 1, ${now}::timestamptz)
      on conflict (profile_id, source_kind, source_id) do nothing
      returning profile_id, source_kind, source_id, season_id, outcome_kind, cosmetic_item_id, dice_tier, dice_count, created_at
    `;
    if (rows.length === 0) {
      const raced = await readMandatoryBonusReceipt(tx, args.profileId, source);
      if (!raced) throw new AppError('CONFLICT_RETRY');
      return raced;
    }
    await tx`
      insert into public.dice (season_id, profile_id, tier, sides, source)
      values (${seasonId}, ${args.profileId}, 'gold', ${DICE_SIDES.gold}, 'event')
    `;
    const row = rows[0]!;
    return {
      profileId: row.profile_id,
      source: { kind: row.source_kind as MandatoryCosmeticBonusSource['kind'], id: row.source_id },
      seasonId: row.season_id ?? null,
      outcomeKind: row.outcome_kind,
      cosmeticItemId: null,
      diceTier: (row.dice_tier as DiceTier | null) ?? null,
      diceCount: row.dice_count ?? null,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
      idempotent: false,
    };
  }

  // <24: mandatory cosmetic item.
  // A1/04.5.3: santa_gift_bonus uses canonical Individuality Set level II (Master) weights.
  // No uniform-all-catalog fallback and no test policy in the real Santa path.
  if (args.source.kind === 'test_fixture' && !isTestRuntime()) {
    throw new AppError('FORBIDDEN', 'Test fixture bonus source is allowed only in test runtime.');
  }
  const policy = resolveMandatoryCosmeticBonusPolicy(source, args.selectionPolicy);

  const random = args.random ?? Math.random;
  const picked = pickMandatoryCosmeticBonusItem({ available, policy, random });

  // Insert receipt first to own the idempotency key, then grant item.
  const receiptRows = await tx<{ profile_id: string; source_kind: string; source_id: string; season_id: string | null; outcome_kind: 'cosmetic_item' | 'gold_die'; cosmetic_item_id: string | null; dice_tier: string | null; dice_count: number | null; created_at: Date | string }[]>`
    insert into public.winter_mandatory_cosmetic_bonus_receipts
      (profile_id, source_kind, source_id, season_id, outcome_kind, cosmetic_item_id, dice_tier, dice_count, created_at)
    values (${args.profileId}, ${source.kind}, ${source.id}, ${args.seasonId ?? null}, 'cosmetic_item', ${picked.id}, null, null, ${now}::timestamptz)
    on conflict (profile_id, source_kind, source_id) do nothing
    returning profile_id, source_kind, source_id, season_id, outcome_kind, cosmetic_item_id, dice_tier, dice_count, created_at
  `;
  if (receiptRows.length === 0) {
    const raced = await readMandatoryBonusReceipt(tx, args.profileId, source);
    if (!raced) throw new AppError('CONFLICT_RETRY');
    return raced;
  }

  const granted = await grantWinterCosmeticItem(tx, args.profileId, picked.id, { kind: source.kind === 'santa_gift_bonus' ? 'santa_gift_bonus' : 'test_fixture', id: source.id });
  if (!granted.granted) {
    // Item already owned by a concurrent path (e.g. voluntary chest). Do not consume/lock this bonus receipt incorrectly.
    await tx`
      delete from public.winter_mandatory_cosmetic_bonus_receipts
       where profile_id = ${args.profileId} and source_kind = ${source.kind} and source_id = ${source.id} and outcome_kind = 'cosmetic_item' and cosmetic_item_id = ${picked.id}
    `;
    throw new AppError('CONFLICT_RETRY', 'Selected mandatory bonus cosmetic item was already owned; retry bonus resolution.');
  }

  const row = receiptRows[0]!;
  return {
    profileId: row.profile_id,
    source: { kind: row.source_kind as MandatoryCosmeticBonusSource['kind'], id: row.source_id },
    seasonId: row.season_id ?? null,
    outcomeKind: row.outcome_kind,
    cosmeticItemId: (row.cosmetic_item_id as WinterEquipmentId | null) ?? null,
    diceTier: null,
    diceCount: null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    idempotent: false,
  };
}
