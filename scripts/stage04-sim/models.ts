export type Division = 'amateur' | 'professional' | 'master' | 'elite' | 'legend';
export type ChestLevel = 'I' | 'II' | 'III' | 'IV';

export type PlayerProfileId =
  | 'low_activity'
  | 'normal'
  | 'active'
  | 'very_successful'
  | 'speed_runner'
  | 'collector'
  | 'case_focused'
  | 'draft_focused';

export type ChoiceStrategy = 'balanced' | 'max_rarity' | 'max_rating' | 'fill_collection' | 'strengthen_lineup' | 'cases_only' | 'drafts_only' | 'racer_only';

export interface SimAssumptions {
  route: 'route_160' | 'route_400';
  days: number; // simulation window
  profile: PlayerProfileId;
  choiceStrategy: ChoiceStrategy;
  seed: number;
}

export interface ChestRewardSummary {
  // abstracted rewards for comparison (counts)
  racerDiceGold: number;
  racerDiceSilver: number;
  racerDiceBronze: number;
  racerDiceWood: number;
  promotionPacks: number;
  ordinaryPacksFromCases: number;
  tacticalItems: number;
  identityItems: number; // cosmetic items gained (count)
  scoutDraftPicks: number; // total picks taken (abstract)
  caseDiceGold: number;
  caseDiceSilver: number;
  caseDiceBronze: number;
  caseDiceWood: number;
}

export interface SimResultRow {
  profile: PlayerProfileId;
  route: string;
  days: number;
  choiceStrategy: ChoiceStrategy;
  trials: number;
  // aggregates
  totalChests: number;
  chestsByLevel: Record<ChestLevel, number>;
  promotionsCount: number;
  additionalChestsCount: number;
  monthlyCapHits: number; // times cap reached (events)
  avgChestsPer30d: number;
  summary: ChestRewardSummary;
}
