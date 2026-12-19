import { mulberry32, pickWeighted } from './rng';
import {
  PROMO,
  SCOUT_DRAFT_CANDIDATE_RARITY_WEIGHTS,
  TACTICAL_ITEM_WEIGHTS,
  IDENTITY_RARITY_WEIGHTS,
  CHEST_UPGRADE_TABLES,
} from './config';
import type { ChestLevel, Division } from './models';

export interface PrecisionResults {
  seed: number;
  draws: number;
  promotionPacks: Record<string, Record<string, number>>; // by division -> rarity counts
  scoutDraft: Record<string, { picksSimulated: number; pickedRarityCounts: Record<string, number> }>;
  mysteryCase: Record<string, { outcomeCounts: Record<string, number>; diceGold: number; diceSilver: number; diceBronze: number; diceWood: number; ordinaryPacks: number; promotionPacks: number; tacticalItems: number }>;
  tacticalSet: Record<string, { itemsRolled: number; itemCounts: Record<string, number> }>;
  identitySet: { rarityCounts: Record<string, number> };
  chestUpgrade: Record<string, Record<string, number>>; // base level -> final level counts
}

export function runPrecisionSims(seed: number, draws: number): PrecisionResults {
  const rng = mulberry32(seed);
  const result: PrecisionResults = {
    seed,
    draws,
    promotionPacks: {},
    scoutDraft: {},
    mysteryCase: {},
    tacticalSet: {},
    identitySet: { rarityCounts: {} },
    chestUpgrade: {},
  };

  const divisions: Array<Exclude<Division, 'amateur'>> = ['professional', 'master', 'elite', 'legend'];

  // Promotion packs
  for (const div of divisions) {
    const cfg = PROMO.divisions[div].pack;
    const counts: Record<string, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
    for (let i = 0; i < draws; i++) {
      for (let c = 0; c < cfg.cards; c++) {
        const rar = pickWeighted(rng, [
          { key: 'common', weight: cfg.rarityWeights.common },
          { key: 'rare', weight: cfg.rarityWeights.rare },
          { key: 'epic', weight: cfg.rarityWeights.epic },
          { key: 'legendary', weight: cfg.rarityWeights.legendary },
        ]);
        counts[rar] = (counts[rar] || 0) + 1;
      }
    }
    result.promotionPacks[div] = counts;
  }

  // Scout draft: simulate draws picks each time? "100000 independent draws of each applicable random reward" — interpret as 100k draft openings/picks simulations
  for (const div of divisions) {
    const cfg = PROMO.divisions[div].draft;
    const weights = SCOUT_DRAFT_CANDIDATE_RARITY_WEIGHTS[div];
    const picked: Record<string, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
    let picksSim = 0;
    for (let i = 0; i < draws; i++) {
      for (let p = 0; p < cfg.picks; p++) {
        // pick best among options (max rarity heuristic, as before)
        const rarityRank = { common: 1, rare: 2, epic: 3, legendary: 4 } as const;
        let best: keyof typeof rarityRank = 'common';
        for (let o = 0; o < cfg.options; o++) {
          const cand = pickWeighted(rng, weights.map(w => ({ key: w.key as keyof typeof rarityRank, weight: w.weight })));
          if (rarityRank[cand] > rarityRank[best]) best = cand;
        }
        picked[best] = (picked[best] || 0) + 1;
        picksSim++;
      }
    }
    result.scoutDraft[div] = { picksSimulated: picksSim, pickedRarityCounts: picked };
  }

  // Mystery case
  for (const div of divisions) {
    const outcomeCounts: Record<string, number> = { unlucky: 0, lucky: 0, bigWin: 0, jackpot: 0 };
    let diceGold = 0, diceSilver = 0, diceBronze = 0, diceWood = 0, ordinaryPacks = 0, promotionPacks = 0, tacticalItems = 0;
    for (let i = 0; i < draws; i++) {
      const outcome = pickWeighted(rng, [
        { key: 'unlucky', weight: PROMO.caseWeights.unlucky },
        { key: 'lucky', weight: PROMO.caseWeights.lucky },
        { key: 'bigWin', weight: PROMO.caseWeights.bigWin },
        { key: 'jackpot', weight: PROMO.caseWeights.jackpot },
      ]) as 'unlucky' | 'lucky' | 'bigWin' | 'jackpot';
      outcomeCounts[outcome] = (outcomeCounts[outcome] ?? 0) + 1;
      const rew = PROMO.divisions[div].case[outcome];
      const dice = rew.dice as Partial<Record<'wood' | 'bronze' | 'silver' | 'gold', number>>;
      diceGold += dice.gold ?? 0;
      diceSilver += dice.silver ?? 0;
      diceBronze += dice.bronze ?? 0;
      diceWood += dice.wood ?? 0;
      ordinaryPacks += (rew as { ordinaryPacks?: number }).ordinaryPacks ?? 0;
      promotionPacks += (rew as { promotionPacks?: number }).promotionPacks ?? 0;
      tacticalItems += (rew as { tacticalItems?: number }).tacticalItems ?? 0;
    }
    result.mysteryCase[div] = { outcomeCounts, diceGold, diceSilver, diceBronze, diceWood, ordinaryPacks, promotionPacks, tacticalItems };
  }

  // Tactical set
  for (const div of divisions) {
    const count = PROMO.divisions[div].tacticalItems;
    const itemCounts: Record<string, number> = { shield: 0, second_chance: 0, cleanse: 0, trip: 0 };
    let itemsRolled = 0;
    for (let i = 0; i < draws; i++) {
      for (let j = 0; j < count; j++) {
        const it = pickWeighted(rng, TACTICAL_ITEM_WEIGHTS.map(t => ({ key: t.key, weight: t.weight })));
        itemCounts[it] = (itemCounts[it] || 0) + 1;
        itemsRolled++;
      }
    }
    result.tacticalSet[div] = { itemsRolled, itemCounts };
  }

  // Identity set (global)
  const idCounts: Record<string, number> = { rare: 0, epic: 0, legendary: 0, mythic: 0 };
  for (let i = 0; i < draws; i++) {
    const rar = pickWeighted(rng, IDENTITY_RARITY_WEIGHTS.map(w => ({ key: w.key, weight: w.weight })));
    idCounts[rar] = (idCounts[rar] || 0) + 1;
  }
  result.identitySet = { rarityCounts: idCounts };

  // Chest upgrade (additional chests): base I/II/III/IV
  const baseLevels: ChestLevel[] = ['I', 'II', 'III', 'IV'];
  for (const base of baseLevels) {
    const table = base === 'I' ? CHEST_UPGRADE_TABLES.baseI
      : base === 'II' ? CHEST_UPGRADE_TABLES.baseII
      : base === 'III' ? CHEST_UPGRADE_TABLES.baseIII
      : CHEST_UPGRADE_TABLES.baseIV;
    const counts: Record<string, number> = { I: 0, II: 0, III: 0, IV: 0 };
    for (let i = 0; i < draws; i++) {
      const final = pickWeighted(rng, table.map(t => ({ key: t.key as ChestLevel, weight: t.weight })));
      counts[final] = (counts[final] || 0) + 1;
    }
    result.chestUpgrade[base] = counts;
  }

  return result;
}
