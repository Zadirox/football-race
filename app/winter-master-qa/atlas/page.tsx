import { notFound } from 'next/navigation';
import { GameHud } from '@/components/map/GameHud';
import { Header } from '@/components/shell/Header';
import { buildDemoSnapshot } from '@/lib/demo/snapshot';
import { LARGE_SEASON_ROUTE } from '@/lib/game/season-route';
import { winterPresentationEnabled } from '@/lib/game/winter-presentation-qa';
import { winterBoard, winterBoardCellsForDisplay } from '@/lib/repo/winter-board';

export const dynamic = 'force-dynamic';

export default async function WinterAtlasQa({ searchParams }: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  if (!winterPresentationEnabled(process.env)) notFound();
  const { mode } = await searchParams;
  const snapshot = buildDemoSnapshot(new Date('2026-12-15T12:00:00Z'));
  const season = { ...snapshot.season, routeVersion: LARGE_SEASON_ROUTE.version };
  const entry = snapshot.players.find((player) => player.isMe);
  if (!snapshot.me || !entry) notFound();
  const me = { ...snapshot.me, nickname: 'Игрок', role: 'player' as const };
  const players = snapshot.players.map((player, index) => player.isMe
    ? { ...player, nickname: me.nickname, role: me.role, position: mode === 'winter' ? 85 : 12 }
    : { ...player, position: mode === 'locked' ? Math.min(player.position, 79) : [102, 9, 117, 18][index % 4] ?? 19 });
  return (
    <div className="app-shell" data-atlas-qa={mode === 'locked' ? 'locked' : 'open'}>
      <Header me={me} meAvatarUrl={entry.avatarUrl} initialTime={Date.parse(snapshot.serverNow)}
        closesAt={null} demo={false} cardsEnabled={false} achievementsEnabled={false} gameUpdateReleases={[]} />
      <GameHud snapshot={{
        ...snapshot, me, players, season, matchday: null, activity: [], myLastClosedDayResult: null,
        winterBoard: mode === 'locked' ? undefined : {
          version: winterBoard.version, chapter: winterBoard.chapter, cells: winterBoardCellsForDisplay(new Set()),
        },
      }} />
    </div>
  );
}
