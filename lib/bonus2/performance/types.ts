export type PerformancePosition = 'GK' | 'DEF' | 'MID' | 'FWD';
export type CardRarity = 'common' | 'rare' | 'epic' | 'legend';
export type BonusLevel = 'x0' | 'x1' | 'x1_5' | 'x2';

export const BASE_POINTS: Record<CardRarity, number> = {
  common: 20,
  rare: 30,
  epic: 40,
  legend: 50,
};

export const LEVEL_MULTIPLIER: Record<BonusLevel, number> = {
  x0: 0,
  x1: 1,
  x1_5: 1.5,
  x2: 2,
};

export type NormalizedStatValue = number | null;

export type NormalizedPlayerMatchStats = {
  provider: string;
  providerPlayerId: string | null;
  providerMatchId: string | null;
  teamId: string | null;
  teamName: string | null;
  positionRaw: string | null;
  positionGroup: PerformancePosition | null;
  played: boolean | null; // null = unknown
  minutesPlayed: NormalizedStatValue;
  rating: NormalizedStatValue;
  goals: NormalizedStatValue;
  assists: NormalizedStatValue;
  saves: NormalizedStatValue;
  goalsConceded: NormalizedStatValue;
  penaltiesSaved: NormalizedStatValue;
  tacklesWon: NormalizedStatValue;
  interceptions: NormalizedStatValue;
  clearances: NormalizedStatValue;
  keyPasses: NormalizedStatValue;
  dribblesWon: NormalizedStatValue;
  shotsOnTarget: NormalizedStatValue;
  passesTotal: NormalizedStatValue;
  accuratePassesPercent: NormalizedStatValue;
  source: {
    snapshotId?: string;
    fetchedAt?: string;
    rawRef?: string;
  };
};

export type Criterion = {
  id: string;
  label: string;
  fields: string[];
  // returns true/false when decidable, null when required data missing/unknown
  test: (stats: NormalizedPlayerMatchStats) => boolean | null;
};

export type LevelCriteria = {
  level: Exclude<BonusLevel, 'x0'>;
  criteria: Criterion[]; // OR across criteria
};

export type PositionRuleSet = {
  position: PerformancePosition;
  x1: Criterion[];
  x1_5: Criterion[];
  x2: Criterion[];
};

export type PerformanceRulesConfig = {
  version: string;
  label: string;
  status: 'draft' | 'dry_run' | 'approved';
  notes?: string[];
  positions: Record<PerformancePosition, PositionRuleSet>;
};

export type CriterionEval = {
  id: string;
  label: string;
  fields: string[];
  result: boolean | null; // true=met, false=not met, null=unknown
};

export type LevelEval = {
  level: Exclude<BonusLevel, 'x0'>;
  achieved: boolean; // at least one criterion definitely true
  unknown: boolean;  // no true criterion and at least one unknown criterion
  definitelyNotMet: boolean; // all criteria definitely false
  criteria: CriterionEval[];
  matchedCriterionIds: string[];
  unknownCriterionIds: string[];
};

export type PerformanceStatus =
  | 'not_participated'
  | 'resolved'
  | 'pending_unknown'
  | 'manual_review';

export type PerformanceEvaluation = {
  status: PerformanceStatus;
  participated: boolean | null;
  baseEligibleProven: boolean; // x1 proven
  maxProvenLevel: BonusLevel;   // x0|x1|x1_5|x2 based only on proven facts
  provisionalLevel: BonusLevel; // what may be safely awarded now (provisional x1 when base proven but higher unknown)
  finalizableNow: boolean;      // no unknown blocking any higher level above max proven
  possibleHigherLevelBlockedByUnknown: boolean;
  blockedLevels: Array<Exclude<BonusLevel, 'x0'>>;
  unknownReasons: string[];
  matchedCriteria: CriterionEval[];
  levelEvals: LevelEval[];
  ruleVersion: string;
  calculatedReward: {
    rarity: CardRarity;
    basePoints: number;
    provenMultiplier: number;
    provisionalMultiplier: number;
    provenPoints: number;
    provisionalPoints: number;
    topupPossible: boolean;
  } | null;
  evaluationHash?: string;
};

export type EvaluateInput = {
  stats: NormalizedPlayerMatchStats | null;
  position: PerformancePosition;
  rarity: CardRarity;
  rules: PerformanceRulesConfig;
  manualReview?: { required: boolean; reason?: string };
};
