import { Suspense } from 'react';
import { Panel } from '@/components/ui/Panel';
import { loadFootballIntelligenceFixture } from '@/lib/bonus2/football-intelligence';
import { buildRealScoutingReport } from '@/lib/bonus2/football-intelligence/real-scouting';
import { loadTeamOfWeekFixture } from '@/lib/bonus2/team-of-week';
import { canonicalPlayerIdentity } from '@/lib/bonus2/team-of-week/compute';
import { loadSeasonSnapshot } from '@/lib/repo/season';
import { listCardBonusReportsForProfile } from '@/lib/repo/card-bonus-reports';
import { listCollection } from '@/lib/repo/cards';
import { AnalyticsClient } from './AnalyticsClient';

async function AnalyticsContent() {
  const snapshot = await loadSeasonSnapshot();
  const fixture = loadFootballIntelligenceFixture();

  // Real historical/final accruals from existing system (read-only). No recalculation.
  const realHistory = snapshot.me?.profileId
    ? await listCardBonusReportsForProfile(snapshot.me.profileId, snapshot.season.id).catch(() => [])
    : [];

  const realScouting = snapshot.me?.profileId
    ? await buildRealScoutingReport({ profileId: snapshot.me.profileId, seasonId: snapshot.season.id }, fixture.forms).catch(() => null)
    : null;

  const ownedCards = snapshot.me?.profileId
    ? await listCollection(snapshot.me.profileId, snapshot.season.id).catch(() => [])
    : [];
  const ownedCollection = ownedCards.map((c) => {
    const position = (c.roleGroup ?? '').toUpperCase() as 'GK' | 'DEF' | 'MID' | 'FWD' | '';
    const teamName = c.clubName ?? c.nationalTeam ?? '';
    return {
      playerName: c.playerName,
      teamName,
      position: position || null,
      canonicalId: canonicalPlayerIdentity({
        providerPlayerId: null,
        playerName: c.playerName,
        teamName,
        position: position === 'GK' || position === 'DEF' || position === 'MID' || position === 'FWD' ? position : null,
      }),
    };
  });
  const teamOfWeek = loadTeamOfWeekFixture();

  return (
    <AnalyticsClient
      fixture={fixture}
      realReports={realHistory}
      meName={snapshot.me?.nickname ?? null}
      seasonTitle={snapshot.season.title}
      realScouting={realScouting}
      teamOfWeek={teamOfWeek}
      ownedCollection={ownedCollection}
    />
  );
}

export default async function AnalyticsPage() {
    return (
    <div
      className="container page"
      style={{
        position: 'relative',
        zIndex: 46,
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        pointerEvents: 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      <Suspense fallback={<Panel title="Футбольная аналитика" subtitle="Загрузка данных...">Загрузка...</Panel>}>
        <AnalyticsContent />
      </Suspense>
    </div>
  );
}
