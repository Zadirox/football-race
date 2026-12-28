import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { christmasIdentityAssets } from '@/lib/secret-wish/identity';
import { Panel, Notice, SectionTitle } from '@/components/ui/Panel';
import { PlayerDice, PlayerMedallion, PlayerRole } from '../participants/PlayerDisplay';
import { EditFavorites } from '../participants/EditFavorites';
import { loadFavoritesOptions } from '@/lib/repo/reference-data';
import { observedWinterEquipment, readWinterEquipment, WINTER_EQUIPMENT_SLOTS } from '@/lib/game/winter-equipment-contract';
import { findLockerItem } from '@/components/winter-identity/catalog';
import { LARGE_SEASON_ROUTE, LEGACY_ROUTE } from '@/lib/game/season-route';
import styles from './[id]/cabinet.module.css';
import { getViewer, type Viewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase, serverEnv } from '@/lib/env';
import { formatRuDayMonth } from '@/lib/format';
import { describeEffects } from '@/lib/game/engine';
import { formatAccuracy, MIN_ANSWERS_FOR_ACCURACY } from '@/lib/game/scoring';
import { getProfileAchievementsShowcaseAction } from '@/lib/actions/achievements';
import { AchievementPrivacyControl } from '@/components/achievements/AchievementPrivacyControl';
import { ACHIEVEMENT_TIER_LABELS, achievementBadgeSrc } from '@/lib/achievements/ui';
import { getCollectionProgress, listCollection } from '@/lib/repo/cards';
import { RARITY_LABEL_RU, ROLE_LABEL_RU } from '@/lib/game/cards-ui';
import { loadSeasonSnapshot } from '@/lib/repo/season';
import { NewYearCampaignPanel } from '@/components/new-year/NewYearCampaignPanel';
import { verifiedNonparticipantRole } from '@/lib/game/verified-own-profile';
import { NonparticipantOwnCabinet } from './NonparticipantOwnCabinet';

async function getActiveSeasonId(): Promise<string | null> {
  if (!hasDatabase()) return null;
  const rows = await db()<{ id: string }[]>`
    select id from seasons where status = 'active' order by starts_on desc limit 1
  `;
  return rows[0]?.id ?? null;
}

export default async function ProfileCabinet({ profileId: id, verifiedViewer }: { profileId: string; verifiedViewer?: Viewer }) {
  const [snapshot, viewer, achievementsState] = await Promise.all([
    loadSeasonSnapshot(),
    verifiedViewer ?? getViewer(),
    getProfileAchievementsShowcaseAction(id),
  ]);
  const player = snapshot.players.find((p) => p.profileId === id) ?? null;
  if (!player) {
    const role = verifiedNonparticipantRole(id, verifiedViewer);
    if (!role || !verifiedViewer) notFound();
    return <NonparticipantOwnCabinet nickname={verifiedViewer.nickname} role={role} degraded={snapshot.degraded} />;
  }

  const isMe = viewer?.profileId === player.profileId;
  const { cardsEnabled, achievementsEnabled } = serverEnv();
  let collection: Awaited<ReturnType<typeof listCollection>> = [];
  let progress: Awaited<ReturnType<typeof getCollectionProgress>> | null = null;
  if (cardsEnabled && hasDatabase()) {
    try {
      const seasonId = snapshot.season?.id ?? (await getActiveSeasonId());
      if (seasonId) {
        [collection, progress] = await Promise.all([
          listCollection(player.profileId, seasonId),
          getCollectionProgress(player.profileId, seasonId),
        ]);
      }
    } catch {
      collection = [];
      progress = null;
    }
  }

  const routeLimit = snapshot.season.routeVersion === LARGE_SEASON_ROUTE.version
    ? (LARGE_SEASON_ROUTE.chapters.find(section=>section.contentAvailable && player.position>=section.firstCell && player.position<=section.lastCell)?.lastCell ?? null)
    : LEGACY_ROUTE.lastCell;
  const effects = describeEffects({ position: player.position, effects: player.effects, finished: Boolean(player.finishedAt) || (snapshot.season.routeVersion!==LARGE_SEASON_ROUTE.version&&player.position>=LEGACY_ROUTE.lastCell) });
  const ownEquipment = isMe ? readWinterEquipment(snapshot.myWinterEquipment) : undefined;
  const visibleEquipment = ownEquipment?.active ?? observedWinterEquipment(player.winterCosmetics ?? {}, false);
  const equipment = WINTER_EQUIPMENT_SLOTS.flatMap(slot => {
    const item=findLockerItem(visibleEquipment[slot] ?? undefined);
    return item?[item]:[];
  });
  const favoriteOptions = isMe && hasDatabase() ? await loadFavoritesOptions().catch(()=>null) : null;
  const accuracy = player.answered ? player.correct / player.answered : null;
  const rank = [...snapshot.players].sort((a, b) => b.points - a.points || b.position - a.position).findIndex((p) => p.profileId === player.profileId) + 1;
  const recentCards = collection.slice(0, 12);
  const lastClosed = isMe ? snapshot.myLastClosedDayResult : null;
  const earnedAchievements = achievementsState.achievements.filter((a) => a.highestTier != null);
  const christmasIdentity = christmasIdentityAssets(player.christmasEquipment?.background);
  const christmasEmblem = christmasIdentityAssets(player.christmasEquipment?.emblem);
  const canShowAchievementsSection = achievementsEnabled && (isMe || achievementsState.canView);

  return (
    <Panel
      title={isMe ? 'Мой профиль' : `Профиль: ${player.nickname}`}
      subtitle={isMe ? 'Ваша статистика, коллекция и прогресс в сезоне.' : 'Статистика игрока, коллекция и прогресс в сезоне.'}
      size="wide"
      actions={
        <Link href="/participants" className="btn btn--sm">Все участники</Link>
      }
    >
      <div className={styles.cabinet}>
        <section className={styles.hero} data-christmas-profile={christmasIdentity?.id} style={christmasIdentity?{backgroundImage:`linear-gradient(90deg,#0b1426ee 0%,#0b1426bd 43%,#0b142632 100%),linear-gradient(0deg,#0b1426d9,transparent 55%),url(${christmasIdentity.background})`}:undefined} aria-label="Игрок и положение в сезоне">
          <PlayerMedallion player={player} large/>
          <div className={styles.identity}>
            <div className={styles.nameLine}><h2>{player.nickname}</h2><PlayerRole role={player.role}/>{christmasEmblem&&<span className={styles.christmasLabel}><img src={christmasEmblem.emblem} alt="" loading="lazy" decoding="async"/>{christmasEmblem.label}</span>}</div>
            {rank>0&&<p className={styles.rank}><CabinetIcon icon="trophy"/>{rank}-е место в сезоне</p>}
            <div className={styles.track}>
              <span>Клетка {player.position}{routeLimit!=null?` из ${routeLimit}`:''}</span>
              {routeLimit!=null&&<progress value={Math.max(0,Math.min(player.position,routeLimit))} max={routeLimit} aria-label="Положение на маршруте"/>}
            </div>
            {player.lastAction&&<p className={styles.lastAction}>Последнее действие: {player.lastAction}</p>}
          </div>
        </section>

        <section className={styles.stats} aria-label="Статистика и запас кубиков">
          <div className={styles.stat}><CabinetIcon icon="trophy"/><dl><dt>Очки</dt><dd>{player.points}</dd></dl></div>
          <div className={styles.stat}><CabinetIcon icon="target"/><dl><dt>Точность</dt><dd>{formatAccuracy(accuracy)}</dd><dd><small>{player.correct} из {player.answered}</small></dd></dl></div>
          <div className={styles.stat}><CabinetIcon icon="board"/><dl><dt>Ответов</dt><dd>{player.answered}</dd>
            {player.answered<MIN_ANSWERS_FOR_ACCURACY&&<dd><small>До зачёта: ещё {MIN_ANSWERS_FOR_ACCURACY-player.answered}</small></dd>}</dl></div>
          <div className={styles.stock}><dl><dt>Кубики</dt><dd><PlayerDice dice={player.dice} large/></dd></dl></div>
        </section>

        <div className={styles.cases}>
          <section className={styles.case}>
            <h2 className={styles.label}><CabinetIcon icon="jersey"/>Экипировка</h2>
            {equipment.length>0?<ul className={styles.artRack}>{equipment.map(item=><li key={item.id}>
              <img src={`/art/cosmetics/locker-posters/${item.id}.webp`} alt="" loading="lazy" decoding="async" width={108} height={108}/><span>{item.label}</span>
            </li>)}</ul>:<p className={styles.empty}>{ownEquipment?'Предметы не экипированы.':'Нет доступных сведений об экипировке.'}</p>}
            <div className={styles.caseFoot}>{isMe?<Link href="/personalization" className="btn btn--sm">В гардероб <span aria-hidden="true">›</span></Link>:
              <span>Отображается только видимая экипировка игрока.</span>}</div>
          </section>

          {canShowAchievementsSection&&<section className={styles.case}>
            <h2 className={styles.label}><CabinetIcon icon="medal"/>Достижения</h2>
            {!achievementsState.canView?<p className={styles.empty}>Достижения скрыты настройками приватности.</p>:
              earnedAchievements.length>0?<ul className={styles.artRack}>{earnedAchievements.slice(0,4).map(award=><li key={award.id}>
                <Image src={achievementBadgeSrc(award.id,award.highestTier)} alt="" width={108} height={108}/><span>{award.title}</span>
              </li>)}</ul>:<p className={styles.empty}>Пока нет полученных достижений.</p>}
            <div className={styles.caseFoot}>{earnedAchievements.length>0&&achievementsState.canView&&<a href="#profile-achievements" className="btn btn--sm">Все награды · {earnedAchievements.length}</a>}
              {isMe&&<Link href="/achievements" className="btn btn--sm">Зал трофеев</Link>}</div>
          </section>}
        </div>

        <section className={styles.favorites} aria-label="Любимые">
          <h2 className={styles.favoritesTitle}><CabinetIcon icon="heart"/>Любимые</h2>
          <dl><div><dt>Сборная:</dt><dd>{player.favoriteNationalTeam?.name??'—'}</dd></div><div><dt>Клуб:</dt><dd>{player.favoriteClub?.name??'—'}</dd></div>
            <div><dt>Игрок:</dt><dd>{player.favoritePlayer?.name??'—'}</dd></div></dl>
          {favoriteOptions&&<div className={styles.favoritesEdit}><EditFavorites player={player} {...favoriteOptions}/></div>}
        </section>

        <div className={styles.extra}>
      {lastClosed && (
        <Notice tone="info">
          Итоги прошлого дня ({formatRuDayMonth(lastClosed.gameDate)}): угадано {lastClosed.correct} из {lastClosed.total}, кубик — {lastClosed.dieTier ?? '—'}{lastClosed.bonusHit ? ', бонус за точный счёт: да' : ''}.
        </Notice>
      )}

      {isMe && <NewYearCampaignPanel />}

      <SectionTitle>Эффекты</SectionTitle>
      <div className={styles.contentCard}>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          {effects.length === 0 ? <span className="chip chip--muted">Нет активных эффектов</span> : effects.map(e=><span key={e.code} className="chip chip--info">{e.label}{e.charges > 1 ? ` ×${e.charges}` : ''}</span>)}
        </div>
      </div>

      {isMe && snapshot.tacticalState && (
        <>
          <SectionTitle>Тактика</SectionTitle>
          <div className={styles.contentCard}>
            <div className="card__meta" style={{ marginBottom: 10 }}>
              Статистика применений за сезон (только подтверждённые сервером действия).
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span className="chip chip--muted">Щит: {snapshot.tacticalState.appliedCounts['shield'] ?? 0}</span>
              <span className="chip chip--muted">Второй шанс: {snapshot.tacticalState.appliedCounts['second-chance'] ?? 0}</span>
              <span className="chip chip--muted">Очищение: {snapshot.tacticalState.appliedCounts['cleanse'] ?? 0}</span>
              <span className="chip chip--muted">Подножка: {snapshot.tacticalState.appliedCounts['trip'] ?? 0}</span>
            </div>
            <div className="card__meta">
              Ручных применений за 24 часа: {snapshot.tacticalState.manualUsesIn24h} / 2 · Автощит: {snapshot.tacticalState.autoShieldEnabled ? 'включён' : 'выключен'}
            </div>
          </div>
        </>
      )}

      <SectionTitle>Карточки</SectionTitle>
      {!cardsEnabled ? (
        <Notice>Раздел карточек временно недоступен.</Notice>
      ) : collection.length === 0 ? (
        <Notice tone="info">Пока нет карточек в коллекции. {isMe&&<Link href="/collection">Открыть коллекцию</Link>}</Notice>
      ) : (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
            <div className="card__meta">Всего карточек: {collection.length}{progress ? ` · собрано: ${progress.owned}/${progress.total}` : ''}</div>
            {isMe && <Link href="/collection" className="btn btn--sm">Открыть коллекцию</Link>}
          </div>
          {progress && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {(['common','rare','epic','legend'] as const).map((r) => (
                <span key={r} className="chip chip--muted">{RARITY_LABEL_RU[r]}: {progress.byRarity[r].owned}/{progress.byRarity[r].total}</span>
              ))}
            </div>
          )}
          <div className="profile-cards-grid">
            {recentCards.map((card) => (
              <div key={card.instanceId} className="profile-card-mini">
                <div className="profile-card-mini__name">{card.playerName}{card.christmasIcon&&<span className={styles.christmasLabel} title={`${card.christmasIcon.ownerLabel} · ${card.christmasIcon.date}`}>NY 2027</span>}</div>
                <div className="profile-card-mini__meta">{card.nationalTeam || '—'} · {ROLE_LABEL_RU[card.roleGroup]} · {RARITY_LABEL_RU[card.rarity]}</div>
                <div className="profile-card-mini__rating">{card.rating}</div>
              </div>
            ))}
          </div>
          {collection.length > recentCards.length && (
            <div className="card__meta" style={{ marginTop: 10 }}>Показаны последние {recentCards.length} из {collection.length}.</div>
          )}
        </div>
      )}

      {canShowAchievementsSection&&<section className={styles.contentCard} id="profile-achievements">
        <SectionTitle>Все достижения</SectionTitle>
        {isMe&&<AchievementPrivacyControl initialMode={achievementsState.privacyMode}/>}
        {!achievementsState.canView?<p>Достижения этого игрока скрыты настройками приватности.</p>:
          earnedAchievements.length===0?<p>Пока нет полученных достижений.</p>:<>
           {achievementsState.privacyMode==='showcase_only'&&<p className="card__meta">Режим витрины: показаны доступные достижения.</p>}
           <div className={styles.badges}>{earnedAchievements.map(item=><article key={item.id} className={styles.badgeRow}>
            <Image src={achievementBadgeSrc(item.id,item.highestTier)} alt="" width={56} height={56}/>
            <div><h3>{item.title}</h3>
            {item.highestTier&&<p>{ACHIEVEMENT_TIER_LABELS[item.highestTier]??item.highestTier} · {item.scope==='seasonal'?'Сезонное':'За всё время'}</p>}
            <p>{item.description}</p></div>
           </article>)}</div>
          </>}
      </section>}
      </div></div>
    </Panel>
  );
}

const cabinetIcons={
 trophy:'M8 3h8v8a4 4 0 0 1-8 0z M8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 3v5m-4 0h8',
 target:'M21 11a9 9 0 1 1-8-8 M18 12a6 6 0 1 1-6-6 M14.5 9.5 21 3m-1 0h1v4 M13 11l-2 2',
 board:'M8 4H5v17h14V4h-3 M8 3h8v4H8z M8 13l3 3 5-6',
 jersey:'m8 3-5 4 2 5 3-1v10h8V11l3 1 2-5-5-4c-1 4-7 4-8 0Z',
 medal:'M8 14l-2 7 3-1 2 2 1-6m1 0 1 6 2-2 3 1-2-7 M12 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm0 3 1 2 2.5.5-2 1.6.4 2.5-1.9-1.2-2 1.2.5-2.5-2-1.6L11 7z',
 heart:'M12 20 4 12C-1 6 7 1 12 7c5-6 13-1 8 5Z',
} as const;
function CabinetIcon({icon}:{icon:keyof typeof cabinetIcons}) {
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={cabinetIcons[icon]}/></svg>;
}
