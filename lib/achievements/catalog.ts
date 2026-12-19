import { SECRET_HUNTER_ID, SECRET_HUNTER_METRIC } from '@/lib/game/winter-trials';
import type { AchievementDef, AchievementReward, AchievementTierDef } from './types';

/**
 * Phase 1 thresholds. Kept in one place so balancing changes are explicit and reviewable.
 */
export const THRESHOLDS = {
  predictions: {
    predictor: [1, 50, 150, 300],
    matchday_participant: [1, 5, 15, 30],
    sniper: [5, 20, 50, 100],
    exact_score: [1, 3, 10, 25],
    perfect_day: [1],
  },
  board: {
    traveler: [1, 50, 150, 300],
    risk_taker: [3, 10, 25, 50],
    survivor: [1],
    finisher: [1],
  },
  cards: {
    pack_opener: [1, 10, 30, 75],
    collector: [10, 30, 75, 150],
    rare_find: [1, 5, 15, 30],
    full_team: [1, 2, 4, 7],
  },
  lineups: {
    coach: [1, 10, 30, 75],
    tactician: [1, 5, 15, 30],
    perfect_bet: [1],
  },
  activity: {
    present: [2, 7, 14, 30],
    streak: [2, 5, 10, 20],
    season_veteran: [1],
  },
  competition: {
    podium: [1],
    champion: [1],
    climber: [1],
  },
  secret: {
    own_goal: [1],
    comeback_kid: [1],
    hat_trick_week: [1],
  },
} as const;

// Backward-compatible export name used by tests/scripts.
export const DRAFT_THRESHOLDS = THRESHOLDS;

const BADGE: AchievementReward = { kind: 'badge' };

function progressiveTiers(
  thresholds: readonly [number, number, number, number],
  goldReward: AchievementReward,
  diamondReward: AchievementReward,
): AchievementTierDef[] {
  return [
    { tier: 'bronze', threshold: thresholds[0], reward: BADGE },
    { tier: 'silver', threshold: thresholds[1], reward: BADGE },
    { tier: 'gold', threshold: thresholds[2], reward: goldReward },
    { tier: 'diamond', threshold: thresholds[3], reward: diamondReward },
  ];
}

function oneOffTier(
  tier: 'bronze' | 'silver' | 'gold' | 'diamond',
  threshold = 1,
  reward: AchievementReward = BADGE,
): AchievementTierDef[] {
  return [{ tier, threshold, reward }];
}

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  {
    id: SECRET_HUNTER_ID,
    category: 'secret',
    kind: 'progressive',
    scope: 'lifetime',
    secret: true,
    title: 'Охотник за секретами',
    description: 'Победите в восьми испытаниях Зимней столицы.',
    tiers: progressiveTiers([2, 4, 6, 8], BADGE, { kind: 'cosmetic', note: 'Похититель Рождества' }),
    retroactive: 'no',
    metric: SECRET_HUNTER_METRIC,
  },
  {
    id: 'new_year_2027_curfew_badge',
    category: 'activity',
    kind: 'one_off',
    scope: 'lifetime',
    secret: false,
    title: 'С Новым 2027 годом!',
    description: 'Зайдите в FootballRace во время Боя курантов (31 декабря 2026 — 2 января 2027, МСК).',
    tiers: oneOffTier('gold', 1, BADGE),
    retroactive: 'no',
    metric: 'new_year_2027_curfew_visit',
  },
  // Прогнозы и матчи
  {
    id: 'predictor',
    category: 'predictions',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Прогнозист',
    description: 'Сделайте прогнозы на матчи. Каждый отправленный ответ приближает к следующему уровню.',
    tiers: progressiveTiers(
      THRESHOLDS.predictions.predictor,
      { kind: 'points', amount: 25 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'predictions_made',
  },
  {
    id: 'matchday_participant',
    category: 'predictions',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Участник тура',
    description: 'Участвуйте в игровых днях: сделайте хотя бы один прогноз в туре, чтобы он засчитался.',
    tiers: progressiveTiers(
      THRESHOLDS.predictions.matchday_participant,
      { kind: 'points', amount: 20 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'matchdays_participated',
  },
  {
    id: 'sniper',
    category: 'predictions',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Снайпер',
    description: 'Давайте правильные ответы на вопросы игровых дней.',
    tiers: progressiveTiers(
      THRESHOLDS.predictions.sniper,
      { kind: 'points', amount: 30 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'correct_answers',
  },
  {
    id: 'exact_score',
    category: 'predictions',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Точный счёт',
    description: 'Угадайте точный счёт матча в вопросе на точный результат.',
    tiers: progressiveTiers(
      THRESHOLDS.predictions.exact_score,
      { kind: 'points', amount: 40 },
      { kind: 'valuable_pack', amount: 1 },
    ),
    retroactive: 'partial',
    metric: 'exact_score_hits',
  },
  {
    id: 'perfect_day',
    category: 'predictions',
    kind: 'one_off',
    scope: 'lifetime',
    secret: false,
    title: 'Идеальный день',
    description: 'Ответьте правильно на все вопросы в одном игровом дне. Засчитывается, если в дне было не меньше 5 вопросов.',
    tiers: oneOffTier('gold', THRESHOLDS.predictions.perfect_day[0], {
      kind: 'points',
      amount: 50,
    }),
    retroactive: 'no',
    metric: 'perfect_matchdays',
  },

  // Поле и события
  {
    id: 'traveler',
    category: 'board',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Путешественник',
    description: 'Делайте ходы по игровому полю после бросков кубика.',
    tiers: progressiveTiers(
      THRESHOLDS.board.traveler,
      { kind: 'points', amount: 20 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'board_moves',
  },
  {
    id: 'risk_taker',
    category: 'board',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Рисковый',
    description: 'Попадайте на рискованные клетки и клетки-ловушки на поле.',
    tiers: progressiveTiers(
      THRESHOLDS.board.risk_taker,
      { kind: 'points', amount: 20 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'partial',
    metric: 'risk_cells_landed',
  },
  {
    id: 'survivor',
    category: 'board',
    kind: 'one_off',
    scope: 'seasonal',
    secret: false,
    title: 'Выживший',
    description: 'Попадите на рискованную или штрафную клетку в сезоне и всё равно дойдите до финиша этого сезона.',
    tiers: oneOffTier('gold', THRESHOLDS.board.survivor[0], {
      kind: 'points',
      amount: 40,
    }),
    retroactive: 'no',
    metric: 'negative_recoveries',
  },
  {
    id: 'finisher',
    category: 'board',
    kind: 'one_off',
    scope: 'seasonal',
    secret: false,
    title: 'Финишёр',
    description: 'Дойдите до финиша сезона.',
    tiers: oneOffTier('diamond', THRESHOLDS.board.finisher[0], {
      kind: 'valuable_pack',
      amount: 1,
    }),
    retroactive: 'yes',
    metric: 'season_finished',
  },

  // Карточки и паки
  {
    id: 'pack_opener',
    category: 'cards',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Открыватель паков',
    description: 'Открывайте паки с карточками.',
    tiers: progressiveTiers(
      THRESHOLDS.cards.pack_opener,
      { kind: 'points', amount: 20 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'packs_opened',
  },
  {
    id: 'collector',
    category: 'cards',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Коллекционер',
    description: 'Собирайте карточки в свою коллекцию.',
    tiers: progressiveTiers(
      THRESHOLDS.cards.collector,
      { kind: 'points', amount: 30 },
      { kind: 'valuable_pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'cards_collected',
  },
  {
    id: 'rare_find',
    category: 'cards',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Редкая находка',
    description: 'Получайте эпические и легендарные карточки.',
    tiers: progressiveTiers(
      THRESHOLDS.cards.rare_find,
      { kind: 'points', amount: 35 },
      { kind: 'valuable_pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'epic_legend_cards_obtained',
  },
  {
    id: 'full_team',
    category: 'cards',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Полная команда',
    description:
      'Соберите 11 карточек одной команды с разными основными ролями: вратарь, защита, полузащита и атака. Если в игре у команды меньше 11 карточек, соберите всех доступных игроков этой команды и все доступные роли.',
    tiers: progressiveTiers(
      THRESHOLDS.cards.full_team,
      { kind: 'points', amount: 50 },
      { kind: 'valuable_pack', amount: 1 },
    ),
    retroactive: 'partial',
    metric: 'full_teams_completed',
  },

  // Составы и бонусы
  {
    id: 'coach',
    category: 'lineups',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Тренер',
    description: 'Сохраняйте составы на матчи.',
    tiers: progressiveTiers(
      THRESHOLDS.lineups.coach,
      { kind: 'points', amount: 20 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'lineups_saved',
  },
  {
    id: 'tactician',
    category: 'lineups',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'Тактик',
    description: 'Получайте бонусы за карточки в составах, которые сработали в матче.',
    tiers: progressiveTiers(
      THRESHOLDS.lineups.tactician,
      { kind: 'points', amount: 30 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'partial',
    metric: 'lineup_bonuses_received',
  },
  {
    id: 'perfect_bet',
    category: 'lineups',
    kind: 'one_off',
    scope: 'lifetime',
    secret: false,
    title: 'Идеальная ставка',
    description: 'Соберите состав на матч, где бонус получили все выбранные карточки.',
    tiers: oneOffTier('gold', THRESHOLDS.lineups.perfect_bet[0], {
      kind: 'points',
      amount: 50,
    }),
    retroactive: 'partial',
    metric: 'max_lineup_bonus_received',
  },

  // Активность и сезон
  {
    id: 'present',
    category: 'activity',
    kind: 'progressive',
    scope: 'lifetime',
    secret: false,
    title: 'На связи',
    description: 'Проявляйте активность в разных игровых днях.',
    tiers: progressiveTiers(
      THRESHOLDS.activity.present,
      { kind: 'points', amount: 20 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'yes',
    metric: 'active_matchdays',
  },
  {
    id: 'streak',
    category: 'activity',
    kind: 'progressive',
    scope: 'seasonal',
    secret: false,
    title: 'Серия',
    description: 'Будьте активны несколько игровых дней подряд в одном сезоне.',
    tiers: progressiveTiers(
      THRESHOLDS.activity.streak,
      { kind: 'points', amount: 25 },
      { kind: 'pack', amount: 1 },
    ),
    retroactive: 'no',
    metric: 'consecutive_active_matchdays',
  },
  {
    id: 'season_veteran',
    category: 'activity',
    kind: 'one_off',
    scope: 'seasonal',
    secret: false,
    title: 'Ветеран сезона',
    description: 'Примите участие в большинстве игровых дней сезона.',
    tiers: oneOffTier('diamond', THRESHOLDS.activity.season_veteran[0], {
      kind: 'valuable_pack',
      amount: 1,
    }),
    retroactive: 'partial',
    metric: 'season_participation_majority',
  },

  // Соревнование и рейтинг
  {
    id: 'podium',
    category: 'competition',
    kind: 'one_off',
    scope: 'seasonal',
    secret: false,
    title: 'Подиум',
    description: 'Завершите сезон в тройке лучших игроков.',
    tiers: oneOffTier('gold', THRESHOLDS.competition.podium[0], {
      kind: 'points',
      amount: 40,
    }),
    retroactive: 'partial',
    metric: 'top3_finishes',
  },
  {
    id: 'champion',
    category: 'competition',
    kind: 'one_off',
    scope: 'seasonal',
    secret: false,
    title: 'Чемпион',
    description: 'Завершите сезон на первом месте.',
    tiers: oneOffTier('diamond', THRESHOLDS.competition.champion[0], {
      kind: 'cosmetic',
    }),
    retroactive: 'yes',
    metric: 'season_first_place',
  },
  {
    id: 'climber',
    category: 'competition',
    kind: 'one_off',
    scope: 'seasonal',
    secret: false,
    title: 'Скалолаз',
    description: 'Поднимитесь заметно выше в рейтинге сезона. Автоматический подсчёт этого достижения появится чуть позже.',
    tiers: oneOffTier('gold', THRESHOLDS.competition.climber[0], {
      kind: 'points',
      amount: 40,
    }),
    retroactive: 'no',
    metric: 'rating_climb',
  },

  // Секретные
  {
    id: 'secret_own_goal',
    category: 'secret',
    kind: 'one_off',
    scope: 'lifetime',
    secret: true,
    title: 'День наоборот',
    description: 'Ответьте минимум на 5 вопросов в одном игровом дне и не угадайте ни одного.',
    tiers: oneOffTier('silver', THRESHOLDS.secret.own_goal[0], {
      kind: 'badge',
    }),
    retroactive: 'no',
    metric: 'secret_own_goal',
  },
  {
    id: 'secret_comeback_kid',
    category: 'secret',
    kind: 'one_off',
    scope: 'seasonal',
    secret: true,
    title: 'Камбэк',
    description: 'После игрового дня без правильных ответов (минимум 3 ответа) наберите 3 или больше правильных ответов в следующем игровом дне.',
    tiers: oneOffTier('gold', THRESHOLDS.secret.comeback_kid[0], {
      kind: 'points',
      amount: 30,
    }),
    retroactive: 'no',
    metric: 'secret_comeback_kid',
  },
  {
    id: 'secret_hat_trick_week',
    category: 'secret',
    kind: 'one_off',
    scope: 'lifetime',
    secret: true,
    title: 'Два точных',
    description: 'Угадайте два точных счёта в одном игровом дне.',
    tiers: oneOffTier('diamond', THRESHOLDS.secret.hat_trick_week[0], {
      kind: 'cosmetic',
    }),
    retroactive: 'no',
    metric: 'secret_hat_trick_week',
  },
];
