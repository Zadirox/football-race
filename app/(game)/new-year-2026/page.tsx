import { Panel, Notice } from '@/components/ui/Panel';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { NewYear2026Story } from '@/components/new-year/NewYear2026Story';

export const dynamic = 'force-dynamic';

type StoryData = {
  profileId: string;
  year: 2026;
  timezone: 'Europe/Moscow';
  generatedAt: string;
  metrics: {
    predictionsTotal: number | null;
    exactScores: number | null;
    stepsForward: number | null;
    bestPlace: { place: number; gameDate: string } | null;
    packsOpened: number | null;
    cardsCollected: number | null;
    rarestCard: { name: string; rarity: string } | null;
    achievement: { title: string } | null;
  };
  available: {
    predictions: boolean;
    exactScores: boolean;
    stepsForward: boolean;
    bestPlace: boolean;
    packsOpened: boolean;
    cardsCollected: boolean;
    rarestCard: boolean;
    achievement: boolean;
    title: boolean;
  };
};

async function loadStory(profileId: string): Promise<StoryData> {
  const sql = db();
  const yearStart = '2026-01-01 00:00:00+03';
  const yearEndExclusive = '2027-01-01 00:00:00+03';

  let predictionsTotal: number | null = null;
  let exactScores: number | null = null;
  try {
    const [pred] = await sql<{ total: number | string; exact: number | string }[]>`
      select
        count(*)::int as total,
        count(*) filter (where p.is_exact = true)::int as exact
      from public.predictions p
      join public.prediction_questions q on q.id = p.question_id
      join public.matchdays md on md.id = q.matchday_id
      where p.profile_id = ${profileId}
        and p.submitted_at >= ${yearStart}::timestamptz
        and p.submitted_at < ${yearEndExclusive}::timestamptz
    `;
    predictionsTotal = Number(pred?.total ?? 0);
    exactScores = Number(pred?.exact ?? 0);
  } catch { /* hide metric */ }

  let stepsForward: number | null = null;
  // Not computed: no single reliable cross-version "steps forward" ledger confirmed for all seasons. Hide to avoid guess.

  let bestPlace: { place: number; gameDate: string } | null = null;
  // Not computed by default: leaderboard view name/rules vary by season version. Hide unless verified.

  let packsOpened: number | null = null;
  try {
    const [packs] = await sql<{ n: number | string }[]>`
      select count(*)::int as n
      from public.pack_openings po
      where po.profile_id = ${profileId}
        and po.opened_at >= ${yearStart}::timestamptz
        and po.opened_at < ${yearEndExclusive}::timestamptz
    `;
    packsOpened = Number(packs?.n ?? 0);
  } catch { /* hide metric */ }

  let cardsCollected: number | null = null;
  let rarestCard: { name: string; rarity: string } | null = null;
  try {
    const [cards] = await sql<{ n: number | string }[]>`
      select count(*)::int as n
      from public.card_instances ci
      where ci.owner_id = ${profileId}
        and ci.obtained_at >= ${yearStart}::timestamptz
        and ci.obtained_at < ${yearEndExclusive}::timestamptz
    `;
    cardsCollected = Number(cards?.n ?? 0);
    const rareRows = await sql<{ player_name: string; rarity: string }[]>`
      select c.player_name, c.rarity
      from public.card_instances ci
      join public.cards c on c.id = ci.card_id
      where ci.owner_id = ${profileId}
        and ci.obtained_at >= ${yearStart}::timestamptz
        and ci.obtained_at < ${yearEndExclusive}::timestamptz
      order by case c.rarity when 'legend' then 1 when 'epic' then 2 when 'rare' then 3 else 4 end, ci.obtained_at desc
      limit 1
    `;
    rarestCard = rareRows[0] ? { name: rareRows[0].player_name, rarity: rareRows[0].rarity } : null;
  } catch { /* hide metric */ }

  let achievement: { title: string } | null = null;
  try {
    const achRows = await sql<{ title: string }[]>`
      select a.title
      from public.player_achievements pa
      join public.achievements a on a.id = pa.achievement_id
      where pa.profile_id = ${profileId}
        and pa.granted_at >= ${yearStart}::timestamptz
        and pa.granted_at < ${yearEndExclusive}::timestamptz
      order by pa.granted_at desc
      limit 1
    `;
    achievement = achRows[0] ? { title: achRows[0].title } : null;
  } catch { /* hide metric */ }

  return {
    profileId,
    year: 2026,
    timezone: 'Europe/Moscow',
    generatedAt: new Date().toISOString(),
    metrics: {
      predictionsTotal,
      exactScores,
      stepsForward,
      bestPlace,
      packsOpened,
      cardsCollected,
      rarestCard,
      achievement,
    },
    available: {
      predictions: predictionsTotal !== null,
      exactScores: exactScores !== null,
      stepsForward: stepsForward !== null,
      bestPlace: !!bestPlace,
      packsOpened: packsOpened !== null,
      cardsCollected: cardsCollected !== null,
      rarestCard: !!rarestCard,
      achievement: !!achievement,
      title: false,
    },
  };
}

export default async function NewYear2026Page() {
  if (!hasDatabase()) {
    return <Panel title="Итоги 2026" size="wide"><Notice>База данных недоступна.</Notice></Panel>;
  }
  const viewer = await getViewer();
  if (!viewer) {
    return <Panel title="Итоги 2026" size="wide"><Notice tone="info">Войдите, чтобы увидеть свои итоги 2026 года.</Notice></Panel>;
  }

  try {
    const data = await loadStory(viewer.profileId);
    return (
      <Panel title="Итоги 2026" subtitle="Только подтверждённые данные за 2026 год (МСК). Без наград." size="wide">
        <NewYear2026Story data={data as any} />
      </Panel>
    );
  } catch (error) {
    console.error('[new-year-2026] failed', error);
    return <Panel title="Итоги 2026" size="wide"><Notice tone="warning">Не удалось собрать итоги. Попробуйте позже.</Notice></Panel>;
  }
}
