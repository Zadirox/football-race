import { Suspense } from 'react';
import { Header } from '@/components/shell/Header';
import { Snowfall } from '@/components/map/Snowfall';
import { Onboarding } from '@/components/game/Onboarding';
import { DayResultsSummary } from '@/components/game/DayResultsSummary';
import { GameHud } from '@/components/map/GameHud';
import { serverEnv } from '@/lib/env';
import { loadSeasonSnapshot } from '@/lib/repo/season';

export const dynamic = 'force-dynamic';

async function AsyncHeader() {
  const snapshot = await loadSeasonSnapshot();
  const { cardsEnabled, achievementsEnabled } = serverEnv();
  return (
    <Header
      me={snapshot.me}
      meAvatarUrl={snapshot.players.find((p) => p.isMe)?.avatarUrl ?? null}
      closesAt={snapshot.matchday?.closesAt ?? null}
      demo={snapshot.demo}
      cardsEnabled={cardsEnabled}
      achievementsEnabled={achievementsEnabled}
      unopenedPacks={0}
    />
  );
}

async function AsyncHud() {
  const snapshot = await loadSeasonSnapshot();
  return <GameHud snapshot={snapshot} />;
}

async function AsyncDayResults() {
  const snapshot = await loadSeasonSnapshot();
  return <DayResultsSummary snapshot={snapshot} />;
}

function HeaderFallback() {
  return <div style={{ height: 72 }} aria-hidden="true" />;
}

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <Suspense fallback={null}>
        <AsyncHud />
      </Suspense>
      <Snowfall />
      <Suspense fallback={<HeaderFallback />}>
        <AsyncHeader />
      </Suspense>
      {children}
      <Suspense fallback={null}>
        <AsyncDayResults />
      </Suspense>
      <Suspense fallback={null}>
        <Onboarding />
      </Suspense>
    </div>
  );
}
