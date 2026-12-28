import type { DiceTier } from './dice';
import { DICE_SIDES } from './dice';
import { LARGE_SEASON_ROUTE } from './season-route';
import { PROMOTION_REWARD_RULES } from './winter-promotion-rules';
import type { TacticalItem } from './tactical-inventory';
import { TACTICAL_ITEM_IDS } from './tactical-inventory';
import { WINTER_EQUIPMENT_IDS, type WinterEquipmentId, winterEquipmentSlot } from './winter-equipment-contract';
import {
  WINTER_COSMETIC_CATALOG_VERSION,
  WINTER_ORDINARY_COSMETIC_CATALOG,
  assertWinterOrdinaryCosmeticCatalog,
  validateWinterOrdinaryCosmeticCatalog,
  type WinterOrdinaryCosmeticEntry,
  type WinterCosmeticRarity,
} from './winter-cosmetic-catalog';

export const TRIUMPH_CHEST_RULES_VERSION = 'triumph-chests-v1' as const;

export type TriumphChestLevel = 1 | 2 | 3 | 4;
export type TriumphChestFamily =
  | 'promotion_pack'
  | 'tactical_set'
  | 'scout_draft'
  | 'mystery_case'
  | 'individuality_set'
  | 'racer_pack';

export type TriumphChestStatus = 'earned' | 'available' | 'pending_choice' | 'completed' | 'cancelled';
export type TriumphChestSourceKind = 'promotion' | 'achievement_threshold' | 'manual_test' | 'santa_gift' | 'secret_wish';

export const TRIUMPH_CHEST_FAMILIES: readonly TriumphChestFamily[] = [
  'promotion_pack',
  'tactical_set',
  'scout_draft',
  'mystery_case',
  'individuality_set',
  'racer_pack',
] as const;

export const PROMOTION_CHEST_LEVEL_BY_CHAPTER: Readonly<Record<number, TriumphChestLevel>> = {
  2: 1, // 81 -> I
  3: 2, // 161 -> II
  4: 3, // 241 -> III
  5: 4, // 321 -> IV
};

export type PromotionDivision = 'professional' | 'master' | 'elite' | 'legend';
export type CardRarity = 'common' | 'rare' | 'epic' | 'legend';
export type CosmeticRarity = WinterCosmeticRarity;
export type CaseOutcome = 'unlucky' | 'lucky' | 'big_win' | 'jackpot';
export type CollectionChoice = 'national' | 'club';

export const CHEST_LEVEL_LABEL: Record<TriumphChestLevel, string> = {
  1: 'I Профессионал',
  2: 'II Мастер',
  3: 'III Элита',
  4: 'IV Легенда',
};

export const CHEST_FAMILY_LABEL: Record<TriumphChestFamily, string> = {
  promotion_pack: 'Пак повышения',
  tactical_set: 'Тактический набор',
  scout_draft: 'Скаутский набор',
  mystery_case: 'Таинственный кейс',
  individuality_set: 'Набор индивидуальности',
  racer_pack: 'Набор гонщика',
};

export type CosmeticCatalogEntry = WinterOrdinaryCosmeticEntry;

/** Owner-approved ordinary cosmetic catalog (Stage 04.2.3, versioned). */
export const WINTER_COSMETIC_CATALOG = WINTER_ORDINARY_COSMETIC_CATALOG;
export { WINTER_COSMETIC_CATALOG_VERSION };

export const TACTICAL_ITEM_WEIGHTS_BP: Record<TacticalItem, number> = {
  shield: 3000,
  'second-chance': 2500,
  cleanse: 2500,
  trip: 2000,
};

export type CaseContent =
  | { kind: 'dice'; tier: DiceTier; count: number }
  | { kind: 'ordinary_pack'; count: number }
  | { kind: 'promotion_pack'; level: TriumphChestLevel; count: number }
  | { kind: 'tactical'; count: number };

export type CaseDefinition = { outcome: CaseOutcome; contents: readonly CaseContent[] };

// Server-only config. Never export weights/secrets/RNG/future outcomes to client DTO/snapshot.
export const TRIUMPH_CHEST_CONFIG = {
  version: TRIUMPH_CHEST_RULES_VERSION,
  families: TRIUMPH_CHEST_FAMILIES,
  queue: {
    directionCooldownMs: 38 * 24 * 60 * 60 * 1000,
    globalMinGapMs: 7 * 24 * 60 * 60 * 1000,
    globalWindowMs: 30 * 24 * 60 * 60 * 1000,
    globalWindowMax: 4,
    windowIncludesBoundary: true, // (now-30d, now]
  },
  extraChestUpgradeWeightsBp: {
    1: { 1: 8500, 2: 1200, 3: 250, 4: 50 },
    2: { 1: 0, 2: 9000, 3: 900, 4: 100 },
    3: { 1: 0, 2: 0, 3: 9600, 4: 400 },
    4: { 1: 0, 2: 0, 3: 0, 4: 10000 },
  } as const satisfies Record<TriumphChestLevel, Record<TriumphChestLevel, number>>,
  divisions: {
    professional: {
      chapter: 2,
      label: 'Профессионал',
      racerDice: PROMOTION_REWARD_RULES.divisions.professional.racerDice,
      promotionPack: { cards: 1, rarityWeightsBp: { common: 4000, rare: 3500, epic: 2000, legend: 500 } },
      tacticalItems: 1,
      draft: { picks: 1, options: 3 },
      caseWeightsBp: { unlucky: 3000, lucky: 4500, big_win: 2000, jackpot: 500 },
      case: PROMOTION_REWARD_RULES.divisions.professional.case,
      individualityWeightsBp: { rare: 5000, epic: 3200, legendary: 1500, mythic: 300 },
    },
    master: {
      chapter: 3,
      label: 'Мастер',
      racerDice: PROMOTION_REWARD_RULES.divisions.master.racerDice,
      promotionPack: { cards: 1, rarityWeightsBp: { common: 3000, rare: 4000, epic: 2300, legend: 700 } },
      tacticalItems: 2,
      draft: { picks: 1, options: 4 },
      caseWeightsBp: { unlucky: 3000, lucky: 4500, big_win: 2000, jackpot: 500 },
      case: PROMOTION_REWARD_RULES.divisions.master.case,
      individualityWeightsBp: { rare: 4000, epic: 3600, legendary: 1900, mythic: 500 },
    },
    elite: {
      chapter: 4,
      label: 'Элита',
      racerDice: PROMOTION_REWARD_RULES.divisions.elite.racerDice,
      promotionPack: { cards: 2, rarityWeightsBp: { common: 2500, rare: 3800, epic: 2800, legend: 900 } },
      tacticalItems: 2,
      draft: { picks: 1, options: 5 },
      caseWeightsBp: { unlucky: 3000, lucky: 4500, big_win: 2000, jackpot: 500 },
      case: PROMOTION_REWARD_RULES.divisions.elite.case,
      individualityWeightsBp: { rare: 3000, epic: 3800, legendary: 2400, mythic: 800 },
    },
    legend: {
      chapter: 5,
      label: 'Легенда',
      racerDice: PROMOTION_REWARD_RULES.divisions.legend.racerDice,
      promotionPack: { cards: 2, rarityWeightsBp: { common: 1500, rare: 3500, epic: 3500, legend: 1500 } },
      tacticalItems: 3,
      draft: { picks: 2, options: 5 },
      caseWeightsBp: { unlucky: 3000, lucky: 4500, big_win: 2000, jackpot: 500 },
      case: PROMOTION_REWARD_RULES.divisions.legend.case,
      individualityWeightsBp: { rare: 2000, epic: 4000, legendary: 2800, mythic: 1200 },
    },
  } as const,
  caseContents: {
    1: [
      { outcome: 'unlucky', contents: [] }, // дерево (cosmetic/visual marker only; no grant)
      { outcome: 'lucky', contents: [{ kind: 'dice', tier: 'silver', count: 1 }, { kind: 'ordinary_pack', count: 1 }] },
      { outcome: 'big_win', contents: [{ kind: 'dice', tier: 'gold', count: 1 }, { kind: 'ordinary_pack', count: 2 }] },
      { outcome: 'jackpot', contents: [{ kind: 'dice', tier: 'gold', count: 2 }, { kind: 'promotion_pack', level: 1, count: 1 }] },
    ],
    2: [
      { outcome: 'unlucky', contents: [{ kind: 'dice', tier: 'bronze', count: 1 }] },
      { outcome: 'lucky', contents: [{ kind: 'dice', tier: 'gold', count: 1 }, { kind: 'ordinary_pack', count: 1 }] },
      { outcome: 'big_win', contents: [{ kind: 'dice', tier: 'gold', count: 1 }, { kind: 'dice', tier: 'silver', count: 1 }, { kind: 'ordinary_pack', count: 2 }] },
      { outcome: 'jackpot', contents: [{ kind: 'dice', tier: 'gold', count: 2 }, { kind: 'promotion_pack', level: 2, count: 1 }, { kind: 'tactical', count: 1 }] },
    ],
    3: [
      { outcome: 'unlucky', contents: [{ kind: 'dice', tier: 'bronze', count: 1 }] },
      { outcome: 'lucky', contents: [{ kind: 'dice', tier: 'gold', count: 1 }, { kind: 'ordinary_pack', count: 1 }] },
      { outcome: 'big_win', contents: [{ kind: 'dice', tier: 'gold', count: 2 }, { kind: 'ordinary_pack', count: 2 }] },
      { outcome: 'jackpot', contents: [{ kind: 'dice', tier: 'gold', count: 3 }, { kind: 'promotion_pack', level: 3, count: 1 }, { kind: 'tactical', count: 1 }] },
    ],
    4: [
      { outcome: 'unlucky', contents: [{ kind: 'dice', tier: 'silver', count: 1 }] },
      { outcome: 'lucky', contents: [{ kind: 'dice', tier: 'gold', count: 1 }, { kind: 'dice', tier: 'bronze', count: 1 }, { kind: 'ordinary_pack', count: 1 }] },
      { outcome: 'big_win', contents: [{ kind: 'dice', tier: 'gold', count: 2 }, { kind: 'ordinary_pack', count: 3 }] },
      { outcome: 'jackpot', contents: [{ kind: 'dice', tier: 'gold', count: 3 }, { kind: 'promotion_pack', level: 4, count: 1 }, { kind: 'tactical', count: 2 }] },
    ],
  } as const satisfies Record<TriumphChestLevel, readonly CaseDefinition[]>,
  tacticalWeightsBp: TACTICAL_ITEM_WEIGHTS_BP,
  individualityCatalog: WINTER_COSMETIC_CATALOG,
} as const;
export type TriumphChestPublicView = {
  id: string;
  status: TriumphChestStatus;
  level: TriumphChestLevel;
  levelLabel: string;
  levelEarned: TriumphChestLevel;
  levelEarnedLabel: string;
  levelFinal: TriumphChestLevel;
  upgraded: boolean;
  sourceKind: TriumphChestSourceKind;
  seasonId: string | null;
  selectedFamily: TriumphChestFamily | null;
  selectedFamilyLabel: string | null;
  earnedAt: string;
  availableAt: string | null;
  openedAt: string | null;
  completedAt: string | null;
  rulesVersion: string;
};

export type TriumphChestReceiptView = {
  chestId: string;
  level: TriumphChestLevel;
  levelLabel: string;
  family: TriumphChestFamily;
  familyLabel: string;
  summary: string;
  details: Record<string, unknown>;
  completedAt: string;
  rulesVersion: string;
};

export function assertTriumphChestIndividualityCatalog(config: typeof TRIUMPH_CHEST_CONFIG = TRIUMPH_CHEST_CONFIG) {
  assertWinterOrdinaryCosmeticCatalog(config.individualityCatalog as readonly WinterOrdinaryCosmeticEntry[]);
  return config;
}

export function assertTriumphChestConfigBase(config: typeof TRIUMPH_CHEST_CONFIG = TRIUMPH_CHEST_CONFIG) {
  const levels: TriumphChestLevel[] = [1, 2, 3, 4];
  for (const level of levels) {
    const row = config.extraChestUpgradeWeightsBp[level];
    const sum = row[1] + row[2] + row[3] + row[4];
    if (sum !== 10000) throw new Error(`upgrade weights sum must be 10000 for level ${level}`);
    for (const target of levels) {
      if (!Number.isInteger(row[target]) || row[target] < 0) throw new Error(`invalid weight ${level}->${target}`);
      if (target < level && row[target] !== 0) throw new Error(`upgrade weight cannot downgrade ${level}->${target}`);
    }
  }
  if (config.queue.directionCooldownMs <= 0 || config.queue.globalMinGapMs <= 0 || config.queue.globalWindowMs <= 0) {
    throw new Error('queue intervals must be positive');
  }
  if (!Number.isInteger(config.queue.globalWindowMax) || config.queue.globalWindowMax < 1) {
    throw new Error('queue window max must be positive integer');
  }
  const seenFamilies = new Set<string>();
  for (const family of config.families) {
    if (seenFamilies.has(family)) throw new Error(`duplicate family ${family}`);
    seenFamilies.add(family);
  }
  for (const [division, cfg] of Object.entries(config.divisions)) {
    const caseSum = cfg.caseWeightsBp.unlucky + cfg.caseWeightsBp.lucky + cfg.caseWeightsBp.big_win + cfg.caseWeightsBp.jackpot;
    if (caseSum !== 10000) throw new Error(`case weights must sum to 10000 for ${division}`);
    const packSum = cfg.promotionPack.rarityWeightsBp.common + cfg.promotionPack.rarityWeightsBp.rare + cfg.promotionPack.rarityWeightsBp.epic + cfg.promotionPack.rarityWeightsBp.legend;
    if (packSum !== 10000) throw new Error(`promotion pack weights must sum to 10000 for ${division}`);
    const idSum = cfg.individualityWeightsBp.rare + cfg.individualityWeightsBp.epic + cfg.individualityWeightsBp.legendary + cfg.individualityWeightsBp.mythic;
    if (idSum !== 10000) throw new Error(`individuality weights must sum to 10000 for ${division}`);
    if (!Number.isInteger(cfg.tacticalItems) || cfg.tacticalItems < 1) throw new Error(`invalid tactical items for ${division}`);
    if (!Number.isInteger(cfg.draft.picks) || cfg.draft.picks < 1) throw new Error(`invalid draft picks for ${division}`);
    if (!Number.isInteger(cfg.draft.options) || cfg.draft.options < cfg.draft.picks) throw new Error(`invalid draft options for ${division}`);
  }
  const tacticalSum = Object.values(config.tacticalWeightsBp).reduce((a, b) => a + b, 0);
  if (tacticalSum !== 10000) throw new Error('tactical weights must sum to 10000');
  // Cross-check drift against existing live promotion reward rules (source of truth for racer dice).
  for (const [division, cfg] of Object.entries(config.divisions) as [PromotionDivision, (typeof config.divisions)[PromotionDivision]][]) {
    const existing = PROMOTION_REWARD_RULES.divisions[division].racerDice as Partial<Record<DiceTier, number>>;
    const next = cfg.racerDice as Partial<Record<DiceTier, number>>;
    const keys = new Set([...Object.keys(existing), ...Object.keys(next)]) as Set<DiceTier>;
    for (const tier of keys) {
      if ((existing[tier] ?? 0) !== (next[tier] ?? 0)) throw new Error(`racer dice drift for ${division}.${tier}`);
    }
  }
  for (const [chapterStr, level] of Object.entries(PROMOTION_CHEST_LEVEL_BY_CHAPTER)) {
    const chapter = Number(chapterStr);
    const def = LARGE_SEASON_ROUTE.chapters.find((c) => c.chapter === chapter);
    if (!def) throw new Error(`promotion chapter ${chapter} is missing from route`);
    const divisionCfg = Object.values(config.divisions).find((d) => d.chapter === chapter);
    if (!divisionCfg) throw new Error(`missing division config for chapter ${chapter}`);
    if (level < 1 || level > 4) throw new Error(`invalid promotion level for chapter ${chapter}`);
  }
  // Case content sanity
  for (const level of levels) {
    const defs = config.caseContents[level];
    if (!defs || defs.length !== 4) throw new Error(`case definitions missing for level ${level}`);
    const outcomes = new Set(defs.map((d) => d.outcome));
    for (const o of ['unlucky','lucky','big_win','jackpot'] as const) if (!outcomes.has(o)) throw new Error(`missing case outcome ${o} for level ${level}`);
    for (const def of defs) {
      for (const c of def.contents) {
        if (c.kind === 'dice') { if (!DICE_SIDES[c.tier] || c.count < 1) throw new Error('bad dice content'); }
        if (c.kind === 'ordinary_pack') { if (c.count < 1) throw new Error('bad ordinary pack content'); }
        if (c.kind === 'promotion_pack') { if (c.count < 1 || c.level !== level) throw new Error('bad embedded promotion pack content'); }
        if (c.kind === 'tactical') { if (c.count < 1) throw new Error('bad tactical content'); }
      }
    }
  }
  return config;
}

export function assertTriumphChestConfig(config: typeof TRIUMPH_CHEST_CONFIG = TRIUMPH_CHEST_CONFIG) {
  assertTriumphChestConfigBase(config);
  assertTriumphChestIndividualityCatalog(config);
  return config;
}

export function promotionLevelForChapter(chapter: number): TriumphChestLevel | null {
  return PROMOTION_CHEST_LEVEL_BY_CHAPTER[chapter] ?? null;
}

export function divisionByLevel(level: TriumphChestLevel): PromotionDivision {
  switch (level) {
    case 1: return 'professional';
    case 2: return 'master';
    case 3: return 'elite';
    case 4: return 'legend';
  }
}

export function racerDiceForLevel(level: TriumphChestLevel): Partial<Record<DiceTier, number>> {
  return TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].racerDice;
}

export function rollExtraChestFinalLevel(baseLevel: TriumphChestLevel, random: () => number): TriumphChestLevel {
  const row = TRIUMPH_CHEST_CONFIG.extraChestUpgradeWeightsBp[baseLevel];
  const total = row[1] + row[2] + row[3] + row[4];
  if (total !== 10000) throw new Error('upgrade weights must sum to 10000');
  const roll = Math.floor(random() * total); // [0,total)
  let acc = 0;
  for (const level of [1, 2, 3, 4] as const) {
    acc += row[level];
    if (roll < acc) return level;
  }
  return 4;
}

export function rollWeighted<T extends string>(weights: Record<T, number>, random: () => number): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((n, [, w]) => n + Math.max(0, w), 0);
  if (total <= 0) throw new Error('weights must sum > 0');
  const roll = Math.floor(random() * total);
  let acc = 0;
  for (const [key, weight] of entries) {
    acc += Math.max(0, weight);
    if (roll < acc) return key;
  }
  return entries[entries.length - 1]![0];
}

export function rollTacticalItem(random: () => number): TacticalItem {
  return rollWeighted(TACTICAL_ITEM_WEIGHTS_BP as Record<TacticalItem, number>, random);
}

export function rollCaseOutcome(level: TriumphChestLevel, random: () => number): CaseOutcome {
  return rollWeighted(TRIUMPH_CHEST_CONFIG.divisions[divisionByLevel(level)].caseWeightsBp as Record<CaseOutcome, number>, random);
}

export function caseDefinitionFor(level: TriumphChestLevel, outcome: CaseOutcome): CaseDefinition {
  const def = TRIUMPH_CHEST_CONFIG.caseContents[level].find((d) => d.outcome === outcome);
  if (!def) throw new Error(`case definition missing: ${level}/${outcome}`);
  return def;
}

export function normalizeRarityWeights<T extends string>(weights: Record<T, number>, available: Set<T>): Record<T, number> {
  const out = {} as Record<T, number>;
  let sum = 0;
  for (const [k, v] of Object.entries(weights) as [T, number][]) {
    const w = available.has(k) ? Math.max(0, v) : 0;
    out[k] = w;
    sum += w;
  }
  if (sum <= 0) {
    // keep available only with equal weights
    const avail = [...available];
    const even = avail.length > 0 ? Math.floor(10000 / avail.length) : 0;
    for (const k of Object.keys(weights) as T[]) out[k] = 0;
    for (let i = 0; i < avail.length; i++) out[avail[i]!] = even + (i === 0 ? 10000 - even * avail.length : 0);
    return out;
  }
  // Renormalize to 10000 bp proportionally.
  let acc = 0;
  const keys = Object.keys(weights) as T[];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!;
    if (i === keys.length - 1) out[k] = Math.max(0, 10000 - acc);
    else { out[k] = Math.round((out[k] / sum) * 10000); acc += out[k]; }
  }
  return out;
}

export function pickRandom<T>(items: readonly T[], random: () => number): T {
  if (items.length === 0) throw new Error('cannot pick from empty list');
  return items[Math.floor(random() * items.length)]!;
}

export function toPublicChestView(row: {
  id: string;
  status: TriumphChestStatus;
  level_final: number | null;
  level_earned: number;
  source_kind: TriumphChestSourceKind;
  season_id: string | null;
  selected_family: TriumphChestFamily | null;
  earned_at: Date | string;
  available_at: Date | string | null;
  opened_at: Date | string | null;
  completed_at: Date | string | null;
  rules_version: string;
}): TriumphChestPublicView {
  const levelEarned = row.level_earned as TriumphChestLevel;
  const levelFinal = (row.level_final ?? row.level_earned) as TriumphChestLevel;
  return {
    id: row.id,
    status: row.status,
    level: levelFinal,
    levelLabel: CHEST_LEVEL_LABEL[levelFinal],
    levelEarned,
    levelEarnedLabel: CHEST_LEVEL_LABEL[levelEarned],
    levelFinal,
    upgraded: levelFinal !== levelEarned,
    sourceKind: row.source_kind,
    seasonId: row.season_id,
    selectedFamily: row.selected_family,
    selectedFamilyLabel: row.selected_family ? CHEST_FAMILY_LABEL[row.selected_family] : null,
    earnedAt: new Date(row.earned_at).toISOString(),
    availableAt: row.available_at ? new Date(row.available_at).toISOString() : null,
    openedAt: row.opened_at ? new Date(row.opened_at).toISOString() : null,
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    rulesVersion: row.rules_version,
  };
}
