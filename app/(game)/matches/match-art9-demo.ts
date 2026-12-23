/**
 * ART-7.5: воспроизводим только явно обозначенный демонстрационный протокол.
 * Используется исключительно при snapshot.demo && !hasDatabase().
 * Не связан с расчётами, событиями начислений, профилем и реальными матчами.
 */
import type { LineupSlotView, MatchView, MatchStatsView, OwnedCardView } from '@/lib/types';

type DemoPlayer = {
  id: string;
  rating: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  award: number | null;
  multiplier: 1 | 1.5 | 2 | null;
  reason: string;
  events: [string, string][];
};
export type DemoMatchMeta = {
  round: string;
  status: 'confirmed' | 'review' | 'upcoming';
  homeShort: string;
  awayShort: string;
  homeColor: string;
  awayColor: string;
  shots: [number, number] | null;
  players: DemoPlayer[];
};

const cards = {
  haaland: ['Эрлинг Холанд', 'Манчестер Сити', 'ФРВ', 'legend', 91, 'FWD'],
  saka: ['Букайо Сака', 'Арсенал', 'ПВ', 'epic', 87, 'FWD'],
  mbappe: ['Килиан Мбаппе', 'Реал Мадрид', 'ФРВ', 'legend', 91, 'FWD'],
  pedri: ['Педри', 'Барселона', 'ЦП', 'legend', 90, 'MID'],
} as const;
type DemoCardId = keyof typeof cards;

function buildCard(id: DemoCardId): OwnedCardView {
  const [playerName, clubName, position, rarity, rating, roleGroup] = cards[id];
  return { id, instanceId: 'demo-card-' + id, setId: 'art75-demo', setKind: 'club', playerName,
    nationalTeam: clubName, clubName, position, rarity, rating, roleGroup,
    photoUrl: '/assets/art5/analytics/people/' + id + '.webp', obtainedAt: '2026-12-01T00:00:00Z' };
}

const emptyStats: MatchStatsView = {
  htHomeScore: null, htAwayScore: null, cornersHome: null, cornersAway: null,
  yellowCardsHome: null, yellowCardsAway: null, redCardsHome: null, redCardsAway: null,
  possessionHome: null, possessionAway: null, shotsOnTargetHome: null, shotsOnTargetAway: null,
};
const stats = (possession: [number, number], shotsOnTarget: [number, number], corners: [number, number]): MatchStatsView => ({
  ...emptyStats, possessionHome: possession[0], possessionAway: possession[1], shotsOnTargetHome: shotsOnTarget[0],
  shotsOnTargetAway: shotsOnTarget[1], cornersHome: corners[0], cornersAway: corners[1],
});
const crest = (slug: string) => '/assets/art5/match-center/crests/' + slug + '.png';

export const ART9_DEMO_MATCHES: MatchView[] = [
  { id: 'city-arsenal', leagueCode: 'PL', leagueTitle: 'Премьер-лига', homeName: 'Манчестер Сити', homeLogo: crest('manchester-city'),
    awayName: 'Арсенал', awayLogo: crest('arsenal'), kickoffUtc: '2026-12-18T18:00:00Z', status: 'FT',
    homeScore: 3, awayScore: 1, minute: null, stats: stats([58, 42], [7, 3], [6, 4]),
    questionCount: 0, myAnswered: 0, inPredictions: false },
  { id: 'madrid-barcelona', leagueCode: 'UCL', leagueTitle: 'Лига чемпионов', homeName: 'Реал Мадрид', homeLogo: crest('real-madrid'),
    awayName: 'Барселона', awayLogo: crest('barcelona'), kickoffUtc: '2026-12-10T20:00:00Z', status: 'FT',
    homeScore: 2, awayScore: 2, minute: null, stats: stats([47, 53], [5, 5], [4, 6]),
    questionCount: 0, myAnswered: 0, inPredictions: false },
  { id: 'arsenal-barcelona', leagueCode: 'UCL', leagueTitle: 'Лига чемпионов', homeName: 'Арсенал', homeLogo: crest('arsenal'),
    awayName: 'Барселона', awayLogo: crest('barcelona'), kickoffUtc: '2026-12-21T16:30:00Z', status: 'NS',
    homeScore: null, awayScore: null, minute: null, stats: emptyStats,
    questionCount: 0, myAnswered: 0, inPredictions: false },
];

export const ART9_DEMO_MATCH_META: Record<string, DemoMatchMeta> = {
  'city-arsenal': { round: 'Тур 17', status: 'confirmed', homeShort: 'MCI', awayShort: 'ARS', homeColor: '#87d7ff', awayColor: '#fb656b',
    shots: [15, 9], players: [
      { id: 'haaland', rating: 8.0, minutes: 90, goals: 2, assists: 0, shots: 3, award: 100, multiplier: 2,
        reason: 'Два гола и оценка 8,0. Множитель указан в демонстрационном отчёте.', events: [['29′', 'Открыл счёт'], ['67′', 'Забил второй мяч'], ['90′', 'Матч завершён']] },
      { id: 'saka', rating: 7.4, minutes: 90, goals: 0, assists: 1, shots: 1, award: 50, multiplier: 1,
        reason: 'Голевая передача. Начисление за выступление указано в демонстрационном отчёте.', events: [['55′', 'Отдал голевую передачу'], ['90′', 'Матч завершён']] },
    ] },
  'madrid-barcelona': { round: 'Тур 6', status: 'review', homeShort: 'RMA', awayShort: 'BAR', homeColor: '#cfbcff', awayColor: '#fa6a70',
    shots: [12, 13], players: [
      { id: 'mbappe', rating: 7.8, minutes: 90, goals: 1, assists: 0, shots: 2, award: null, multiplier: null,
        reason: 'Статистика доступна предварительно. Множитель и очки появятся после подтверждения отчёта.', events: [['22′', 'Забил гол'], ['90′', 'Ожидает проверки']] },
      { id: 'pedri', rating: 7.6, minutes: 90, goals: 1, assists: 0, shots: 2, award: null, multiplier: null,
        reason: 'Голевой эпизод отображается предварительно. Начислений пока нет.', events: [['51′', 'Забил гол'], ['90′', 'Ожидает проверки']] },
    ] },
  'arsenal-barcelona': { round: 'Тур 7', status: 'upcoming', homeShort: 'ARS', awayShort: 'BAR', homeColor: '#fb656b', awayColor: '#ef8195',
    shots: null, players: [] },
};

export const ART9_DEMO_LINEUPS: Record<string, LineupSlotView[]> = Object.fromEntries(
  ART9_DEMO_MATCHES.map(match => [match.id, (ART9_DEMO_MATCH_META[match.id]?.players ?? []).map((p, index): LineupSlotView => ({
    matchId: match.id, slot: index === 0 ? 'OF1' : 'OF2', card: buildCard(p.id as DemoCardId),
    bonusAwarded: p.award !== null, bonusPoints: p.award, performanceMultiplier: p.multiplier,
    // История демонстрации никогда не эмитит событие начисления.
    bonusEventId: null, bonusAwardedAt: null, compensationMultiplier: null,
  }))]),
);
