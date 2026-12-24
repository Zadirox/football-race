import type { PerformancePosition } from '@/lib/bonus2/performance/types';

export type TeamOfWeekStatus = 'final' | 'insufficient_data';

export type TeamOfWeekPlayer = {
  playerKey: string;
  /** Канонический идентификатор для сопоставления (provider/canonical key; не имя). */
  canonicalPlayerId: string;
  playerName: string;
  teamName: string | null;
  position: PerformancePosition;
  confirmedMatches: number;
  totalMinutes: number;
  avgPerformanceMultiplier: number;
  score: number;
  scoreBreakdown: {
    performance: number;
    minutes: number;
    matches: number;
  };
  matchLabels: string[];
};

export type TeamOfWeekSlot = {
  slot: 'GK' | 'LB' | 'CB1' | 'CB2' | 'RB' | 'LM' | 'CM' | 'RM' | 'LW' | 'ST' | 'RW';
  position: PerformancePosition;
  label: string;
  player: TeamOfWeekPlayer | null;
};

export type TeamOfWeekWeek = {
  weekKey: string; // Monday date YYYY-MM-DD in MSK
  label: string;
  periodStartMsk: string;
  periodEndMsk: string;
  proposedPublicationMsk: string;
  status: TeamOfWeekStatus;
  formation: '4-3-3';
  slots: TeamOfWeekSlot[];
  totalConfirmedCandidates: number;
  /** Отдельная проверка полноты статистического покрытия недели (не число кандидатов). */
  coverageStatus: 'confirmed_complete' | 'incomplete' | 'unknown';
  coverageNote: string;
  note: string;
};

export type TeamOfWeekPayload = {
  generatedAt: string;
  source: 'cached_fixture' | 'real';
  sourceLabel: string;
  criteriaVersion: string;
  criteriaStatus: 'proposed_pending_owner_approval' | 'approved' | 'rejected';
  criteriaSummary: string[];
  criteriaFormula: string;
  weeks: TeamOfWeekWeek[]; // newest first
};
