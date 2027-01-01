'use client';

import { useEffect, useMemo, useState, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Panel } from '@/components/ui/Panel';
import { FutCard } from '@/components/cards/FutCard';
import { formatRuDayMonth, formatRuTimeMsk } from '@/lib/format';
import { teamDisplay } from '@/lib/data/team-names';
import { ROLE_LABEL_RU } from '@/lib/game/cards-ui';
import { useLiveImpact } from '@/lib/bonus2/use-live-impact';
import { MatchBonusPanel } from './MatchBonusPanel';
import { liveImpactLabel,type LiveImpactView } from '@/lib/bonus2/live-view';
import type { LineupSlotView, MatchView } from '@/lib/types';
import { EliteEnergyOverlay, type EliteEnergyEvent, type EliteEnergyLevel } from '@/components/effects/EliteEnergyOverlay';
import { ART9_DEMO_MATCHES, ART9_DEMO_MATCH_META, ART9_DEMO_LINEUPS, type DemoMatchMeta } from './match-art9-demo';
import styles from './match-art9.module.css';

const STATUS_LABEL: Record<MatchView['status'], string> = {
  NS: 'Ожидание матча', LIVE: 'Live', HT: 'Перерыв', FT: 'Завершён', PST: 'Перенесён', CANC: 'Отменён', ABD: 'Прерван',
};
const SLOT_LABEL: Record<string, string> = { GK: 'Вратарь', OF1: 'Полевой 1', OF2: 'Полевой 2' };
type Pane = 'overview' | 'team' | 'player';
const TABS: Record<Pane, string> = { overview: 'Обзор', team: 'Статистика команд', player: 'Выступления' };
type Status = 'confirmed' | 'review' | 'upcoming' | 'other';
type Filter = 'all' | Status;

type Props = {
  matches: MatchView[];
  gameDate?: string;
  lineupsByMatch?: Record<string, LineupSlotView[]>;
  squadMatchIds?: string[];
  paidSquadMatchIds?: string[];
  paidSquadAwards?: {id:string;multiplier:number;playerName:string;awardedAt:string}[];
  isAuthenticated?: boolean;
  /** Только явный no-DB режим, переданный серверной страницей. */
  demo?: boolean;
};

const kickoffMsk = (iso: string) => formatRuTimeMsk(iso);
const dateMsk = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', timeZone: 'Europe/Moscow',
  }).format(date);
};
const norm = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
const plural = new Intl.PluralRules('ru');
const goalLabel = (n: number) => n + ' ' + (({ one: 'гол', few: 'гола', many: 'голов' } as Record<string, string>)[plural.select(n)] ?? 'голов');
const assistLabel = (n: number) => n + ' ' + (({ one: 'ассист', few: 'ассиста', many: 'ассистов' } as Record<string, string>)[plural.select(n)] ?? 'ассистов');
const number = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function statusOf(match: MatchView, meta?: DemoMatchMeta): { key: Status; label: string; hint: string } {
  if (meta) {
    if (meta.status === 'confirmed') return { key: 'confirmed', label: 'Подтверждён', hint: 'Итоговый протокол' };
    if (meta.status === 'review') return { key: 'review', label: 'Ожидает подтверждения', hint: 'Счёт и статистика предварительные' };
    return { key: 'upcoming', label: 'Ожидание матча', hint: 'Статистика появится после начала игры' };
  }
  switch (match.status) {
    case 'FT': return { key: 'confirmed', label: STATUS_LABEL.FT, hint: 'Начисления доступны после подтверждения отчётов' };
    case 'LIVE': case 'HT': return { key: 'review', label: STATUS_LABEL[match.status], hint: 'Счёт и статистика предварительные' };
    case 'NS': return { key: 'upcoming', label: STATUS_LABEL.NS, hint: 'Статистика появится после начала игры' };
    default: return { key: 'other', label: STATUS_LABEL[match.status], hint: 'Обычный игровой протокол недоступен' };
  }
}

function Arrow() {
  return <svg width="12" height="12" viewBox="0 0 16 16" focusable="false" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12 12 4M6 4h6v6" /></svg>;
}

function Badge({ status }: { status: ReturnType<typeof statusOf> }) {
  return <span className={'mc-badge mc-badge--' + status.key}><span aria-hidden="true" />{status.label}</span>;
}

function Crest({ name, url, color, small = false }: { name: string; url: string | null; color: string; small?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return <span className={'mc-crest' + (small ? ' mc-crest--sm' : '')} style={{ '--mc-club': color } as CSSProperties}>
    {url && failedUrl !== url
      ? <img src={url} alt="" loading={small ? 'lazy' : 'eager'} onError={() => setFailedUrl(url)} />
      : <span aria-hidden="true">{teamDisplay(name).short || 'FC'}</span>}
  </span>;
}

function Score({ match, mini = false }: { match: MatchView; mini?: boolean }) {
  const className = mini ? 'mc-mini-score' : 'mc-score';
  if (match.homeScore != null && match.awayScore != null) {
    return <span className={className} aria-label={'Счёт ' + match.homeScore + ' : ' + match.awayScore}><strong>{match.homeScore}</strong><i>:</i><strong>{match.awayScore}</strong></span>;
  }
  const time = kickoffMsk(match.kickoffUtc);
  return match.status === 'NS'
    ? <span className={className + (mini ? '' : ' mc-score--kickoff')} aria-label={'Начало в ' + time}>{time}</span>
    : <span className={className + (mini ? '' : ' mc-score--kickoff')} aria-label="Счёт недоступен">— : —</span>;
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mc-empty"><div className="mc-empty-symbol" aria-hidden="true">—</div><div><h3>{title}</h3><p>{children}</p></div></div>;
}

function MatchHeading({ archive }: { archive: boolean }) {
  return <header className="mc-heading"><div>
    <p className="mc-kicker">Футбольный эфир <span aria-hidden="true">/</span> {archive ? '02' : '01'}</p>
    <h1>{archive ? 'Архив матчей' : 'Матч тура'}</h1>
    <p className="mc-lead">{archive ? 'Протоколы, ближайшие матчи и результаты на проверке.' : 'Счёт, статистика команд и вклад футболистов.'}</p>
  </div><div className="mc-nav">
    <Link href="/analytics?tab=history" className="mc-text-button">История начислений <span aria-hidden="true"><Arrow /></span></Link>
  </div></header>;
}

function StatGrid({ match, meta, expanded }: { match: MatchView; meta?: DemoMatchMeta; expanded?: boolean }) {
  const s = match.stats;
  const rows: [string, number | null, number | null, string?][] = [
    ['Владение мячом', s.possessionHome, s.possessionAway, '%'],
    ['Удары', meta?.shots?.[0] ?? null, meta?.shots?.[1] ?? null],
    ['Удары в створ', s.shotsOnTargetHome, s.shotsOnTargetAway],
    ['Угловые', s.cornersHome, s.cornersAway],
  ];
  if (!meta && expanded) rows.push(['Жёлтые карточки', s.yellowCardsHome, s.yellowCardsAway], ['Красные карточки', s.redCardsHome, s.redCardsAway]);
  if (rows.every(([, h, a]) => h == null && a == null)) return <Empty title="Статистики пока нет">{statusOf(match, meta).hint}.</Empty>;
  return <div className="mc-stat-list">
    <div className="mc-stat-key"><span>{teamDisplay(match.homeName).name}</span><span>{teamDisplay(match.awayName).name}</span></div>
    {rows.map(([name, home, away, unit = '']) => {
      const known = typeof home === 'number' && Number.isFinite(home) && typeof away === 'number' && Number.isFinite(away);
      const share = known && home! + away! > 0 ? Math.max(0, Math.min(100, home! / (home! + away!) * 100)) : 50;
      return <div className="mc-stat-row" key={name}>
        <div><strong>{home == null || !Number.isFinite(home) ? '—' : home + unit}</strong><span>{name}</span><strong>{away == null || !Number.isFinite(away) ? '—' : away + unit}</strong></div>
        <div className="mc-stat-track" data-unavailable={!known} aria-hidden="true" style={{
          '--mc-share': share + '%', '--mc-home': meta?.homeColor ?? '#87d7ff', '--mc-away': meta?.awayColor ?? '#fb656b',
        } as CSSProperties}><b /><b /></div>
      </div>;
    })}
  </div>;
}

function Scoreboard({ match, meta }: { match: MatchView; meta?: DemoMatchMeta }) {
  const homeColor = meta?.homeColor ?? '#87d7ff';
  const awayColor = meta?.awayColor ?? '#fb656b';
  const status = statusOf(match, meta);
  return <div className="mc-scoreboard" style={{ '--mc-home': homeColor, '--mc-away': awayColor } as CSSProperties}>
    <div className="mc-score-curve" aria-hidden="true" />
    <div className="mc-scoremeta"><span>{match.leagueTitle}{meta ? ' / ' + meta.round : ''}</span><Badge status={status} /></div>
    <div className="mc-versus">
      <div className="mc-club"><Crest name={match.homeName} url={match.homeLogo} color={homeColor} /><strong>{teamDisplay(match.homeName).name}</strong></div>
      <div className="mc-result"><Score match={match} /><span>{dateMsk(match.kickoffUtc)} · {kickoffMsk(match.kickoffUtc)}{match.minute != null ? ' · ' + match.minute + '′' : ''}</span></div>
      <div className="mc-club"><Crest name={match.awayName} url={match.awayLogo} color={awayColor} /><strong>{teamDisplay(match.awayName).name}</strong></div>
    </div>
    <div className="mc-scorefooter"><span>{status.hint}</span><span>{meta ? 'Демо-данные' : (match.questionCount > 0 ? 'Прогнозы: ' + match.myAnswered + '/' + match.questionCount : 'МСК')}</span></div>
  </div>;
}

function multiplierText(slot: LineupSlotView) {
  // Источник значения — только подтверждённое поле server evaluation, отдельно от компенсации.
  return slot.bonusAwarded && slot.performanceMultiplier != null && Number.isFinite(slot.performanceMultiplier)
    ? '×' + number.format(slot.performanceMultiplier) : null;
}
function levelFromPerformanceMultiplier(multiplier: number | null | undefined): EliteEnergyLevel | null {
  return multiplier === 2 ? 'x2' : multiplier === 1.5 ? 'x1_5' : multiplier === 1 ? 'x1' : null;
}
function playerKey(slot: LineupSlotView) { return slot.card?.instanceId ?? slot.slot; }
function isRequested(slot: LineupSlotView, key: string | null) {
  return key !== null && (key === playerKey(slot) || key === slot.card?.id || key === slot.slot);
}

function SquadContribution({ matchId, finished, paid }: { matchId: string; finished: boolean; paid: boolean }) {
  return <section className="mc-contribution">
    <div><span className="mc-kicker">Ваш состав</span><h2>Состав 5+2</h2></div>
    <p>{paid ? 'Все пять мест в зачёте.' : 'Начисления для этого формата выключены.'}</p>
    <Link className="btn btn--primary" href={`/lineups?squad=${matchId}${finished ? '&view=protocol' : ''}`}>
      {finished ? 'Протокол выступлений' : 'Открыть состав'}
    </Link>
  </section>;
}

function Contribution({ slots, meta, isAuthenticated, select,live }: {
  slots: LineupSlotView[]; meta?: DemoMatchMeta; isAuthenticated: boolean; select: (id: string) => void;live:LiveImpactView[];
}) {
  const filled = slots.filter(s => s.card != null);
  return <section className="mc-contribution"><div><span className="mc-kicker">Ваш состав{meta ? ' · демо' : ''}</span><h2>Личный вклад</h2></div>
    {filled.length ? filled.map(slot => {
      const p = meta?.players.find(x => x.id === slot.card?.id);
      const update=live.find(i=>i.cardId===slot.card?.instanceId);
      return <button type="button" className="mc-contrib-row" key={slot.slot} onClick={() => select(playerKey(slot))}>
        <span>{slot.card?.playerName}<small>{p ? goalLabel(p.goals) + ' · ' + assistLabel(p.assists) : (slot.bonusAwarded ? 'Бонус начислен' : update ? liveImpactLabel({...update,multiplier:null}) : slot.performanceStats ? (slot.performanceStats.stable?'Статистика проверена':'Предварительные данные') : SLOT_LABEL[slot.slot] + ' · ожидает данных')}</small></span>
        <strong>{update?.multiplier!=null&&!slot.bonusAwarded?`×${number.format(update.multiplier)}`:multiplierText(slot)}</strong><b aria-hidden="true"><Arrow /></b>
      </button>;
    }) : <Empty title={isAuthenticated || meta ? 'Состав в ожидании' : 'Ваш состав'}>{meta ? 'В этом матче ещё нет доступных выступлений.' : isAuthenticated ? <>На этот матч у вас не выставлен состав. <Link href="/lineups">Открыть составы</Link></> : 'Войдите, чтобы увидеть свой состав для матча.'}</Empty>}
  </section>;
}

function PlayerPane({ slots, meta, player, setPlayer, isAuthenticated,live,status }: {
  slots: LineupSlotView[]; meta?: DemoMatchMeta; player: string | null; setPlayer: (id: string) => void; isAuthenticated: boolean;live:LiveImpactView[];status:MatchView['status'];
}) {
  const filled = slots.filter(s => s.card != null);
  const slot = filled.find(s => isRequested(s, player)) ?? filled[0];
  const card = slot?.card;
  if (!slot || !card) return <Empty title="Выступлений пока нет">{!isAuthenticated && !meta ? 'Войдите, чтобы увидеть свой состав.' : 'Когда появится протокол, здесь будут минуты, результат и начисление.'}</Empty>;
  const p = meta?.players.find(x => x.id === card.id);
  const update=live.find(i=>i.cardId===card.instanceId);
  const stats=p??(update?.updatedAt?update:slot.performanceStats);
  const fields: [string, string | number][] = [['Оценка', stats?.rating!=null ? number.format(stats.rating) : '—'], ['На поле', stats?.minutes!=null ? stats.minutes + '′' : '—'],
    ['Голы', stats?.goals ?? '—'], ['Ассисты', stats?.assists ?? '—'], ['В створ', stats?.shots ?? '—']];
  const additional: [string,number|string][] = [['Удары',update?.shotsTotal??'—'],['Ключевые передачи',update?.keyPasses??'—'],['Обводки',update?.dribblesWon??'—'],['Отборы',update?.tacklesWon??'—'],['Перехваты',update?.interceptions??'—'],['Выносы',update?.clearances??'—'],['Сейвы',update?.saves??'—'],['Отражённые пенальти',update?.penaltiesSaved??'—']];
  return <>
    <div className="mc-slots" role="group" aria-label="Футболисты в матче">
      {filled.map(s => <button key={s.slot} type="button" className="mc-pill" aria-pressed={s.slot === slot.slot} onClick={() => setPlayer(playerKey(s))}>{s.card?.playerName}</button>)}
    </div>
    <div className="mc-spotlight">
      <div className="mc-player-card">
        {p ? <div className="native-card is-compact" style={{ '--card-ratio': '504/748' } as CSSProperties}><img width="504" height="748" src={'/assets/art5/analytics/people/' + p.id + '-card.webp'} alt={card.playerName + ' · ' + card.rating} decoding="async" /></div>
          : <FutCard card={card} size="sm" interactive={false} className={styles.liveCard} />}
      </div>
      <div className="mc-player-body">
        <span className="mc-kicker">Личный вклад</span><h3>{card.playerName}</h3>
        <p className="mc-dim">{card.clubName ?? card.nationalTeam} · {card.position ?? ROLE_LABEL_RU[card.roleGroup]}</p>
        <div className="mc-pstats">{fields.map(([label, value]) => <div className="mc-pstat" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
        {p ? <ul className="mc-timeline" aria-label="Эпизоды футболиста">{p.events.map(([minute, label]) => <li key={minute + label}><strong>{minute}</strong><span>{label}</span></li>)}</ul>
          : <p className="mc-dim" aria-live="polite">{update?liveImpactLabel(update):slot.performanceStats ? (slot.performanceStats.stable?'Статистика прошла проверку стабильности.':'Предварительная статистика. Проверка продолжается.') : 'Индивидуальный протокол недоступен. Рейтинг карточки не является оценкой за матч.'}</p>}
        {!p&&<details className={styles.details}><summary>Подробная статистика</summary>
          <div className="mc-pstats">{additional.map(([label,value])=><div className="mc-pstat" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
        </details>}
      </div>
      <MatchBonusPanel slot={slot} status={status} impact={update}/>
    </div>
    {!meta && <details className={styles.details}><summary>Как подтверждаются множители?</summary><p>Базовый ×1: рейтинг ≥ 5,9 или гол, или ассист, или сейвы ≥ 3, или отборы ≥ 2 при подтверждённых данных. ×1,5 и ×2 зависят от позиции и подтверждённых показателей. Отсутствие данных не означает ноль; итоговый расчёт выполняет сервер.</p></details>}
  </>;
}

const FILTERS: Record<Filter, string> = { all: 'Все', confirmed: 'Подтверждённые', review: 'На проверке', upcoming: 'Предстоящие', other: 'Прочие' };

function Archive({ matches, metaById, demo }: { matches: MatchView[]; metaById: Record<string, DemoMatchMeta>; demo: boolean }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const filtered = matches.filter(m => {
    const meta = metaById[m.id];
    const search = norm([m.homeName, m.awayName, m.leagueTitle, teamDisplay(m.homeName).name, teamDisplay(m.awayName).name,
      meta?.homeShort ?? teamDisplay(m.homeName).short, meta?.awayShort ?? teamDisplay(m.awayName).short].join(' '));
    return (filter === 'all' || statusOf(m, meta).key === filter) && (!query || search.includes(norm(query)));
  });
  const filters = Object.entries(FILTERS) as [Filter, string][];
  return <>
    <MatchHeading archive />
    <div className="mc-archive-top">
      <div className="mc-archive-hero"><span className="mc-kicker">Журнал / Футбольный эфир</span><strong>Матч за матчем</strong><span>Откройте протокол, чтобы увидеть статистику и выступления.</span></div>
      <div className="mc-archive-meta"><strong>{String(matches.length).padStart(2, '0')}</strong><span>доступных<br />{demo ? 'демо-матча' : 'матча'}</span></div>
    </div>
    <div className="mc-filter-row">
      <div className="mc-slots" role="group" aria-label="Статус матча">{filters.filter(([key]) => key !== 'other' || !demo).map(([key, label]) =>
        <button type="button" key={key} className="mc-pill" aria-pressed={key === filter} onClick={() => setFilter(key)}>{!demo && key === 'confirmed' ? 'Завершённые' : !demo && key === 'review' ? 'В процессе' : label}</button>)}</div>
      <label className="mc-search"><span aria-hidden="true">⌕</span><input type="search" aria-label="Найти клуб или турнир" placeholder="Клуб или турнир" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    <div aria-live="polite">
      <div className="mc-list-heading"><span>Матчи / {demo ? 'Демо-данные' : 'Текущий сезон'}</span><span>Найдено: {filtered.length}</span></div>
      {filtered.length ? <ul className="mc-fixture-list">{filtered.map(match => {
        const meta = metaById[match.id];
        return <li key={match.id}><Link className="mc-fixture" href={'/matches?tab=overview&' + new URLSearchParams({ match: match.id }).toString()}>
          <span className="mc-fixture-date"><b>{dateMsk(match.kickoffUtc)}</b><small>{match.leagueTitle}{meta ? ' · ' + meta.round : ''}</small></span>
          <span className="mc-fixture-teams"><span><Crest name={match.homeName} url={match.homeLogo} small color={meta?.homeColor ?? '#87d7ff'} /><strong>{teamDisplay(match.homeName).name}</strong></span>
            <Score match={match} mini /><span><Crest name={match.awayName} url={match.awayLogo} small color={meta?.awayColor ?? '#fb656b'} /><strong>{teamDisplay(match.awayName).name}</strong></span></span>
          <span className="mc-fixture-state"><Badge status={statusOf(match, meta)} /><span className="mc-arrow" aria-hidden="true"><Arrow /></span></span>
        </Link></li>;
      })}</ul> : <Empty title="Матчей не найдено">Попробуйте другой запрос или выберите «Все».</Empty>}
    </div>
  </>;
}

function keyboardTab(event: KeyboardEvent<HTMLElement>) {
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>('[role="tab"]'));
  const current = tabs.indexOf(document.activeElement as HTMLAnchorElement);
  if (current < 0 || !tabs.length) return;
  const target = ({ Home: 0, End: tabs.length - 1, ArrowRight: (current + 1) % tabs.length, ArrowLeft: (current - 1 + tabs.length) % tabs.length } as Record<string, number>)[event.key];
  const next = target === undefined ? undefined : tabs[target];
  if (!next) return;
  event.preventDefault(); next.focus(); next.click();
}

const NO_META: Record<string, DemoMatchMeta> = {};
const NO_LINEUPS: Record<string, LineupSlotView[]> = {};

export function MatchesClient({ matches: suppliedMatches, gameDate, lineupsByMatch: suppliedLineups = NO_LINEUPS, squadMatchIds = [], paidSquadMatchIds = [], paidSquadAwards, isAuthenticated = false, demo = false }: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const archive = search.get('tab') === 'archive';
  const queryMatch = search.get('match');
  const queryPlayer = search.get('player');
  const queryPane = search.get('pane') === 'player' ? 'player' : search.get('pane') === 'team' ? 'team' : 'overview';
  const matches = demo ? ART9_DEMO_MATCHES : suppliedMatches;
  const lineupsByMatch = demo ? ART9_DEMO_LINEUPS : suppliedLineups;
  const metaById = demo ? ART9_DEMO_MATCH_META : NO_META;
  const [selectedId, setSelectedId] = useState<string | null>(queryMatch);
  const [pane, setPane] = useState<Pane>(queryPane);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(queryPlayer);
  const [league, setLeague] = useState<string | null>(null);
  const routeRef = useRef<HTMLDivElement>(null);
  const playerTabRef = useRef<HTMLButtonElement>(null);
  const shouldFocusPlayerTab = useRef(false);

  useEffect(() => {
    routeRef.current?.closest('.panel__body')?.scrollTo({ top: 0, behavior: 'auto' });
  }, [archive]);

  useEffect(() => {
    if (pane === 'player' && shouldFocusPlayerTab.current) {
      shouldFocusPlayerTab.current = false;
      playerTabRef.current?.focus();
    }
  }, [pane]);

  useEffect(() => {
    if (!queryMatch) return;
    setSelectedId(queryMatch);
    setLeague(null);
    setPane(queryPane);
    setSelectedPlayer(queryPlayer);
  }, [queryMatch, queryPane, queryPlayer]);

  const leagues = useMemo(() => [...new Map(matches.map(item => [item.leagueCode, item.leagueTitle])).entries()], [matches]);
  const visible = league ? matches.filter(m => m.leagueCode === league) : matches;
  const selected = visible.find(m => m.id === selectedId) ?? visible[0] ?? null;
  const unavailableRequested = !demo && queryMatch !== null && selectedId === queryMatch && !matches.some(m => m.id === queryMatch);
  const live=useLiveImpact(!demo&&!archive&&isAuthenticated&&Boolean(selected),selected?.id);
  const selectedLineup = selected ? (lineupsByMatch[selected.id] ?? []) : [];
  const selectedMeta = selected ? metaById[selected.id] : undefined;

  const eliteEvents = useMemo<EliteEnergyEvent[]>(() => {
    if (demo) return []; // Исторические демонстрационные начисления не проигрываются.
    const out: EliteEnergyEvent[] = [];
    for (const match of matches) for (const slot of lineupsByMatch[match.id] ?? []) {
      if (slot.bonusAwarded !== true || !slot.bonusEventId || !slot.bonusAwardedAt) continue;
      const level = levelFromPerformanceMultiplier(slot.performanceMultiplier);
      if (level) out.push({ key: 'ee:' + slot.bonusEventId, level, label: slot.card?.playerName ?? SLOT_LABEL[slot.slot], awardedAt: slot.bonusAwardedAt });
    }
    for (const award of paidSquadAwards ?? []) {
      const level=levelFromPerformanceMultiplier(award.multiplier);
      if(level) out.push({key:'ee:'+award.id,level,label:award.playerName,awardedAt:award.awardedAt});
    }
    return out;
  }, [demo, matches, lineupsByMatch, paidSquadAwards]);

  useEffect(() => {
    if (demo) return;
    const now = Date.now();
    const poll = matches.some(m => {
      if (m.status === 'LIVE' || m.status === 'HT') return true;
      if (m.status !== 'NS') return false;
      const kickoff = Date.parse(m.kickoffUtc);
      return Number.isFinite(kickoff) && kickoff <= now + 15 * 60_000 && kickoff >= now - 6 * 60_000;
    });
    if (!poll) return;
    const id = setInterval(() => { router.refresh(); }, 30_000);
    return () => clearInterval(id);
  }, [demo, matches, router]);

  const chooseMatch = (id: string) => { setSelectedId(id); setPane('overview'); setSelectedPlayer(null); };
  const showPlayer = (id: string) => { shouldFocusPlayerTab.current = true; setSelectedPlayer(id); setPane('player'); };

  return <Panel title="Матч-центр" subtitle="Матчи тура, составы и предварительная аналитика." size="wide" actions={<Link href="/predictions" className="btn btn--primary btn--sm">К прогнозам</Link>}>
    <EliteEnergyOverlay events={eliteEvents} demoControls={false} />
    <div className={'fr74-panel ' + styles.route} ref={routeRef}>
      <nav className="fr74-tabs" role="tablist" aria-label="Подразделы: Матч-центр" onKeyDown={keyboardTab}>
        <Link id="art9-match-tab" role="tab" aria-controls="art9-matches-screen" aria-selected={!archive} tabIndex={!archive ? 0 : -1} href="/matches?tab=overview">Match Center</Link>
        <Link id="art9-archive-tab" role="tab" aria-controls="art9-matches-screen" aria-selected={archive} tabIndex={archive ? 0 : -1} href="/matches?tab=archive">Архив матчей</Link>
      </nav>
      {demo && <div className="fr74-demo" role="note">Демонстрационные данные · не связаны с игрой</div>}
      <div className="fr74-content" data-art-screen={archive ? 'archive' : 'match'} id="art9-matches-screen" role="tabpanel" aria-labelledby={archive ? 'art9-archive-tab' : 'art9-match-tab'}>
        <article className={'fr-match fr-match--' + (archive ? 'archive' : 'match') + (!archive && unavailableRequested ? ' ' + styles.withNotice : '')} aria-label={archive ? 'Архив матчей' : 'Матч-центр'} data-mc-entry="">
          {archive ? <Archive matches={matches} metaById={metaById} demo={demo} /> : <>
            <MatchHeading archive={false} />
            {unavailableRequested && <p role="status" className={styles.requestNotice}>Запрошенный протокол недоступен в текущем игровом дне.{selected ? ' Ниже показан другой доступный матч.' : ''}</p>}
            {!demo && leagues.length > 1 && <div className={styles.leagueFilter}><label>Турнир <select value={league ?? ''} onChange={(event) => { setLeague(event.target.value || null); setSelectedId(null); setSelectedPlayer(null); setPane('overview'); }}>
              <option value="">Все турниры</option>{leagues.map(([code, title]) => <option value={code} key={code}>{title}</option>)}
            </select></label>{gameDate && <time dateTime={gameDate}>{formatRuDayMonth(gameDate)}</time>}</div>}
            {selected ? <>
              <div className="mc-match-select" role="group" aria-label={demo ? 'Демонстрационные матчи' : 'Матчи тура'}>
                {visible.map(match => <button type="button" className="mc-match-chip" key={match.id} aria-pressed={match.id === selected.id} onClick={() => chooseMatch(match.id)}>
                  <span>{metaById[match.id]?.homeShort ?? teamDisplay(match.homeName).short} <i>·</i> {metaById[match.id]?.awayShort ?? teamDisplay(match.awayName).short}</span><small>{dateMsk(match.kickoffUtc)}</small>
                </button>)}
              </div>
              <Scoreboard match={selected} meta={selectedMeta} />
              <div className="mc-view-tabs" role="group" aria-label="Разделы матча">{(Object.entries(TABS) as [Pane, string][]).map(([key, label]) =>
                <button type="button" key={key} ref={key === 'player' ? playerTabRef : undefined} aria-pressed={key === pane} onClick={() => setPane(key)}>{label}</button>)}</div>
              <div className="mc-pane" data-match-pane={pane}>
                {pane === 'overview' && <div className="mc-split">
                  <section className="mc-comparison"><div className="mc-pane-title"><div><span className="mc-kicker">Матч в цифрах</span><h2>Преимущество</h2></div><small>{demo ? 'Демо-статистика' : 'Статистика команд'}</small></div><StatGrid match={selected} meta={selectedMeta} /></section>
                  {squadMatchIds.includes(selected.id) ? <SquadContribution matchId={selected.id} paid={paidSquadMatchIds.includes(selected.id)} finished={selected.status === 'FT'} /> :
                    <Contribution slots={selectedLineup} meta={selectedMeta} isAuthenticated={isAuthenticated} select={showPlayer} live={live} />}
                </div>}
                {pane === 'team' && <section className="mc-comparison"><div className="mc-pane-title"><div><span className="mc-kicker">Командное сравнение</span><h2>Статистика команд</h2></div><small>{demo ? 'Демо-статистика' : selected.status === 'LIVE' || selected.status === 'HT' ? 'Предварительные данные' : 'Протокол матча'}</small></div><StatGrid match={selected} meta={selectedMeta} expanded /></section>}
                {pane === 'player' && (squadMatchIds.includes(selected.id) ? <SquadContribution matchId={selected.id} paid={paidSquadMatchIds.includes(selected.id)} finished={selected.status === 'FT'} /> :
                  <PlayerPane slots={selectedLineup} meta={selectedMeta} player={selectedPlayer} setPlayer={setSelectedPlayer} isAuthenticated={isAuthenticated} live={live} status={selected.status} />)}
              </div>
            </> : <div className={styles.wideEmpty}><Empty title="Расписание ещё не опубликовано">Матчи появятся здесь, когда будут доступны.</Empty></div>}
          </>}
        </article>
      </div>
    </div>
  </Panel>;
}
