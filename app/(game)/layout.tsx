import { Suspense } from 'react';
import { Header } from '@/components/shell/Header';
import { Snowfall } from '@/components/map/Snowfall';
import { Onboarding } from '@/components/game/Onboarding';
import { DayResultsSummary } from '@/components/game/DayResultsSummary';
import { GameHud } from '@/components/map/GameHud';
import { serverEnv } from '@/lib/env';
import { loadSeasonSnapshot } from '@/lib/repo/season';

export const dynamic = 'force-dynamic';

/**
 * Оболочка игры: интерактивная карта всегда смонтирована (чтобы не дёргалась
 * при открытии/закрытии вкладок), шапка поверх неё, а контент экранов —
 * панель-оверлей поверх карты.
 */
export default async function GameLayout({ children }: { children: React.ReactNode }) {
  const snapshot = await loadSeasonSnapshot();
  const { cardsEnabled, achievementsEnabled } = serverEnv();

  // Badge count disabled in layout to avoid extra per-request DB load on prod.
  // TODO(cards): fetch unopened packs count via a lightweight cached/client endpoint.
  const unopenedPacks = 0;

  return (
    <div className="app-shell">
      <Suspense fallback={null}>
        <GameHud snapshot={snapshot} />
      </Suspense>
      <Snowfall />
      <Header
        me={snapshot.me}
        meAvatarUrl={snapshot.players.find((p) => p.isMe)?.avatarUrl ?? null}
        closesAt={snapshot.matchday?.closesAt ?? null}
        demo={snapshot.demo}
        cardsEnabled={cardsEnabled}
        achievementsEnabled={achievementsEnabled}
        unopenedPacks={unopenedPacks}
      />
      {children}
      <Suspense fallback={null}>
        <DayResultsSummary snapshot={snapshot} />
      </Suspense>
      <Suspense fallback={null}>
        <Onboarding />
      </Suspense>
    </div>
  );
}
