import { Suspense } from 'react';
import { loadVisibleGameUpdatesForViewer } from '@/lib/repo/game-updates';
import { Header } from '@/components/shell/Header';
import './art75-shell-compact-src.css';
import './art75-form-base.css';
import './art75-form-compact-src.css';
import './art75-match-base.css';
import './art75-match-compact-src.css';
import './art75-leaders-base.css';
import './art75-leaders-compact.css';
import './art75-team-base.css';
import './art75-team-compact.css';
import { GameShell } from '@/components/shell/GameShell';
import { Snowfall } from '@/components/map/Snowfall';
import { Onboarding } from '@/components/game/Onboarding';
import { DayResultsSummary } from '@/components/game/DayResultsSummary';
import { GameHud } from '@/components/map/GameHud';
import { NewYearVisitTracker } from '@/components/new-year/NewYearVisitTracker';
import { serverEnv } from '@/lib/env';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { loadSeasonSnapshot } from '@/lib/repo/season';

export const dynamic = 'force-dynamic';

async function AsyncHeader() {
  const [snapshot, releases] = await Promise.all([loadSeasonSnapshot(), loadVisibleGameUpdatesForViewer()]);
  const { cardsEnabled, achievementsEnabled } = serverEnv();
  return (
    <Header
      me={snapshot.me}
      meAvatarUrl={snapshot.players.find((p) => p.isMe)?.avatarUrl ?? null}
      initialTime={Date.now()}
      closesAt={snapshot.matchday?.closesAt ?? null}
      demo={snapshot.demo}
      cardsEnabled={cardsEnabled}
      achievementsEnabled={achievementsEnabled}
      achievementActivity={snapshot.activity[0]?.id}
      gameUpdateReleases={releases}
      unopenedPacks={0}
    />
  );
}

async function AsyncHud() {
  const snapshot = await loadSeasonSnapshot();
  const { winterTriumphChestsEnabled } = serverEnv();
  return <GameHud snapshot={snapshot} visualTrialQA={winterPresentationEnabled(process.env)} triumphChestsEnabled={winterTriumphChestsEnabled} />;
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
    <GameShell>
      <Suspense fallback={null}>
        <AsyncHud />
      </Suspense>
      <Snowfall />
      <NewYearVisitTracker />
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
    </GameShell>
  );
}

