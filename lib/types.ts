/**
 * Типы представления: ровно то, что нужно экранам.
 * Никаких строк БД наружу — сервер собирает snapshot один раз.
 */

import type { CellKind } from '@/lib/game/board';
import type { DiceTier } from '@/lib/game/dice';
import type { WinterMapCosmeticLoadout } from '@/lib/game/winter-cosmetics-map';
import type { WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';
import type { TacticalItem } from '@/lib/game/tactical-inventory';
import type { ActiveEffect } from '@/lib/game/engine';
import type {
  AchievementCategory,
  AchievementKind,
  AchievementRewardKind,
  AchievementScope,
  AchievementTier,
} from '@/lib/achievements/types';

export type Role = 'admin' | 'player' | 'spectator';
export type CardRarity = 'common' | 'rare' | 'epic' | 'legend';
export type CardRoleGroup = 'GK' | 'DEF' | 'MID' | 'FWD';
export type LineupSlotKind = 'GK' | 'OF1' | 'OF2';
export type PackGrantSource = 'admin' | 'matchday' | 'cell' | 'triumph_chest' | 'secret_wish';

export type QuestionOptionView = { key: string; label: string };

export type CardSetKind = 'national' | 'club';

export type FavoriteRef = {
  id: string;
  name: string;
};

export type PlayerView = {
  profileId: string;
  nickname: string;
  avatarUrl: string | null;
  role: Role;
  position: number;
  finishedAt: string | null;
  points: number;
  answered: number;
  correct: number;
  effects: ActiveEffect[];
  dice: Record<DiceTier, number>;
  /** Optional server-verified equipped renderer keys; no client mutator. */
  winterCosmetics?: WinterMapCosmeticLoadout;
  /** Optional server-verified equipped ART-12 collection; never inferred from wish/fixture. */
  christmasEquipment?: import('@/lib/secret-wish/identity').ChristmasEquipment;
  /** Что игрок сделал последним — для мини-профиля. */
  lastAction: string | null;
  isMe: boolean;
  favoriteClub: FavoriteRef | null;
  favoriteNationalTeam: FavoriteRef | null;
  favoritePlayer: FavoriteRef | null;
};

export type MatchStatsView = {
  htHomeScore: number | null;
  htAwayScore: number | null;
  cornersHome: number | null;
  cornersAway: number | null;
  yellowCardsHome: number | null;
  yellowCardsAway: number | null;
  redCardsHome: number | null;
  redCardsAway: number | null;
  possessionHome: number | null;
  possessionAway: number | null;
  shotsOnTargetHome: number | null;
  shotsOnTargetAway: number | null;
};

export type MatchView = {
  id: string;
  leagueCode: string;
  leagueTitle: string;
  homeName: string;
  homeLogo: string | null;
  awayName: string;
  awayLogo: string | null;
  kickoffUtc: string;
  status: 'NS' | 'LIVE' | 'HT' | 'FT' | 'PST' | 'CANC' | 'ABD';
  minute: number | null;
  homeScore: number | null;
  awayScore: number | null;
  questionCount: number;
  myAnswered: number;
  inPredictions: boolean;
  stats: MatchStatsView;
};

export type QuestionView = {
  id: string;
  matchId: string;
  kind: 'choice' | 'yes_no' | 'exact_score';
  prompt: string;
  options: QuestionOptionView[];
  isBonus: boolean;
  locksAt: string;
  status: 'open' | 'locked' | 'resolved' | 'void';
  correctOption: string | null;
  myChoice: string | null;
  /** Сколько игроков выбрали каждый вариант — после лока. */
  distribution: Record<string, number> | null;
  /** Правило вопроса для live-индикации выполнения условия. */
  rule: unknown;
};

export type CellView = {
  idx: number;
  kind: CellKind;
  mechanicCode: string | null;
};

export type ActivityView = {
  id: string;
  kind: 'roll' | 'positive' | 'negative' | 'neutral' | 'system' | 'reward';
  message: string;
  createdAt: string;
};

export type MatchdayView = {
  id: string;
  gameDate: string;
  opensAt: string;
  closesAt: string;
  status: 'scheduled' | 'locked' | 'live' | 'resolving' | 'closed';
  qTotal: number | null;
};

export type ClosedMatchdayOption = Pick<MatchdayView, 'id' | 'gameDate' | 'status' | 'qTotal'> & {
  closesAt: string;
};

export type SeasonView = {
  id: string;
  slug: string;
  title: string;
  routeVersion?: 'large-season-v1';
  status: 'draft' | 'active' | 'finished';
  startsOn: string;
  endsOn: string;
};

export type MeView = {
  profileId: string;
  nickname: string;
  role: Role;
  /** Зритель тоже смотрит, но не играет. */
  isPlayer: boolean;
};

export type PendingChoiceView = {
  id: string;
  eventId: string | null;
  kind:
    | 'var'
    | 'passage'
    | 'locker'
    | 'tactics'
    | 'second_chance'
    | 'pack_choice'
    | 'penalty'
    | 'dribble'
    | 'super_sub'
    | 'corner'
    | 'foul'
    | 'red_var'
    | 'attack_break'
    | 'last_minute'
    | 'rematch'
    | 'simulation'
    | 'gentleman'
    | 'training_base'
    | 'guess_player'
    | 'fan_sector'
    | 'coach_contract';
  payload: Record<string, unknown>;
  expiresAt: string;
};

export type MatchdayResultView = {
  matchdayId: string;
  gameDate: string;
  profileId: string;
  nickname: string;
  avatarUrl?: string | null;
  answered: number;
  correct: number;
  total: number;
  bonusHit: boolean;
  dieTier: 'wood' | 'bronze' | 'silver' | 'gold' | null;
  rank?: number;
};

export type MyLastClosedDayResult = MatchdayResultView & {
  matchday: MatchdayView;
};

export type WinterBoardView = {
  version: string;
  chapter: 2;
  cells: CellView[];
};

export type PromotionOfferView = {
  seasonId: string;
  chapter: number;
  division: 'professional' | 'master' | 'elite' | 'legend';
  dice: Partial<Record<DiceTier, number>>;
};

export type WinterArrivalView = {
  kind: 'own-first-entry';
  entryId: string;
  chapter: 2;
  seasonId: string;
} | {
  kind: 'already-visited' | 'visitor' | 'unavailable';
  chapter: 2;
};

export type SeasonSnapshot = {
  equippedWinterAuraIds?: string[];
  /** Optional complete own read model for the client collection. No client authority. */
  myWinterEquipment?: WinterEquipmentSnapshot;
  tacticalInventories?: Record<string, TacticalItem[]>;
  tacticalState?: {
    autoShieldEnabled: boolean;
    manualUsesIn24h: number;
    manualLimitRemaining: number;
    canUseManualNow: boolean;
    lastCompletedRollAt: string | null;
    lastManualUseAt: string | null;
    rollIntervalBlocked: boolean;
    notifications: Array<{ id: string; item: string; kind: string; message: string; createdAt: string; seenAt: string | null }>;
    history: Array<{ id: string; profileId: string; item: string; actionKind: string; status: string; createdAt: string; targetProfileId: string | null; details: Record<string, unknown> }>;
    appliedCounts: Record<string, number>;
  };
  winterTrialDiscoveries?: string[];
  /** Own Chapter II arrival state; personal to the authenticated viewer. */
  myWinterArrival?: WinterArrivalView;
  myWinterPass?: import('@/lib/game/winter-pass-calendar').WinterPassView | null;
  season: SeasonView;
  winterBoard?: WinterBoardView;
  myPromotionOffers?: PromotionOfferView[];
  players: PlayerView[];
  cells: CellView[];
  matchday: MatchdayView | null;
  matches: MatchView[];
  questions: QuestionView[];
  activity: ActivityView[];
  ratingsSeed: {
    profileId: string;
    nickname: string;
    position: number;
    finishedAt: string | null;
    points: number;
    answered: number;
    correct: number;
  }[];
  me: MeView | null;
  pending: PendingChoiceView | null;
  /** Итог последнего закрытого дня для текущего игрока (для сводки и отметки про кубик). */
  myLastClosedDayResult: MyLastClosedDayResult | null;
  /** Топ участников последнего закрытого дня (для контекста сводки). */
  lastClosedDayTop: MatchdayResultView[];
  /** Недавние закрытые дни (для просмотра результатов предиктов). */
  closedMatchdays: ClosedMatchdayOption[];
  serverNow: string;
  /** DB unavailable / stale fallback. */
  degraded?: boolean;
  /** Demo mode: DB not configured. */
  demo: boolean;
};

export type CardTemplateView = {
  id: string;
  playerName: string;
  /** Display team label (national team name or club name). */
  nationalTeam: string;
  nationalTeamSlug?: string | null;
  clubId?: string | null;
  clubName?: string | null;
  setId: string;
  setKind: CardSetKind;
  roleGroup: CardRoleGroup;
  /** Specific position code/name (e.g. ЛВ, ЦЗ). */
  position: string | null;
  rating: number;
  photoUrl: string | null;
  rarity: CardRarity;
};

export type OwnedCardView = CardTemplateView & {
  instanceId: string;
  obtainedAt: string;
  /** ART-12: read-only cosmetic edition; does not change rarity, template or stats. */
  christmasIcon?: { ownerLabel: string; date: string; dreamTransferArt?: {schema:1;assetKey:string;effect:'secret'} };
};

export type PackGrantView = {
  id: string;
  packId: string;
  setId: string;
  setKind: CardSetKind;
  packTitle: string;
  source: PackGrantSource;
  createdAt: string;
};

export type PackOpenResultView = {
  grantId: string;
  /** Cards received in this opening (1–2 for A+; empty when none left). */
  cards: OwnedCardView[];
  /** Legacy convenience: first card or null. */
  card: OwnedCardView | null;
  collectionComplete?: boolean;
};

export type LineupSlotView = {
  matchId: string;
  slot: LineupSlotKind;
  card: OwnedCardView | null;
  bonusPoints?: number | null;
  bonusAwarded?: boolean;
  bonusMethod?: 'auto' | 'manual' | null;
  /** Stable server event id for dedupe/notifications (lineup_card_results.id or score_event id). */
  bonusEventId?: string | null;
  performanceStats?: { rating:number|null; minutes:number|null; goals:number|null; assists:number|null; shots:number|null; stable:boolean } | null;
  /** Confirmed performance multiplier from server evaluation (1/1.5/2). Separate from compensation. */
  performanceMultiplier?: number | null;
  /** Compensation coefficient from compensation award (separate from performance multiplier). */
  compensationMultiplier?: number | null;
  /** ISO timestamp when bonus was awarded/confirmed (if known). */
  bonusAwardedAt?: string | null;
  /** Source contour for display/debug. */
  bonusSource?: 'legacy' | 'unified' | 'mixed' | null;
};

export type MatchLineupView = {
  matchId: string;
  matchdayId?: string | null;
  leagueCode?: string | null;
  homeName: string;
  homeLogo?: string | null;
  awayName: string;
  awayLogo?: string | null;
  kickoffUtc: string;
  status: MatchView['status'];
  locked: boolean;
  slots: LineupSlotView[];
};

export type CardBonusReportSource = 'batch' | 'historical';

export type CardBonusReportItemView = {
  basePoints?: number | null;
  playerKey?: string;
  performanceMultiplier?: number | null;
  compensationMultiplier?: number | null;
  reportId: string;
  profileId: string;
  lineupSlotId: string;
  matchId: string;
  awarded: boolean;
  points: number;
  cardName: string;
  cardPhotoUrl: string | null;
  cardTeamName: string | null;
  slot: LineupSlotKind;
  roleGroup: CardRoleGroup;
  rarity: CardRarity;
  rating: number;
  homeTeamName: string;
  awayTeamName: string;
  kickoffAt: string;
  source: CardBonusReportSource;
  createdAt: string;
  seenAt?: string | null;
  isNew?: boolean;
};

export type CardBonusReportView = {
  reportId: string;
  createdAt: string;
  source: CardBonusReportSource;
  totalPoints: number;
  awardedCount: number;
  items: CardBonusReportItemView[];
};

export type CardBonusReportsStateView = {
  unseenCount: number;
  reports: CardBonusReportView[];
};

export type AdminCardBonusBatchResultView = {
  reportId: string;
  processedCount: number;
  awardedCount: number;
  noPointsCount: number;
  totalPointsAwarded: number;
  playersAffected: number;
  items: CardBonusReportItemView[];
};

export type {
  AchievementCategory,
  AchievementDef,
  AchievementKind,
  AchievementReward,
  AchievementRewardKind,
  AchievementScope,
  AchievementTier,
  AchievementTierDef,
} from '@/lib/achievements/types';

export type AchievementPrivacyMode = 'public' | 'hidden' | 'showcase_only';

export type AchievementRewardView = {
  kind: AchievementRewardKind;
  amount?: number;
  note?: string;
};

export type AchievementTierStateView = {
  tier: AchievementTier;
  threshold: number;
  reward: AchievementRewardView;
  earned: boolean;
  earnedAt: string | null;
};

export type AchievementItemView = {
  id: string;
  category: AchievementCategory;
  kind: AchievementKind;
  scope: AchievementScope;
  secret: boolean;
  title: string;
  description: string;
  metric: string;
  retroactive: 'yes' | 'no' | 'partial';
  progress: number;
  highestTier: AchievementTier | null;
  tiers: AchievementTierStateView[];
  unlockedAt: string | null;
  isNew: boolean;
};

export type AchievementGrantView = {
  id: string;
  achievementId: string;
  tier: AchievementTier;
  seasonId: string | null;
  reward: AchievementRewardView;
  grantedAt: string;
  seenAt: string | null;
  isNew: boolean;
};

export type AchievementsStateView = {
  profileId: string;
  viewerId: string | null;
  canView: boolean;
  privacyMode: AchievementPrivacyMode;
  isOwner: boolean;
  unseenCount: number;
  achievements: AchievementItemView[];
  recentGrants: AchievementGrantView[];
};
