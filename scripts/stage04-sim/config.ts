import { PROMOTION_REWARD_RULES } from '../../lib/game/winter-promotion-rules';
import { DICE_SIDES } from '../../lib/game/dice';

export const SIM_SEED_DEFAULT = 20251216;

export const PROMO = PROMOTION_REWARD_RULES;
export const DICE = DICE_SIDES;

// Section 5: Scout Draft candidate rarity probabilities by division (approved for modeling)
export const SCOUT_DRAFT_CANDIDATE_RARITY_WEIGHTS = {
  professional: [
    { key: 'common', weight: 55 },
    { key: 'rare', weight: 32 },
    { key: 'epic', weight: 12 },
    { key: 'legendary', weight: 1 },
  ],
  master: [
    { key: 'common', weight: 45 },
    { key: 'rare', weight: 37 },
    { key: 'epic', weight: 16 },
    { key: 'legendary', weight: 2 },
  ],
  elite: [
    { key: 'common', weight: 35 },
    { key: 'rare', weight: 40 },
    { key: 'epic', weight: 22 },
    { key: 'legendary', weight: 3 },
  ],
  legend: [
    { key: 'common', weight: 25 },
    { key: 'rare', weight: 40 },
    { key: 'epic', weight: 30 },
    { key: 'legendary', weight: 5 },
  ],
} as const;

// Section 6: Tactical set item drop probabilities
export const TACTICAL_ITEM_WEIGHTS = [
  { key: 'shield', weight: 30 },
  { key: 'second_chance', weight: 25 },
  { key: 'cleanse', weight: 25 },
  { key: 'trip', weight: 20 },
] as const;

// Mystery case outcomes use PROMO.caseWeights: unlucky 30, lucky 45, bigWin 20, jackpot 5

// Section 11 (Identity Set): rarity probabilities
export const IDENTITY_RARITY_WEIGHTS = [
  { key: 'rare', weight: 50 },
  { key: 'epic', weight: 32 },
  { key: 'legendary', weight: 15 },
  { key: 'mythic', weight: 3 },
] as const;

// Section 11: 24 normal cosmetic items: 6 chips, 6 dice, 6 trails, 6 auras. Assume uniform within category for modeling unless specified.
export const IDENTITY_COSMETIC_COUNTS = { chips: 6, dice: 6, trails: 6, auras: 6, total: 24 } as const;

// Additional chest base upgrade randomness (section 11 in brief: "Random rarity upgrade only for additional chests. Promotion chests are not changed.")
// Base I: I 85%, II 12%, III 2.5%, IV 0.5%
// Base II: II 90%, III 9%, IV 1%
// Base III: III 96%, IV 4%
// Base IV: IV 100%
export const CHEST_UPGRADE_TABLES = {
  baseI: [
    { key: 'I', weight: 85 },
    { key: 'II', weight: 12 },
    { key: 'III', weight: 2.5 },
    { key: 'IV', weight: 0.5 },
  ],
  baseII: [
    { key: 'II', weight: 90 },
    { key: 'III', weight: 9 },
    { key: 'IV', weight: 1 },
  ],
  baseIII: [
    { key: 'III', weight: 96 },
    { key: 'IV', weight: 4 },
  ],
  baseIV: [
    { key: 'IV', weight: 100 },
  ],
} as const;

export type ChestLevel = 'I' | 'II' | 'III' | 'IV';

export const MONTHLY_ADDITIONAL_CHEST_CAP = 4; // section 12
