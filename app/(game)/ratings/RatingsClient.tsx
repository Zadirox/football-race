'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import styles from './ratings-room.module.css';
import '../art75-compact.css';
import Link from 'next/link';
import { Panel, EmptyState } from '@/components/ui/Panel';
import { avatarColor } from '@/components/map/MapBoard';
import { dayResultDieLabel, formatDayAccuracy } from '@/lib/game/day-results';
import { formatAccuracy, type RatingRow } from '@/lib/game/scoring';
import type { ClosedMatchdayOption } from '@/lib/repo/matchday-results';
import type { MatchdayResultView } from '@/lib/types';

type Mode = 'distance' | 'points' | 'accuracy' | 'manager' | 'collector' | 'day';

export type Accuracy2View = {
  profileId: string;
  answered: number;
  correct: number;
  rawAccuracy: number | null;
  adjustedAccuracy: number | null;
  calibration: boolean;
  status: 'calibration' | 'rated';
  minAnswers: number;
};

export type ManagerRatingView = {
  profileId: string;
  nickname: string;
  avatarUrl?: string | null;
  status: 'calibration' | 'rated';
  calibration: boolean;
  finalizedSlots: number;
  sumFinalizedMultipliers: number;
  managerScore: number | null;
  preliminary: boolean;
};

export type CollectorRatingView = {
  profileId: string;
  nickname: string;
  avatarUrl?: string | null;
  status: 'preliminary' | 'ready';
  calibration: boolean;
  uniqueOwned: number;
  uniqueCatalog: number;
  unresolvedOwned: number;
  collectorScore: number | null;
  preliminary: boolean;
};

export type CatchupPreview = {
  gameDate: string;
  pointsMultiplier: number;
  pointsGapPercent: number;
  pointsBand: string;
  top3AveragePoints: number;
  distanceGapPercent: number;
  distanceRewardTier: string;
  distanceCubesTotal: number;
  activeCount: number;
  preview: boolean;
};

const TABS: Array<{ key: Mode; label: string }> = [
  { key: 'distance', label: 'Дистанция' },
  { key: 'points', label: 'Очки' },
  { key: 'accuracy', label: 'Точность 2.0' },
  { key: 'manager', label: 'Менеджер' },
  { key: 'collector', label: 'Коллекционер' },
  { key: 'day', label: 'За день' },
];

function formatGameDate(gameDate: string): string {
  const date = new Date(`${gameDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return gameDate;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' });
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1).replace(/\.0$/, '')}%`;
}

function distanceRewardLabel(tier: string): string {
  switch (tier) {
    case 'wood_1': return '1 деревянный кубик';
    case 'silver_1': return '1 серебряный кубик';
    case 'silver_2': return '2 серебряных кубика';
    case 'silver_3': return '3 серебряных кубика';
    default: return 'нет награды';
  }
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

type Medal = { profileId: string; nickname: string; avatarUrl?: string | null; rank: number };
function Podium({ leaders, meId }: { leaders: Medal[]; meId: string | null }) {
  if (!leaders.length) return null;
  const ordered = [...leaders].sort((a,b)=>a.rank-b.rank);
  return <div className={`frl-podium ${styles.podium}`} data-count={leaders.length} aria-label="Лидеры зачёта">
    {ordered.map(row => <article className={`frl-podium-cell frl-podium-${row.rank} ${styles.stand}`} key={row.profileId} data-place={row.rank}>
      <div className="frl-racing-number" aria-hidden="true">{String(row.rank).padStart(2,'0')}</div>
      <Link href={`/profile/${row.profileId}`} aria-label={`Место ${row.rank}: ${row.nickname}${row.profileId === meId ? ', вы' : ''}`} className={`${styles.leaderLink} frl-pilot`} data-me={row.profileId === meId}>
        <div className={styles.portrait}>
          {row.rank === 1 && <svg aria-hidden="true" className={styles.crown} viewBox="0 0 42 28"><path d="M5 8l8 6 8-11 8 11 8-6-4 17H9z" fill="#c88a37" stroke="#ffe0a2" strokeWidth="2" /><path d="M9 21h24m-12-9v5" stroke="#ffedc5" strokeWidth="1.6" /><circle cx="21" cy="3" r="2" fill="#fff1d0" /></svg>}
          <Avatar name={row.nickname} avatarUrl={row.avatarUrl} />
        </div>
        <div className="frl-pilot-info">
          <p>{row.rank === 1 ? 'Лидер' : `Место ${row.rank}`}</p>
          <h3 className={styles.nameplate}>{row.nickname}{row.profileId === meId ? <span className="frl-you"> вы</span> : ''}</h3>
          <div className="frl-score">#{row.rank}</div>
        </div>
      </Link>
      <div className={styles.step} aria-hidden="true">{row.rank}</div>
      <svg aria-hidden="true" className={styles.laurel} viewBox="0 0 74 40" fill="none" stroke="currentColor" strokeWidth="1.15"><path d="M32 36C16 33 8 22 5 5m37 31C58 33 66 22 69 5M15 25C8 24 6 19 4 15m15 15C11 32 7 28 5 24m21 10c-4-1-8-7-8-12m-5-3c-3-3-4-7-3-11m49 17c7-1 9-6 11-10M55 30c8 2 12-2 14-6m-21 10c4-1 8-7 8-12m5-3c3-3 4-7 3-11" /></svg>
    </article>)}
  </div>;
}

export function RatingsClient({
  rows,
  meId,
  closedDays,
  selectedDayId,
  dayResults,
  preferDay = false,
  accuracy2ById = {},
  managerRows = [],
  collectorRows = [],
  catchupPreview = null,
}: {
  rows: RatingRow[];
  meId: string | null;
  closedDays: ClosedMatchdayOption[];
  selectedDayId: string | null;
  dayResults: MatchdayResultView[];
  preferDay?: boolean;
  accuracy2ById?: Record<string, Accuracy2View>;
  managerRows?: ManagerRatingView[];
  collectorRows?: CollectorRatingView[];
  catchupPreview?: CatchupPreview | null;
}) {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get('mode');
  const initialMode: Mode = modeParam === 'collection' ? 'collector' : modeParam === 'day' ? 'day' : modeParam === 'accuracy' ? 'accuracy' : modeParam === 'manager' ? 'manager' : (preferDay ? 'day' : 'distance');
  const [mode, setMode] = useState<Mode>(initialMode);
  const router = useRouter();
  const pathname = usePathname();
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  function moveTab(event: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next = event.key === 'ArrowRight' ? (i + 1) % TABS.length : event.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : -1;
    if (next < 0) return;
    const tab = TABS[next];
    if (!tab) return;
    event.preventDefault();
    setMode(tab.key);
    tabsRef.current[next]?.focus();
  }

  const byDistance = rows;
  const byPoints = [...rows].sort((a, b) => a.pointsRank - b.pointsRank);
  const byAccuracy = [...rows].sort((a, b) => {
    const aa = accuracy2ById[a.profileId];
    const bb = accuracy2ById[b.profileId];
    const av = aa?.adjustedAccuracy ?? -1;
    const bv = bb?.adjustedAccuracy ?? -1;
    if (bv !== av) return bv - av;
    if (b.answered !== a.answered) return b.answered - a.answered;
    return b.correct - a.correct;
  });
  const byManager = [...managerRows].sort((a, b) => (b.managerScore ?? -1) - (a.managerScore ?? -1) || b.finalizedSlots - a.finalizedSlots || a.profileId.localeCompare(b.profileId));
  const byCollector = [...collectorRows].sort((a, b) => (b.collectorScore ?? -1) - (a.collectorScore ?? -1) || b.uniqueOwned - a.uniqueOwned || a.profileId.localeCompare(b.profileId));

  const list = mode === 'distance' ? byDistance : mode === 'points' ? byPoints : byAccuracy;
  const placement = (row: RatingRow) => mode === 'distance' ? row.distanceRank : mode === 'points' ? row.pointsRank : null;
  const leaders = (mode === 'day'
    ? dayResults.flatMap(row => row.rank === undefined ? [] : [{ ...row, rank: row.rank }])
    : mode === 'manager'
      ? byManager.filter(r => r.managerScore !== null).slice(0, 3).map((r, i) => ({ profileId: r.profileId, nickname: r.nickname, avatarUrl: r.avatarUrl, rank: i + 1 }))
      : mode === 'collector'
        ? byCollector.filter(r => r.collectorScore !== null).slice(0, 3).map((r, i) => ({ profileId: r.profileId, nickname: r.nickname, avatarUrl: r.avatarUrl, rank: i + 1 }))
        : mode === 'accuracy'
          ? byAccuracy.filter(r => (accuracy2ById[r.profileId]?.adjustedAccuracy ?? null) !== null).slice(0, 3).map((r, i) => ({ profileId: r.profileId, nickname: r.nickname, avatarUrl: r.avatarUrl, rank: i + 1 }))
          : list.flatMap(row => { const rank = placement(row); return rank === null ? [] : [{ ...row, rank }]; })).slice(0, 3);

  const isCollectorMode = mode === 'collector';
  const screenTitle = isCollectorMode ? 'Коллекционер' : 'Рейтинги';
  const screenSub = isCollectorMode ? 'Коллекция как витрина достижений. Карточки не дают бустов и не участвуют в старте.' : 'Дистанция, очки, точность и новые показатели сезона. Компенсация и новые рейтинги работают в режиме предварительного расчёта до включения B4.';
  const screenIndex = isCollectorMode ? '07' : '06';
  return (
    <section className={`fr-leaders ${isCollectorMode ? 'frl-collector' : 'frl-rankings'}`} data-frl-root="" data-frl-section={isCollectorMode ? 'collector' : 'ratings'}>
      <div className={`frl-stage ${isCollectorMode ? 'frl-gallery-stage' : ''}`}>
        <header className="frl-head">
          <div>
            <p className="frl-overline">Футбольная гонка <span>{screenIndex}</span></p>
            <h1>{screenTitle}</h1>
            <p className="frl-caption">{screenSub}</p>
          </div>
          <div className="frl-index" aria-hidden="true">{screenIndex}</div>
        </header>
      <div className={styles.room}>
        <div className={styles.scoreboard}>
          <div className={styles.filters}>
            <div className={styles.tabs} role="tablist" aria-label="Вид рейтинга">
              {TABS.map((tab, i) => <button key={tab.key} id={`rating-tab-${tab.key}`}
                ref={el => { tabsRef.current[i] = el; }} type="button" role="tab" aria-selected={mode === tab.key}
                aria-controls="rating-table" tabIndex={mode === tab.key ? 0 : -1}
                onClick={() => setMode(tab.key)} onKeyDown={event => moveTab(event, i)}>{tab.label}</button>)}
            </div>
            {mode === 'day' && closedDays.length > 0 && <label className={styles.date}>Игровой день
              <select value={selectedDayId ?? ''} onChange={event => router.push(`${pathname}?day=${encodeURIComponent(event.target.value)}`, { scroll: false })}>
                {closedDays.map(day => <option key={day.id} value={day.id}>{formatGameDate(day.gameDate)}</option>)}
              </select>
            </label>}
          </div>
          <Podium leaders={leaders} meId={meId} />
        </div>

        {catchupPreview && mode !== 'day' && (
          <div className={styles.catchupCard} aria-label="Предварительный расчёт компенсации">
            <div className={styles.catchupTitle}>Компенсация отставания (предварительный расчёт)</div>
            <div className={styles.catchupGrid}>
              <div><span className={styles.catchupLabel}>Игровой день</span><strong>{formatGameDate(catchupPreview.gameDate)}</strong></div>
              <div><span className={styles.catchupLabel}>Ваш множитель очков</span><strong>×{catchupPreview.pointsMultiplier.toFixed(2)}</strong></div>
              <div><span className={styles.catchupLabel}>Отставание по очкам</span><strong>{formatPct(catchupPreview.pointsGapPercent)}</strong></div>
              <div><span className={styles.catchupLabel}>Ориентир топ-3 (очки)</span><strong>{catchupPreview.top3AveragePoints.toFixed(1)}</strong></div>
              <div><span className={styles.catchupLabel}>Компенсация дистанции</span><strong>{distanceRewardLabel(catchupPreview.distanceRewardTier)}</strong></div>
              <div><span className={styles.catchupLabel}>Активных участников</span><strong>{catchupPreview.activeCount}</strong></div>
            </div>
            <p className={styles.catchupNote}>Множитель применяется только к правильным прогнозам, точным счетам и бонусам карточек. Достижения не умножаются. До включения B4 значения показаны как предварительный расчёт по текущему снимку.</p>
          </div>
        )}

        <div id="rating-table" role="tabpanel" aria-labelledby={`rating-tab-${mode}`}>
          {mode === 'day' ? (
            <DayResultsView closedDays={closedDays} dayResults={dayResults} meId={meId} />
          ) : mode === 'manager' ? (
            <ManagerView rows={byManager} meId={meId} />
          ) : mode === 'collector' ? (
            <CollectorView rows={byCollector} meId={meId} />
          ) : list.length === 0 ? (
            <EmptyState title="Пока пусто" text="Рейтинг появится, как только участники сделают первые броски и ответят на вопросы." />
          ) : (
            <table className={`table table--cards ${styles.table}`}>
              <thead>
                <tr>
                  <th>Место</th>
                  <th>Участник</th>
                  {mode === 'distance' && (<><th>Клетка</th><th>Финиш</th></>)}
                  {mode === 'points' && (<><th>Очки</th><th>Клетка</th></>)}
                  {mode === 'accuracy' && (<><th>Скорр. точность</th><th>Обычная точность</th><th>Верно</th><th>Ответов</th><th>Статус</th></>)}
                </tr>
              </thead>
              <tbody>
                {list.map((row, idx) => {
                  const a2 = accuracy2ById[row.profileId];
                  const rank = mode === 'accuracy' ? idx + 1 : placement(row);
                  const low = mode === 'accuracy' && !!a2?.calibration;
                  return (
                    <tr key={row.profileId} data-me={row.profileId === meId} data-low={low}>
                      <td className={`rank ${styles.rank}`} data-top={rank ?? undefined}>{rank === null ? '—' : `#${rank}`}</td>
                      <td data-label="Участник">
                        <div className="table-value table-value--stack">
                          <SeasonPlayerCell row={row} meId={meId} />
                          {mode === 'accuracy' && low && <span className="card__meta">калибровка (минимум {a2?.minAnswers ?? 50} ответов)</span>}
                        </div>
                      </td>
                      {mode === 'distance' && (
                        <>
                          <td data-label="Клетка"><span className="table-value"><strong>{row.position}</strong></span></td>
                          <td className="card__meta" data-label="Финиш">{row.finishedAt ? new Date(row.finishedAt).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' }) : 'в пути'}</td>
                        </>
                      )}
                      {mode === 'points' && (
                        <>
                          <td data-label="Очки"><strong>{row.points}</strong></td>
                          <td data-label="Клетка">{row.position}</td>
                        </>
                      )}
                      {mode === 'accuracy' && (
                        <>
                          <td data-label="Скорр. точность"><strong>{formatPct((a2?.adjustedAccuracy ?? null) !== null ? (a2!.adjustedAccuracy! * 100) : null)}</strong></td>
                          <td data-label="Обычная точность">{formatAccuracy(row.accuracy)}</td>
                          <td data-label="Верно">{row.correct}</td>
                          <td data-label="Ответов">{row.answered}</td>
                          <td data-label="Статус">{a2?.calibration ? 'Калибровка' : 'Зачёт'}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.explainGrid}>
          <section className={styles.explainCard}>
            <h3 className={styles.explainTitle}>Уровни выступлений карточек</h3>
            <p className={styles.explainText}>Хорошее выступление — ×1. Отличное выступление — ×1,5. Герой матча — ×2. Применяется максимальный доказанный уровень.</p>
          </section>
          <section className={styles.explainCard}>
            <h3 className={styles.explainTitle}>Рейтинг «Менеджер»</h3>
            <p className={styles.explainText}>Сумма финальных множителей выступлений / (2 × число финальных учтённых слотов) × 100%. Минимум 20 слотов. До порога — калибровка.</p>
          </section>
          <section className={styles.explainCard}>
            <h3 className={styles.explainTitle}>Рейтинг «Коллекционер»</h3>
            <p className={styles.explainText}>Уникальные футболисты во владении / уникальные футболисты в каталоге × 100%. Клубная и национальная карточка одного футболиста считаются одним футболистом.</p>
          </section>
        </div>
      </div>
      </div>
    </section>
  );
}

function ManagerView({ rows, meId }: { rows: ManagerRatingView[]; meId: string | null }) {
  return (
    <table className={`table table--cards ${styles.table}`}>
      <thead><tr><th>Место</th><th>Участник</th><th>Рейтинг менеджера</th><th>Финальные слоты</th><th>Сумма множителей</th><th>Статус</th></tr></thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.profileId} data-me={row.profileId === meId} data-low={row.calibration}>
            <td className={`rank ${styles.rank}`} data-top={i + 1}>#{i + 1}</td>
            <td data-label="Участник"><div className="table-value table-value--stack"><PlayerCell nickname={row.nickname} avatarUrl={row.avatarUrl} profileId={row.profileId} meId={meId} />{row.calibration && <span className="card__meta">калибровка (минимум 20 слотов)</span>}</div></td>
            <td data-label="Рейтинг менеджера"><strong>{row.managerScore === null ? '—' : formatPct(row.managerScore)}</strong></td>
            <td data-label="Финальные слоты">{row.finalizedSlots}</td>
            <td data-label="Сумма множителей">{row.sumFinalizedMultipliers.toFixed(1).replace(/\.0$/, '')}</td>
            <td data-label="Статус">{row.preliminary ? 'Предварительно' : row.calibration ? 'Калибровка' : 'Зачёт'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CollectorView({ rows, meId }: { rows: CollectorRatingView[]; meId: string | null }) {
  return (
    <table className={`table table--cards ${styles.table}`}>
      <thead><tr><th>Место</th><th>Участник</th><th>Коллекция</th><th>Уникальные</th><th>Каталог</th><th>Статус</th></tr></thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.profileId} data-me={row.profileId === meId} data-low={row.preliminary}>
            <td className={`rank ${styles.rank}`} data-top={i + 1}>#{i + 1}</td>
            <td data-label="Участник"><div className="table-value table-value--stack"><PlayerCell nickname={row.nickname} avatarUrl={row.avatarUrl} profileId={row.profileId} meId={meId} />{row.preliminary && <span className="card__meta">предварительный результат при неполном маппинге</span>}</div></td>
            <td data-label="Коллекция"><strong>{row.collectorScore === null ? '—' : formatPct(row.collectorScore)}</strong></td>
            <td data-label="Уникальные">{row.uniqueOwned}</td>
            <td data-label="Каталог">{row.uniqueCatalog || '—'}</td>
            <td data-label="Статус">{row.preliminary ? 'Предварительно' : 'Зачёт'}</td>
          </tr>
        ))}
      </tbody>
    </table>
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
                    {row.dieTier && <img src={`/art/reward/details/dice-${row.dieTier}.webp`} alt="" loading="lazy" />}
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
