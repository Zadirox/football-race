'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import styles from './ratings-room.module.css';
import Link from 'next/link';
import { Panel, EmptyState } from '@/components/ui/Panel';
import { avatarColor } from '@/components/map/MapBoard';
import { dayResultDieLabel, formatDayAccuracy } from '@/lib/game/day-results';
import { formatAccuracy, type RatingRow } from '@/lib/game/scoring';
import type { ClosedMatchdayOption } from '@/lib/repo/matchday-results';
import type { MatchdayResultView } from '@/lib/types';

type Mode = 'distance' | 'points' | 'accuracy' | 'day';

const TABS: Array<{ key: Mode; label: string }> = [
  { key: 'distance', label: 'Дистанция' },
  { key: 'points', label: 'Очки' },
  { key: 'accuracy', label: 'Точность' },
  { key: 'day', label: 'За день' },
];

function formatGameDate(gameDate: string): string {
  const date = new Date(`${gameDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return gameDate;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' });
}

function Avatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  return (
    <span
      className="avatar avatar--sm"
      aria-hidden="true"
      style={{
        background: avatarUrl ? undefined : `linear-gradient(150deg, ${avatarColor(name, 0)}, ${avatarColor(name, 1)})`,
        overflow: 'hidden',
      }}
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

function PlayerCell({ nickname, avatarUrl, profileId, meId }: { nickname: string; avatarUrl?: string | null; profileId: string; meId: string | null }) {
  return (
    <Link href={`/profile/${profileId}`} className={styles.person}>
      <Avatar name={nickname} avatarUrl={avatarUrl} />
      <span className={styles.personName}>{nickname}</span>
      {profileId === meId && <span className={styles.you}>Вы</span>}
    </Link>
  );
}

function SeasonPlayerCell({ row, meId }: { row: RatingRow; meId: string | null }) {
  return <PlayerCell nickname={row.nickname} avatarUrl={row.avatarUrl} profileId={row.profileId} meId={meId} />;
}

type Medal = {profileId: string; nickname: string; avatarUrl?: string | null; rank: number};
function Podium({ leaders, meId }: { leaders: Medal[]; meId: string | null }) {
  if (!leaders.length) return null;
  return <ol className={styles.podium} data-count={leaders.length} aria-label="Лидеры зачёта">
    {leaders.map(row => <li className={styles.stand} key={row.profileId} data-place={row.rank}>
      <Link href={`/profile/${row.profileId}`} aria-label={`Место ${row.rank}: ${row.nickname}${row.profileId===meId?', вы':''}`} className={styles.leaderLink} data-me={row.profileId===meId}>
        <div className={styles.portrait}>
          {row.rank===1&&<svg aria-hidden="true" className={styles.crown} viewBox="0 0 42 28"><path d="M5 8l8 6 8-11 8 11 8-6-4 17H9z" fill="#c88a37" stroke="#ffe0a2" strokeWidth="2"/><path d="M9 21h24m-12-9v5" stroke="#ffedc5" strokeWidth="1.6"/><circle cx="21" cy="3" r="2" fill="#fff1d0"/></svg>}
          <Avatar name={row.nickname} avatarUrl={row.avatarUrl}/>
        </div>
        <span className={styles.nameplate}>{row.nickname}</span>
        <div className={styles.step} aria-hidden="true">{row.rank}</div>
        <svg aria-hidden="true" className={styles.laurel} viewBox="0 0 74 40" fill="none" stroke="currentColor" strokeWidth="1.15"><path d="M32 36C16 33 8 22 5 5m37 31C58 33 66 22 69 5M15 25C8 24 6 19 4 15m15 15C11 32 7 28 5 24m21 10c-4-1-8-7-8-12m-5-3c-3-3-4-7-3-11m49 17c7-1 9-6 11-10M55 30c8 2 12-2 14-6m-21 10c4-1 8-7 8-12m5-3c3-3 4-7 3-11"/></svg>
      </Link>
    </li>)}
  </ol>;
}

export function RatingsClient({
  rows,
  meId,
  closedDays,
  selectedDayId,
  dayResults,
  preferDay = false,
}: {
  rows: RatingRow[];
  meId: string | null;
  closedDays: ClosedMatchdayOption[];
  selectedDayId: string | null;
  dayResults: MatchdayResultView[];
  preferDay?: boolean;
}) {
  const [mode, setMode] = useState<Mode>(preferDay?'day':'distance');
  const router = useRouter();
  const pathname = usePathname();
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  function moveTab(event: KeyboardEvent<HTMLButtonElement>,i: number) {
    const next = event.key==='ArrowRight' ? (i+1)%TABS.length : event.key==='ArrowLeft' ? (i+TABS.length-1)%TABS.length : event.key==='Home' ? 0 : event.key==='End' ? TABS.length-1 : -1;
    if(next<0)return;
    const tab=TABS[next];
    if(!tab)return;
    event.preventDefault();
    setMode(tab.key);
    tabsRef.current[next]?.focus();
  }

  const byDistance = rows;
  const byPoints = [...rows].sort((a, b) => a.pointsRank - b.pointsRank);
  const byAccuracy = [...rows].sort((a, b) => {
    if (a.accuracyRank === null && b.accuracyRank === null) return b.answered - a.answered;
    if (a.accuracyRank === null) return 1;
    if (b.accuracyRank === null) return -1;
    return a.accuracyRank - b.accuracyRank;
  });

  const list = mode === 'distance' ? byDistance : mode === 'points' ? byPoints : byAccuracy;

  const placement = (row: RatingRow) => mode==='distance'?row.distanceRank:mode==='points'?row.pointsRank:row.accuracyRank;
  const leaders = (mode==='day'
    ? dayResults.flatMap(row=>row.rank===undefined?[]:[{...row,rank:row.rank}])
    : list.flatMap(row=>{const rank=placement(row);return rank===null?[]:[{...row,rank}]})).slice(0,3);

  return (
    <Panel
      winterRoom="ratings"
      title="Рейтинги"
      subtitle="Дистанция, очки и точность за сезон. За день можно посмотреть итоги закрытых туров."
      size="wide"
    >
      <div className={styles.room}>
        <div className={styles.scoreboard}>
          <div className={styles.filters}>
            <div className={styles.tabs} role="tablist" aria-label="Вид рейтинга">
              {TABS.map((tab,i)=><button key={tab.key} id={`rating-tab-${tab.key}`}
                ref={el=>{tabsRef.current[i]=el;}} type="button" role="tab" aria-selected={mode===tab.key}
                aria-controls="rating-table" tabIndex={mode===tab.key?0:-1}
                onClick={()=>setMode(tab.key)} onKeyDown={event=>moveTab(event,i)}>{tab.label}</button>)}
            </div>
            {mode==='day'&&closedDays.length>0&&<label className={styles.date}>Игровой день
              <select value={selectedDayId??''} onChange={event=>router.push(`${pathname}?day=${encodeURIComponent(event.target.value)}`,{scroll:false})}>
                {closedDays.map(day=><option key={day.id} value={day.id}>{formatGameDate(day.gameDate)}</option>)}
              </select>
            </label>}
          </div>
          <Podium leaders={leaders} meId={meId}/>
        </div>
        <div id="rating-table" role="tabpanel" aria-labelledby={`rating-tab-${mode}`}>

      {mode === 'day' ? (
        <DayResultsView
          closedDays={closedDays}
          dayResults={dayResults}
          meId={meId}
        />
      ) : list.length === 0 ? (
        <EmptyState title="Пока пусто" text="Рейтинг появится, как только участники сделают первые броски и ответят на вопросы." />
      ) : (
        <table className={`table table--cards ${styles.table}`}>
          <thead>
            <tr>
              <th>Место</th>
              <th>Участник</th>
              {mode === 'distance' && (
                <>
                  <th>Клетка</th>
                  <th>Финиш</th>
                </>
              )}
              {mode === 'points' && (
                <>
                  <th>Очки</th>
                  <th>Клетка</th>
                </>
              )}
              {mode === 'accuracy' && (
                <>
                  <th>Точность</th>
                  <th>Верно</th>
                  <th>Ответов</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {list.map((row) => {
              const rank = placement(row);
              const low = mode === 'accuracy' && row.lowData;
              return (
                <tr key={row.profileId} data-me={row.profileId === meId} data-low={low}>
                  <td className={`rank ${styles.rank}`} data-top={rank ?? undefined}>
                    {rank===null ? '—' : `#${rank}`}
                  </td>
                  <td data-label="Участник">
                    <div className="table-value table-value--stack">
                      <SeasonPlayerCell row={row} meId={meId} />
                      {low && <span className="card__meta">мало ответов для зачёта</span>}
                    </div>
                  </td>
                  {mode === 'distance' && (
                    <>
                      <td data-label="Клетка">
                        <span className="table-value">
                          <strong>{row.position}</strong>
                        </span>
                      </td>
                      <td className="card__meta" data-label="Финиш">
                        {row.finishedAt
                          ? new Date(row.finishedAt).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' })
                          : 'в пути'}
                      </td>
                    </>
                  )}
                  {mode === 'points' && (
                    <>
                      <td data-label="Очки">
                        <strong>{row.points}</strong>
                      </td>
                      <td data-label="Клетка">{row.position}</td>
                    </>
                  )}
                  {mode === 'accuracy' && (
                    <>
                      <td data-label="Точность">
                        <strong>{formatAccuracy(row.accuracy)}</strong>
                      </td>
                      <td data-label="Верно">{row.correct}</td>
                      <td data-label="Ответов">{row.answered}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
        </div>
      </div>
    </Panel>
  );
}

function DayResultsView({
  closedDays,
  dayResults,
  meId,
}: {
  closedDays: ClosedMatchdayOption[];
  dayResults: MatchdayResultView[];
  meId: string | null;
}) {
  if (closedDays.length === 0) {
    return <EmptyState title="Пока нет закрытых дней" text="Итоги по дню появятся после того, как первый игровой день будет подведён." />;
  }

  return (
    <>
      {dayResults.length === 0 ? (
        <EmptyState title="Нет данных за этот день" text="Для выбранного дня пока нет результатов." />
      ) : (
        <table className={`table table--cards ${styles.table}`}>
          <thead>
            <tr>
              <th>Место</th>
              <th>Участник</th>
              <th>Верно</th>
              <th>Всего</th>
              <th>Точность</th>
              <th>Кубик за день</th>
            </tr>
          </thead>
          <tbody>
            {dayResults.map((row) => (
              <tr key={row.profileId} data-me={row.profileId === meId}>
                <td className={`rank ${styles.rank}`} data-top={row.rank && row.rank <= 3 ? row.rank : undefined}>
                  {row.rank ? `#${row.rank}` : '—'}
                </td>
                <td data-label="Участник">
                  <PlayerCell nickname={row.nickname} avatarUrl={row.avatarUrl} profileId={row.profileId} meId={meId} />
                </td>
                <td data-label="Верно">
                  <strong>{row.correct}</strong>
                </td>
                <td data-label="Всего">{row.total}</td>
                <td data-label="Точность">{formatDayAccuracy(row.correct, row.total)}</td>
                <td data-label="Кубик за день">
                  <span className={styles.dailyDie}>
                    {row.dieTier&&<img src={`/art/reward/details/dice-${row.dieTier}.webp`} alt="" loading="lazy"/>}
                    <span>{dayResultDieLabel(row.dieTier) ?? '—'}{row.bonusHit ? ' (+бонус)' : ''}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
