import { mulberry32, pickWeighted, intRange } from './rng';
import {
  PROMO,
  SCOUT_DRAFT_CANDIDATE_RARITY_WEIGHTS,
  TACTICAL_ITEM_WEIGHTS,
  IDENTITY_RARITY_WEIGHTS,
  CHEST_UPGRADE_TABLES,
  type ChestLevel,
  MONTHLY_ADDITIONAL_CHEST_CAP,
} from './config';
import type { ChestRewardSummary, ChoiceStrategy, Division } from './models';

function emptySummary(): ChestRewardSummary {
  return {
    racerDiceGold: 0,
    racerDiceSilver: 0,
    racerDiceBronze: 0,
    racerDiceWood: 0,
    promotionPacks: 0,
    ordinaryPacksFromCases: 0,
    tacticalItems: 0,
    identityItems: 0,
    scoutDraftPicks: 0,
    caseDiceGold: 0,
    caseDiceSilver: 0,
    caseDiceBronze: 0,
    caseDiceWood: 0,
  };
}

function addSummary(a: ChestRewardSummary, b: Partial<ChestRewardSummary>) {
  a.racerDiceGold += b.racerDiceGold ?? 0;
  a.racerDiceSilver += b.racerDiceSilver ?? 0;
  a.racerDiceBronze += b.racerDiceBronze ?? 0;
  a.racerDiceWood += b.racerDiceWood ?? 0;
  a.promotionPacks += b.promotionPacks ?? 0;
  a.ordinaryPacksFromCases += b.ordinaryPacksFromCases ?? 0;
  a.tacticalItems += b.tacticalItems ?? 0;
  a.identityItems += b.identityItems ?? 0;
  a.scoutDraftPicks += b.scoutDraftPicks ?? 0;
  a.caseDiceGold += b.caseDiceGold ?? 0;
  a.caseDiceSilver += b.caseDiceSilver ?? 0;
  a.caseDiceBronze += b.caseDiceBronze ?? 0;
  a.caseDiceWood += b.caseDiceWood ?? 0;
}

// Map chest level to the division context for reward tables? 
// The brief says: "chest level is determined at issuance (I-IV). Level does not change later..."
// And reward tables (promo packs rarity, case outcomes tables by division in PROMO.divisions) —
// the brief section 4 says "Promotion packs by levels: Professional gives ..., Master gives ..., Elite gives ..., Legend gives ..."
// So chest level corresponds to division tier: I->Professional, II->Master, III->Elite, IV->Legend (based on section 4 text in brief).
function chestLevelToDivision(level: ChestLevel): Division {
  if (level === 'I') return 'professional';
  if (level === 'II') return 'master';
  if (level === 'III') return 'elite';
  return 'legend';
}

export function rollChestUpgrade(rng: () => number, baseLevel: ChestLevel): ChestLevel {
  // Only for additional chests; promotion chests not changed (caller should not call this for promotion chests)
  const table = baseLevel === 'I' ? CHEST_UPGRADE_TABLES.baseI
    : baseLevel === 'II' ? CHEST_UPGRADE_TABLES.baseII
    : baseLevel === 'III' ? CHEST_UPGRADE_TABLES.baseIII
    : CHEST_UPGRADE_TABLES.baseIV;
  return pickWeighted(rng, table.map(t => ({ key: t.key as ChestLevel, weight: t.weight })));
}

function openPromotionPack(rng: () => number, div: Division, summary: ChestRewardSummary) {
  const cfg = PROMO.divisions[div as Exclude<Division,'amateur'>].pack;
  // cfg.cards cards, each drawn by rarity weights (simplified: we count expected/rolled cards by rarity)
  for (let i = 0; i < cfg.cards; i++) {
    // roll rarity
    const rar = pickWeighted(rng, [
      { key: 'common', weight: cfg.rarityWeights.common },
      { key: 'rare', weight: cfg.rarityWeights.rare },
      { key: 'epic', weight: cfg.rarityWeights.epic },
      { key: 'legendary', weight: cfg.rarityWeights.legendary },
    ]);
    // We don't have player collection state fully modeled here; just count cards gained as "promotion pack cards" effect
    // For summary we can track promotionPacks opened count; detailed card rarity distribution could be added, but keep simple
  }
  summary.promotionPacks += 1;
}

function openTacticalSet(rng: () => number, div: Division, summary: ChestRewardSummary) {
  const count = PROMO.divisions[div as Exclude<Division,'amateur'>].tacticalItems;
  for (let i = 0; i < count; i++) {
    pickWeighted(rng, TACTICAL_ITEM_WEIGHTS.map(t => ({ key: t.key, weight: t.weight })));
    summary.tacticalItems += 1;
  }
}

function openScoutDraft(rng: () => number, div: Division, summary: ChestRewardSummary) {
  const cfg = PROMO.divisions[div as Exclude<Division,'amateur'>].draft; // picks, options
  const weights = SCOUT_DRAFT_CANDIDATE_RARITY_WEIGHTS[div as Exclude<Division,'amateur'>];
  for (let p = 0; p < cfg.picks; p++) {
    // player picks 1 of options; we simulate "average pick" by assuming they pick best available by some heuristic?
    // The brief says "consider strategies: Max rarity, Max rating, Fill collection, Strengthen lineup. Compare..."
    // For a general model we can simulate expected value: draw options candidates by weights, player picks the best rarity among them (optimistic for rarity strategy)
    // But to be flexible, we'll do a simple approach: draw `options` candidates, take the max rarity value among them (rarity priority)
    const rarityRank = { common: 1, rare: 2, epic: 3, legendary: 4 } as const;
    let best = 'common' as keyof typeof rarityRank;
    for (let o = 0; o < cfg.options; o++) {
      const cand = pickWeighted(rng, (weights as readonly {key:string;weight:number}[]).map((w) => ({ key: w.key as keyof typeof rarityRank, weight: w.weight }))) as keyof typeof rarityRank;
      if (rarityRank[cand] > rarityRank[best]) best = cand;
    }
    summary.scoutDraftPicks += 1;
    // (could track rarity of picked cards, but omitted for brevity)
    void best;
  }
}

function openMysteryCase(rng: () => number, div: Division, summary: ChestRewardSummary) {
  const outcome = pickWeighted(rng, [
    { key: 'unlucky', weight: PROMO.caseWeights.unlucky },
    { key: 'lucky', weight: PROMO.caseWeights.lucky },
    { key: 'bigWin', weight: PROMO.caseWeights.bigWin },
    { key: 'jackpot', weight: PROMO.caseWeights.jackpot },
  ]) as 'unlucky' | 'lucky' | 'bigWin' | 'jackpot';
  const rew = PROMO.divisions[div as Exclude<Division, 'amateur'>].case[outcome];
  // dice
  const dice = (rew as { dice: Partial<Record<'wood' | 'bronze' | 'silver' | 'gold', number>> }).dice;
  if (dice.gold) summary.caseDiceGold += dice.gold;
  if (dice.silver) summary.caseDiceSilver += dice.silver;
  if (dice.bronze) summary.caseDiceBronze += dice.bronze;
  if (dice.wood) summary.caseDiceWood += dice.wood;
  const r = rew as { ordinaryPacks?: number; promotionPacks?: number; tacticalItems?: number };
  if (r.ordinaryPacks) summary.ordinaryPacksFromCases += r.ordinaryPacks;
  if (r.promotionPacks) summary.promotionPacks += r.promotionPacks;
  if (r.tacticalItems) summary.tacticalItems += r.tacticalItems;
}

function openIdentitySet(rng: () => number, summary: ChestRewardSummary) {
  // 1 random cosmetic item, rarity rolled
  const rar = pickWeighted(rng, IDENTITY_RARITY_WEIGHTS.map(w => ({ key: w.key, weight: w.weight })));
  summary.identityItems += 1;
  void rar;
}

function openRacerPackByDivision(div: Division, summary: ChestRewardSummary) {
  const dice = PROMO.divisions[div as Exclude<Division, 'amateur'>].racerDice as Partial<Record<'wood' | 'bronze' | 'silver' | 'gold', number>>;
  if (dice.gold) summary.racerDiceGold += dice.gold;
  if (dice.silver) summary.racerDiceSilver += dice.silver;
  if (dice.bronze) summary.racerDiceBronze += dice.bronze;
  if (dice.wood) summary.racerDiceWood += dice.wood;
}

export function openChest(
  rng: () => number,
  level: ChestLevel,
  choice: 'promotion_pack' | 'tactical_set' | 'scout_draft' | 'mystery_case' | 'identity_set' | 'racer_pack',
  summary: ChestRewardSummary,
) {
  const div = chestLevelToDivision(level);
  switch (choice) {
    case 'promotion_pack':
      openPromotionPack(rng, div, summary);
      break;
    case 'tactical_set':
      openTacticalSet(rng, div, summary);
      break;
    case 'scout_draft':
      openScoutDraft(rng, div, summary);
      break;
    case 'mystery_case':
      openMysteryCase(rng, div, summary);
      break;
    case 'identity_set':
      openIdentitySet(rng, summary);
      break;
    case 'racer_pack':
      openRacerPackByDivision(div, summary);
      break;
  }
}
