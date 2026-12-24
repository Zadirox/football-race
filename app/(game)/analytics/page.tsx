import { buildPersonalReports } from '@/lib/bonus2/football-intelligence/reports';
import { loadBonusAnalytics } from '@/lib/repo/bonus2-analytics';
import { Suspense } from 'react';
import { hasDatabase } from '@/lib/env';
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
  if (process.env.NODE_ENV === 'production' && (snapshot.demo || snapshot.degraded || !hasDatabase())) {
    return <p>Данные сезона временно недоступны.</p>;
  }
  const { fixture, teamOfWeek } = snapshot.demo && !hasDatabase() && process.env.NODE_ENV !== 'production'
    ? { fixture: loadFootballIntelligenceFixture(), teamOfWeek: loadTeamOfWeekFixture() }
    : await loadBonusAnalytics(snapshot.me?.profileId, snapshot.season.id);

  // Real historical/final accruals from existing system (read-only). No recalculation.
  const realHistory = snapshot.me?.profileId
    ? await listCardBonusReportsForProfile(snapshot.me.profileId, snapshot.season.id,undefined,true)
    : [];

  if(!snapshot.demo){
    const confirmed=realHistory.flatMap(r=>r.items.map(i=>({
      playerKey:i.playerKey??i.lineupSlotId,playerName:i.cardName,position:i.roleGroup,status:'final' as const,
      basePoints:i.basePoints??null,performanceMultiplier:i.performanceMultiplier??null,finalPoints:i.points
    })));
    const zeros=fixture.accrualHistory.filter(h=>h.status==='final' && h.performanceMultiplier===0 && h.finalPoints===0);
    fixture.reports=buildPersonalReports(fixture.forms,[...confirmed,...zeros],true);
    fixture.sourceLabel='Статистика футболистов вашей коллекции';
  }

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
        providerPlayerId: fixture.forms.find(f=>f.instanceIds?.includes(c.instanceId))?.playerKey.replace(/^p:/,'')??null,
        playerName: c.playerName,
        teamName,
        position: position === 'GK' || position === 'DEF' || position === 'MID' || position === 'FWD' ? position : null,
      }),
    };
  });


  return (
    <AnalyticsClient
      fixture={fixture}
      realReports={realHistory}
      meName={snapshot.me?.nickname ?? null}
      seasonTitle={snapshot.season.title}
      realScouting={realScouting}
      teamOfWeek={teamOfWeek}
      ownedCollection={ownedCollection}
      demo={snapshot.demo && !hasDatabase()}
      catalogCards={ownedCards}
    />
  );
}

export default async function AnalyticsPage() {
    return (
      <Suspense fallback={<Panel title="Футбольная аналитика" subtitle="Загрузка данных...">Загрузка...</Panel>}>
        <AnalyticsContent />
      </Suspense>
  );
}
