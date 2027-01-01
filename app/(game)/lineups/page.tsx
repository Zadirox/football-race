import Link from 'next/link';
import { Panel, Notice } from '@/components/ui/Panel';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase, serverEnv } from '@/lib/env';
import { canLineupCardPlayMatch } from '@/lib/game/lineup-eligibility';
import { loadFootballIntelligenceFixture } from '@/lib/bonus2/football-intelligence';
import { buildRealScoutingHints } from '@/lib/bonus2/football-intelligence/real-scouting';
import { listCollection } from '@/lib/repo/cards';
import { getMyLineup, listLineupMatches } from '@/lib/repo/lineups';
import { findSavedSquadSeason, listSquad52Matches, readSquad52 } from '@/lib/repo/squad-expansion';
import { isAppError } from '@/lib/errors';
import type { MatchLineupView } from '@/lib/types';
import { LineupsClient } from './LineupsClient';
import { Squad52Panel } from './Squad52Panel';
import { z } from 'zod';
import { formatMskLong } from '@/lib/time';

async function getActiveSeasonId(): Promise<string | null> {
  const rows = await db()<{ id: string }[]>`
    select id
      from seasons
     where status = 'active'
     order by starts_on desc
     limit 1
  `;
  return rows[0]?.id ?? null;
}

function slotTitle(slot: 'GK' | 'OF1' | 'OF2') {
  return slot === 'GK' ? 'Вратарь' : slot === 'OF1' ? 'Полевой 1' : 'Полевой 2';
}
function confidenceLabel(c: 'low' | 'medium' | 'high') {
  return c === 'high' ? 'высокая уверенность' : c === 'medium' ? 'средняя уверенность' : 'низкая уверенность';
}

export default async function LineupsPage({ searchParams }: { searchParams: Promise<{ squad?: string; view?: string }> }) {
  const { cardsEnabled } = serverEnv();
  if (!cardsEnabled) {
    return (
      <Panel title="Составы" subtitle="Выставляйте карточки клубов на матчи." size="wide">
        <Notice>Раздел составов сейчас отключён. Скоро появится.</Notice>
      </Panel>
    );
  }

  if (!hasDatabase()) {
    return (
      <Panel title="Составы" subtitle="Выставляйте карточки клубов на матчи." size="wide">
        <Notice>DATA-MODE: база не подключена, составы недоступны.</Notice>
      </Panel>
    );
  }

  const viewer = await getViewer();
  const profileId = viewer?.profileId ?? null;
  const seasonId = await getActiveSeasonId();
  const params = await searchParams;
  const selected = z.string().uuid().safeParse(params.squad);
  const savedSeason = profileId && selected.success ? await findSavedSquadSeason(selected.data,profileId) : null;

  if (!profileId || (!seasonId && !savedSeason)) {
    return (
      <Panel title="Составы" subtitle="Выставляйте карточки клубов на матчи." size="wide">
        <Notice tone="info">Войдите в аккаунт и выберите сезон, чтобы выставлять составы.</Notice>
        <div style={{ marginTop: 12 }}>
          <Link href="/login" className="btn btn--primary">Войти</Link>
        </div>
      </Panel>
    );
  }

  const requestedSeason = savedSeason ?? (seasonId && selected.success &&
    (await listSquad52Matches(seasonId,[selected.data])).has(selected.data) ? seasonId : null);
  if (selected.success && requestedSeason) {
    try {
      const [{ cards, ...squad }, ownedCards] = await Promise.all([
        readSquad52({ profileId, seasonId:requestedSeason, matchId:selected.data }),
        listCollection(profileId,requestedSeason),
      ]);
      const originals = new Map(ownedCards.map(card => [card.instanceId,card]));
      return <Panel title="Составы" size="wide">
        <p><Link className="btn" href="/lineups">← К матчам</Link></p>
        <Squad52Panel {...squad} initialTab={params.view === 'protocol' ? 'protocol' : 'formation'} cards={cards.map(card => ({
          ...card, display:{ ...card.display, christmasIcon:originals.get(card.instanceId)?.christmasIcon },
        }))} />
      </Panel>;
    } catch (error) {
      if (!isAppError(error)) throw error;
      return <Panel title="Составы" size="wide"><Notice>{error.message}</Notice>
        <p><Link href="/lineups">← К матчам</Link></p>
      </Panel>;
    }
  }
  if (!seasonId) return null;

  const [matches, ownedCards] = await Promise.all([
    listLineupMatches(seasonId),
    listCollection(profileId, seasonId),
  ]);
  const squadMatches = await listSquad52Matches(seasonId,matches.map(match => match.matchId));

  const matchesWithSlots: MatchLineupView[] = await Promise.all(
    matches.filter(match => !squadMatches.has(match.matchId)).map(async (match) => {
      const slots = await getMyLineup(match.matchId, profileId, seasonId);
      return { ...match, slots };
    }),
  );

  const eligibleMatches = matchesWithSlots.filter((match) =>
    ownedCards.some((card) =>
      canLineupCardPlayMatch(card, {
        homeName: match.homeName,
        awayName: match.awayName,
        leagueCode: match.leagueCode ?? null,
      }),
    ),
  );

  // B5 scouting hint (advisory only, no auto-pick). Real collection + real upcoming matches + cached form history.
  let scoutingHints: Array<{ slot: 'GK' | 'OF1' | 'OF2'; name: string; reason: string; confidence: 'low' | 'medium' | 'high'; nextMatchLabel?: string | null }> = [];
  try {
    const fixture = loadFootballIntelligenceFixture();
    scoutingHints = await buildRealScoutingHints({ profileId, seasonId }, fixture.forms);
  } catch {
    scoutingHints = [];
  }

  return (
    <Panel
      title="Составы"
      subtitle={squadMatches.size ? 'Состав можно менять до дедлайна матча.' : 'До 3 карточек на матч: 1 вратарь + 2 полевых. Состав можно менять до начала матча.'}
      size="wide"
    >
      {scoutingHints.length > 0 && (
        <div style={{ marginBottom: 12, padding: 12, border: '1px solid rgba(255,255,255,.08)', borderRadius: 14, background: 'rgba(255,255,255,.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
            <div>
              <strong style={{ color: '#fff' }}>Подсказки скаутинга</strong>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,.68)', marginTop: 4 }}>Только подсказки на основе кэшированных данных. Состав автоматически не выставляется и результат не гарантируется.</div>
            </div>
            <Link href="/analytics" style={{ fontSize: 13, color: '#f0c46c' }}>Открыть аналитику</Link>
          </div>
          <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            {scoutingHints.map((h) => (
              <div key={h.slot} style={{ fontSize: 13, color: 'rgba(255,255,255,.84)', padding: '8px 10px', borderRadius: 10, background: 'rgba(0,0,0,.16)' }}>
                <span style={{ color: 'rgba(255,255,255,.62)' }}>{slotTitle(h.slot)}:</span> <strong>{h.name}</strong> <span style={{ color: 'rgba(255,255,255,.62)' }}>({confidenceLabel(h.confidence)})</span>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,.66)', marginTop: 2 }}>{h.reason}{h.nextMatchLabel ? ` Ближайший матч: ${h.nextMatchLabel}.` : ''}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {matches.filter(match => squadMatches.has(match.matchId)).map(match =>
        <p key={match.matchId}>
          <Link className="btn btn--primary" href={`/lineups?squad=${match.matchId}`}>
            {formatMskLong(new Date(match.kickoffUtc))} · {match.homeName} — {match.awayName} · Состав 5+2
          </Link>
        </p>,
      )}
      {eligibleMatches.length === 0 && squadMatches.size === 0 ? (
        <Notice tone="info">
          Нет матчей, где у вас есть хотя бы одна подходящая карточка игрока-командника. Добавьте карточки в коллекцию, чтобы выставлять состав.
        </Notice>
      ) : eligibleMatches.length > 0 ? (
        <LineupsClient matches={eligibleMatches} ownedCards={ownedCards} />
      ) : null}
    </Panel>
  );
}
