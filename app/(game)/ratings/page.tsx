import { Suspense } from 'react';
import { Panel } from '@/components/ui/Panel';
import { RatingsClient } from './RatingsClient';
import { buildRatings } from '@/lib/game/scoring';
import { loadSeasonSnapshot } from '@/lib/repo/season';
import {
  demoClosedMatchdays,
  demoMatchdayResults,
  loadClosedMatchdays,
  loadMatchdayResults,
} from '@/lib/repo/matchday-results';

async function RatingsContent({ searchParams }: { searchParams?: Promise<{ day?: string }> }) {
  const snapshot = await loadSeasonSnapshot();
  const rows = buildRatings(snapshot.ratingsSeed);
  const params = (await searchParams) ?? {};
  const closedDays = snapshot.demo
    ? demoClosedMatchdays(snapshot)
    : await loadClosedMatchdays(snapshot.season.id);

  const selectedDayId =
    (params.day && closedDays.some((d) => d.id === params.day) ? params.day : null) ?? closedDays[0]?.id ?? null;

  const dayResults = selectedDayId
    ? snapshot.demo
      ? demoMatchdayResults(snapshot, selectedDayId)
      : await loadMatchdayResults(snapshot.season.id, selectedDayId)
    : [];

  return (
    <RatingsClient
      rows={rows}
      meId={snapshot.me?.profileId ?? null}
      closedDays={closedDays}
      selectedDayId={selectedDayId}
      dayResults={dayResults}
      preferDay={Boolean(params.day && params.day === selectedDayId)}
    />
  );
}

function RatingsLoading() {
  return (
    <Panel title="Рейтинги" size="wide">
      <p role="status">Загружаем рейтинги…</p>
    </Panel>
  );
}

export default function RatingsPage({
  searchParams,
}: {
  searchParams?: Promise<{ day?: string }>;
}) {
  return (
    <Suspense fallback={<RatingsLoading />}>
      <RatingsContent searchParams={searchParams} />
    </Suspense>
  );
}
