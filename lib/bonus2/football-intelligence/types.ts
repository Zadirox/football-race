import type { PerformancePosition, BonusLevel, CardRarity } from '@/lib/bonus2/performance/types';

export type FormStatus = 'confirmed' | 'preliminary' | 'missing' | 'not_participated';

export type PlayerMatchFormEntry = {
  matchKey: string;
  matchLabel: string;
  opponent: string | null;
  playedAt: string | null; // ISO
  status: FormStatus;
  minutesPlayed: number | null;
  goals?: number | null; assists?: number | null; shots?: number | null;
  rating: number | null;
  position: PerformancePosition;
  performanceLevel: BonusLevel | null;
  performanceMultiplier: number | null;
  provisional: boolean;
  note: string | null;
};

export type FormTrend = 'up' | 'down' | 'stable' | 'unknown';

export type PositionEfficiencyIndicator = {
  key: string;
  label: string;
  value: number | null;
  unit?: string;
  hint?: string;
};

export type PlayerFormSummary = {
  instanceIds?: string[];
  playerKey: string;
  playerName: string;
  teamName: string | null;
  position: PerformancePosition;
  rarity: CardRarity | null;
  lastMatches: PlayerMatchFormEntry[]; // up to 5, newest first
  averageRating: number | null;
  ratingMatchesCount: number;
  trend: FormTrend;
  trendLabel: string;
  multipliersHistory: Array<{ matchLabel: string; multiplier: number | null; provisional: boolean; status: FormStatus }>;
  positionIndicators: PositionEfficiencyIndicator[];
  dataStatus: 'ok' | 'partial' | 'no_confirmed_data';
  dataNotice: string;
};

export type CardAccrualHistoryItem = {
  id: string;
  playerKey: string;
  playerName: string;
  teamName: string | null;
  position: PerformancePosition;
  rarity: CardRarity;
  matchKey: string;
  matchLabel: string;
  opponent: string | null;
  playedAt: string | null;
  basePoints: number;
  performanceMultiplier: number | null;
  performanceReason: string;
  compensationMultiplier: number | null;
  finalPoints: number | null;
  status: 'final' | 'preliminary' | 'pending_unknown' | 'manual_review' | 'not_participated' | 'correction';
  correctionNote: string | null;
  source: 'cached_fixture' | 'real' | 'historical';
};

export type PersonalReports = {
  bestPlayers: Array<{ playerKey: string; playerName: string; position: PerformancePosition; totalFinalPoints: number; avgMultiplier: number | null; confirmedMatches: number }>;
  lineupEfficiency: {
    finalizedSlots: number;
    totalBasePoints: number;
    totalFinalPoints: number;
    avgMultiplier: number | null;
    note: string;
  };
  bonusPointsByPosition: Array<{ position: PerformancePosition; points: number; finalizedSlots: number }>;
  multiplierDistribution: Array<{ level: string; count: number }>;
  stability: Array<{ playerKey: string; playerName: string; volatility: number | null; label: string }>;
  positionHistory: Array<{ position: PerformancePosition; matches: number; avgMultiplier: number | null; totalPoints: number }>;
  factsLabel: string;
};

export type ScoutingRecommendation = {
  playerKey: string;
  playerName: string;
  teamName: string | null;
  position: PerformancePosition;
  reason: string;
  confidence: 'low' | 'medium' | 'high';
  upcomingMatch: { matchKey: string; label: string; kickoffAt: string | null } | null;
  suggestedSlot: 'GK' | 'OF1' | 'OF2' | null;
  formTrend: FormTrend;
  avgMultiplier: number | null;
  hasConfirmedData: boolean;
};

export type ScoutingReport = {
  upcoming: ScoutingRecommendation[];
  bySlot: {
    GK: ScoutingRecommendation[];
    OF1: ScoutingRecommendation[];
    OF2: ScoutingRecommendation[];
  };
  disclaimer: string;
  dataStatus: 'ok' | 'partial' | 'no_confirmed_data';
};

export type FootballIntelligencePayload = {
  generatedAt: string;
  source: 'cached_fixture' | 'real';
  sourceLabel: string;
  forms: PlayerFormSummary[];
  accrualHistory: CardAccrualHistoryItem[];
  reports: PersonalReports;
  scouting: ScoutingReport;
};
