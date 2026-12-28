import { Suspense } from 'react';
import { Panel } from '@/components/ui/Panel';
import { RatingsClient, type CatchupPreview, type ManagerRatingView, type CollectorRatingView } from './RatingsClient';
import { buildRatings } from '@/lib/game/scoring';
import { loadSeasonSnapshot } from '@/lib/repo/season';
import {
  demoClosedMatchdays,
  demoMatchdayResults,
  loadClosedMatchdays,
  loadMatchdayResults,
} from '@/lib/repo/matchday-results';
import { buildAccuracyRatingRows } from '@/lib/bonus2/ratings/accuracy';
import { buildDailyCatchupSnapshot, selectActiveParticipants } from '@/lib/bonus2/catchup';
import { buildManagerRatingRow, sortManagerRatingRows, type ManagerSlotInput } from '@/lib/bonus2/ratings/manager';
import { computeCollectorRating, sortCollectorRatingRows } from '@/lib/bonus2/ratings/collector';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { listCollection } from '@/lib/repo/cards';
import type { OwnedCardView } from '@/lib/types';
import { buildRatingsDemo } from './rating-demo';
import { gameDateOf } from '@/lib/time';

function buildCatchupPreview(snapshot: Awaited<ReturnType<typeof loadSeasonSnapshot>>): CatchupPreview | null {
  if (!snapshot.me?.isPlayer) return null;
  const me = snapshot.players.find((p) => p.profileId === snapshot.me?.profileId);
  if (!me) return null;
  const gameDate = gameDateOf(new Date(snapshot.serverNow));
  // Preview only: no real activity ledger in snapshot; use conservative proxy (any season activity => active).
  const participants = snapshot.ratingsSeed.map((p) => ({
    profileId: p.profileId,
    points: p.points,
    position: p.position,
    lastActivityGameDate: (p.answered > 0 || p.points > 0 || p.position > 1) ? gameDate : null,
  }));
  const active = selectActiveParticipants(participants, gameDate, 14);
  const snap = buildDailyCatchupSnapshot({
    seasonId: snapshot.season.id,
    profileId: me.profileId,
    gameDate,
    playerPoints: me.points,
    playerPosition: me.position,
    activeParticipants: active,
  });
  return {
    gameDate,
    pointsMultiplier: snap.points.multiplier,
    pointsGapPercent: snap.points.gapPercent,
    pointsBand: snap.points.band,
    top3AveragePoints: snap.pointsAnchor.top3AveragePoints,
    distanceGapPercent: snap.distanceGap.gapPercent,
    distanceRewardTier: snap.distanceReward.tier,
    distanceCubesTotal: snap.distanceReward.total,
    activeCount: snap.pointsAnchor.activeCount,
    preview: true,
  };
}

async function RatingsContent({ searchParams }: { searchParams?: Promise<{ day?: string }> }) {
  const snapshot = await loadSeasonSnapshot();
  if (process.env.NODE_ENV === 'production' && (snapshot.demo || snapshot.degraded || !hasDatabase())) {
    return <p>Данные сезона временно недоступны.</p>;
  }
  const rows = buildRatings(snapshot.ratingsSeed);
  const accuracy2 = buildAccuracyRatingRows(snapshot.ratingsSeed.map((r) => ({ profileId: r.profileId, answered: r.answered, correct: r.correct })));
  const accuracy2ById = Object.fromEntries(accuracy2.map((r) => [r.profileId, r]));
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

  const avatarById = Object.fromEntries(snapshot.players.map((p) => [p.profileId, p.avatarUrl ?? null]));

  // Manager rating: real finalized slots from player_performance_evaluations (existing domain table).
  let manager: ManagerRatingView[] = snapshot.ratingsSeed.map((p) => ({
    profileId: p.profileId,
    nickname: p.nickname,
    avatarUrl: avatarById[p.profileId] ?? null,
    status: 'calibration' as const,
    calibration: true,
    finalizedSlots: 0,
    sumFinalizedMultipliers: 0,
    managerScore: null,
    preliminary: true,
  }));
  try {
    const sql = db();
    const evalRows = await sql<Array<{ profile_id: string; status: string; proven_multiplier: number | string | null }>>`
      select distinct on (lineup_slot_id) profile_id, status, proven_multiplier
      from player_performance_evaluations
      where season_id = ${snapshot.season.id}::uuid and engine_mode='enabled'
        and finalizable_now and finalized_at is not null and status='resolved' and lineup_slot_id is not null
      order by lineup_slot_id,last_evaluated_at desc,id desc
    `;
    const byProfile = new Map<string, ManagerSlotInput[]>();
    for (const row of evalRows) {
      const arr = byProfile.get(row.profile_id) ?? [];
      const status = row.status === 'resolved' ? 'finalized' : row.status === 'pending_unknown' ? 'pending' : row.status === 'manual_review' ? 'manual_review' : row.status === 'not_participated' ? 'not_participated' : 'pending';
      const pm = row.proven_multiplier == null ? null : Number(row.proven_multiplier);
      arr.push({ slotId: `${row.profile_id}:${arr.length}`, status: status as ManagerSlotInput['status'], finalizedMultiplier: pm });
      byProfile.set(row.profile_id, arr);
    }
    const built: ManagerRatingView[] = snapshot.ratingsSeed.map((p) => {
      const slots = byProfile.get(p.profileId) ?? [];
      const r = buildManagerRatingRow(p.profileId, slots);
      return {
        profileId: p.profileId,
        nickname: p.nickname,
        avatarUrl: avatarById[p.profileId] ?? null,
        status: r.status,
        calibration: r.calibration,
        finalizedSlots: r.finalizedSlots,
        sumFinalizedMultipliers: r.sumFinalizedMultipliers,
        managerScore: r.managerScore,
        preliminary: r.calibration,
      };
    }).sort((a, b) => {
      const as = a.managerScore ?? -1;
      const bs = b.managerScore ?? -1;
      if (bs !== as) return bs - as;
      if (b.finalizedSlots !== a.finalizedSlots) return b.finalizedSlots - a.finalizedSlots;
      if (b.sumFinalizedMultipliers !== a.sumFinalizedMultipliers) return b.sumFinalizedMultipliers - a.sumFinalizedMultipliers;
      return a.nickname.localeCompare(b.nickname, 'ru');
    });
    manager = built;
  } catch {
    // keep safe placeholders
  }

  // Collector rating: real owned cards vs catalog.
  let collector: CollectorRatingView[] = snapshot.ratingsSeed.map((p) => ({
    profileId: p.profileId,
    nickname: p.nickname,
    avatarUrl: avatarById[p.profileId] ?? null,
    status: 'preliminary' as const,
    calibration: false,
    uniqueOwned: 0,
    uniqueCatalog: 0,
    unresolvedOwned: 0,
    collectorScore: null,
    preliminary: true,
  }));
  try {
    const sql = db();
    const catalogRows = await sql<Array<{id:string; canonical:string; key:string}>>`
      select c.id,coalesce(c.player_id::text,c.id::text) as canonical,
        (case cs.kind when 'club' then 'club:'||cl.slug else 'nation:'||nt.slug end)||':'||c.player_slug as key
      from cards c join card_sets cs on cs.id=c.set_id
      left join clubs cl on cl.id=c.club_id left join national_teams nt on nt.id=c.national_team_id
    `;
    const registry:Record<string,string[]>=(await import('@/lib/bonus2/apply/approved-identities.json')).default;
    const canonicalById=new Map(catalogRows.map(r=>[r.id,registry[r.key]?.[0]??r.canonical]));
    const catalog = Array.from(new Set(canonicalById.values()), canonicalPlayerKey=>({canonicalPlayerKey}));
    const owned = await sql<Array<{owner_id:string; card_id:string}>>`
      select owner_id,card_id from card_instances where season_id=${snapshot.season.id}::uuid
    `;
    const ownedRows=owned.map(r=>({owner_id:r.owner_id,canonical:canonicalById.get(r.card_id)??null}));
    const ownedByProfile = new Map<string, Array<{ canonicalPlayerKey: string | null; owned: boolean }>>();
    for (const row of ownedRows) {
      const arr = ownedByProfile.get(row.owner_id) ?? [];
      arr.push({ canonicalPlayerKey: row.canonical ? String(row.canonical) : null, owned: true });
      ownedByProfile.set(row.owner_id, arr);
    }
    collector = sortCollectorRatingRows(snapshot.ratingsSeed.map((p) => {
      const r = computeCollectorRating({ profileId: p.profileId, owned: ownedByProfile.get(p.profileId) ?? [], catalog });
      return {
        profileId: p.profileId,
        nickname: p.nickname,
        avatarUrl: avatarById[p.profileId] ?? null,
        status: r.status,
        calibration: false,
        uniqueOwned: r.uniqueOwned,
        uniqueCatalog: r.uniqueCatalog,
        unresolvedOwned: r.unresolvedOwned,
        collectorScore: r.collectorScore,
        preliminary: r.preliminary,
      } satisfies CollectorRatingView;
    }));
  } catch {
    // keep safe placeholders
  }

  // Только read-only существующая коллекция. Демонстрационное владение никогда
  // не поступает в реальную сессию и не выделяется через query-параметры.
  const demo = snapshot.demo && !hasDatabase();
  const demoPresentation = demo ? buildRatingsDemo(rows, snapshot.me?.profileId ?? null) : null;
  let ownedCards: OwnedCardView[] | null = demoPresentation?.own ?? null;
  if (!demo && snapshot.me?.profileId) {
    const collection = await listCollection(snapshot.me.profileId, snapshot.season.id).catch(() => null);
    if (collection) ownedCards = Array.from(new Map(collection.map(card => [card.id, card])).values());
  }

  return (
    <RatingsClient
      rows={demoPresentation?.rows ?? rows}
      meId={snapshot.me?.profileId ?? null}
      closedDays={closedDays}
      selectedDayId={selectedDayId}
      dayResults={demoPresentation ? dayResults.map(row => ({ ...row, avatarUrl: demoPresentation.rows.find(r => r.profileId === row.profileId)?.avatarUrl ?? row.avatarUrl })) : dayResults}
      preferDay={Boolean(params.day && params.day === selectedDayId)}
      accuracy2ById={accuracy2ById}
      managerRows={demoPresentation?.manager ?? manager}
      collectorRows={demoPresentation?.collector ?? collector}
      ownedCards={ownedCards}
      christmasEquipmentByProfile={Object.fromEntries(snapshot.players.map(p=>[p.profileId,p.christmasEquipment]))}
      demo={demo}
      catchupPreview={buildCatchupPreview(snapshot)}
    />
  );
}

export default async function RatingsPage({ searchParams }: { searchParams?: Promise<{ day?: string }> }) {
  return (
    <Panel title="Рейтинги" subtitle="Дистанция, очки, точность и новые показатели сезона." size="wide" winterRoom="ratings">
      <Suspense fallback={<p role="status">Собираем таблицу…</p>}>
        <RatingsContent searchParams={searchParams} />
      </Suspense>
    </Panel>
  );
}
