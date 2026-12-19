import { Suspense } from 'react';
import Link from 'next/link';
import { Panel } from '@/components/ui/Panel';
import { PlayerDice, PlayerMedallion, PlayerRole } from './PlayerDisplay';
import styles from './roster.module.css';
import { describeEffects } from '@/lib/game/engine';
import { LARGE_SEASON_ROUTE, LEGACY_ROUTE } from '@/lib/game/season-route';
import { accuracyOf, formatAccuracy, MIN_ANSWERS_FOR_ACCURACY } from '@/lib/game/scoring';
import { loadFavoritesOptions } from '@/lib/repo/reference-data';
import { loadSeasonSnapshot } from '@/lib/repo/season';
import { EditFavorites } from './EditFavorites';

type ParticipantSearch = { q?: string | string[] };

const searchKey = (text: string) => text.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru').replace(/ё/gu, 'е');

async function ParticipantsContent({searchParams}: {searchParams: Promise<ParticipantSearch>}) {
  const snapshot = await loadSeasonSnapshot();
  const allPlayers = [...snapshot.players].sort((a, b) => b.position - a.position);
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 80) : '';
  const needle = searchKey(query);
  const players = needle ? allPlayers.filter(player=>searchKey(player.nickname).includes(needle)) : allPlayers;
  const favoritesOptions = await loadFavoritesOptions();

  return (
    <Panel
      title="Участники"
      subtitle={snapshot.season.title}
      size="wide"
      actions={
        <Link href="/ratings" className="btn btn--sm">
          Все рейтинги
        </Link>
      }
    >
      {allPlayers.length>0&&<form role="search" aria-label="Поиск участника" method="get" action="/participants" className="search">
        <label className="sr-only" htmlFor="participant-search">Ник участника</label>
        <input id="participant-search" name="q" type="search" maxLength={80} defaultValue={query} placeholder="Найти по нику"/>
        <button type="submit" className="btn btn--sm">Найти</button>
        {needle&&<Link href="/participants" className="btn btn--ghost btn--sm">Сбросить поиск</Link>}
      </form>}
      <div className={styles.lockerLedger}><span>{needle?`Найдено: ${players.length} из ${allPlayers.length}`:`Участников: ${allPlayers.length}`}</span><small>Профили и личный запас</small></div>
      {players.length===0?<p>{needle?'Участники с таким ником не найдены.':'В этом сезоне пока нет участников.'}</p>:<div className={styles.roster}>
        {players.map(player=>{
          const effects=describeEffects({position:player.position,effects:player.effects,finished:Boolean(player.finishedAt)||(snapshot.season.routeVersion!==LARGE_SEASON_ROUTE.version&&player.position>=LEGACY_ROUTE.lastCell)});
          const url=`/profile/${player.profileId}`;
          return <article className={styles.plate} data-self={player.isMe} key={player.profileId}>
            <div className={styles.core}>
              <PlayerMedallion player={player}/>
              <div className={styles.bio}>
                <div className={styles.nameLine}><h2><Link href={url} aria-label={`Профиль: ${player.nickname}`}>{player.nickname}</Link></h2><PlayerRole role={player.role}/></div>
                <p className={styles.location}>Клетка {player.position}{player.isMe?' · Вы':''}</p>
                <dl className={styles.ledger}>
                  <div><dt>Очки</dt><dd>{player.points}</dd></div>
                  <div><dt>Точность</dt><dd>{formatAccuracy(accuracyOf(player))}</dd></div>
                  <div><dt>Ответов</dt><dd>{player.answered}</dd></div>
                </dl>
                <PlayerDice dice={player.dice}/>
              </div>
            </div>
            <details className={styles.drawer} aria-label={`${player.nickname}: эффекты и любимые`}>
              <summary>{player.isMe?'Эффекты и настройки любимых':'Эффекты и любимые'}</summary>
              <div className={styles.drawerBody}>
                <h3>Эффекты</h3>
                {effects.length?<ul className={styles.effects}>{effects.map(effect=><li key={effect.code}>{effect.label}{effect.charges>1?` ×${effect.charges}`:''}</li>)}</ul>:<span>Нет активных эффектов</span>}
                <h3>Любимые</h3>
                <dl className={styles.favorites}>
                  <div><dt>Сборная</dt><dd>{player.favoriteNationalTeam?.name??'—'}</dd></div>
                  <div><dt>Клуб</dt><dd>{player.favoriteClub?.name??'—'}</dd></div>
                  <div><dt>Игрок</dt><dd>{player.favoritePlayer?.name??'—'}</dd></div>
                </dl>
                {player.isMe&&<EditFavorites player={player} teams={favoritesOptions.teams} clubs={favoritesOptions.clubs} players={favoritesOptions.players}/>}
                {player.answered<MIN_ANSWERS_FOR_ACCURACY&&<p>До зачёта точности ещё {MIN_ANSWERS_FOR_ACCURACY-player.answered} ответов.</p>}
              </div>
            </details>
          </article>;
        })}
      </div>}
    </Panel>
  );
}

function ParticipantsLoading() {
  return (
    <Panel title="Участники" subtitle="Загружаем данные…" size="wide">
      <div className="panel__subtitle">Загрузка…</div>
    </Panel>
  );
}

export default function ParticipantsPage({searchParams}: {searchParams: Promise<ParticipantSearch>}) {
  return (
    <Suspense fallback={<ParticipantsLoading />}>
      <ParticipantsContent searchParams={searchParams} />
    </Suspense>
  );
}
