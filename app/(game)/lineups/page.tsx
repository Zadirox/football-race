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
import type { MatchLineupView } from '@/lib/types';
import { LineupsClient } from './LineupsClient';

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

export default async function LineupsPage() {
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

  if (!profileId || !seasonId) {
    return (
      <Panel title="Составы" subtitle="Выставляйте карточки клубов на матчи." size="wide">
        <Notice tone="info">Войдите в аккаунт и выберите сезон, чтобы выставлять составы.</Notice>
        <div style={{ marginTop: 12 }}>
          <Link href="/login" className="btn btn--primary">Войти</Link>
        </div>
      </Panel>
    );
  }

  const [matches, ownedCards] = await Promise.all([
    listLineupMatches(seasonId),
    listCollection(profileId, seasonId),
  ]);

  const matchesWithSlots: MatchLineupView[] = await Promise.all(
    matches.map(async (match) => {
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
      subtitle="До 3 карточек на матч: 1 вратарь + 2 полевых. Состав можно менять до начала матча."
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

      {eligibleMatches.length === 0 ? (
        <Notice tone="info">
          Нет матчей, где у вас есть хотя бы одна подходящая карточка игрока-командника. Добавьте карточки в коллекцию, чтобы выставлять состав.
        </Notice>
      ) : (
        <LineupsClient matches={eligibleMatches} ownedCards={ownedCards} />
      )}
    </Panel>
  );
}
