'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Panel, EmptyState, Notice } from '@/components/ui/Panel';
import stadium from './stadium-board.module.css';
import { formatRuDayMonth, formatRuKickoffMsk } from '@/lib/format';
import { teamDisplay } from '@/lib/data/team-names';
import { RARITY_LABEL_RU, ROLE_LABEL_RU } from '@/lib/game/cards-ui';
import type { LineupSlotView, MatchView } from '@/lib/types';
import { EliteEnergyOverlay, type EliteEnergyEvent, type EliteEnergyLevel } from '@/components/effects/EliteEnergyOverlay';


const STATUS_LABEL: Record<MatchView['status'], string> = {
  NS: 'Не начался',
  LIVE: 'Live',
  HT: 'Перерыв',
  FT: 'Завершён',
  PST: 'Перенесён',
  CANC: 'Отменён',
  ABD: 'Прерван',
};

const SLOT_LABEL: Record<string, string> = { GK: 'Вратарь', OF1: 'Полевой 1', OF2: 'Полевой 2' };

type Props = {
  matches: MatchView[];
  gameDate?: string;
  lineupsByMatch?: Record<string, LineupSlotView[]>;
  isAuthenticated?: boolean;
};

function kickoffMsk(iso: string): string {
  return formatRuKickoffMsk(iso);
}

function Crest({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img className={stadium.crest} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className={stadium.monogram} aria-hidden="true">
      {name.split(/\s+/).slice(0, 2).map((x) => x[0] ?? '').join('').toUpperCase() || 'FC'}
    </span>
  );
}

function StatBar({ label, home, away, suffix = '' }: { label: string; home: number | null; away: number | null; suffix?: string }) {
  const h = typeof home === 'number' ? home : null;
  const a = typeof away === 'number' ? away : null;
  const total = (h ?? 0) + (a ?? 0);
  const hPct = total > 0 && h !== null ? (h / total) * 100 : 50;
  const aPct = total > 0 && a !== null ? (a / total) * 100 : 50;
  const missing = h === null && a === null;
  return (
    <div className={stadium.statRow}>
      <span className={stadium.statVal}>{h === null ? '—' : `${h}${suffix}`}</span>
      <div className={stadium.statMid}>
        <span className={stadium.statLabel}>{label}</span>
        <div className={stadium.statTrack} aria-hidden="true">
          <div className={stadium.statHome} style={{ width: missing ? '50%' : `${hPct}%`, opacity: missing ? 0.25 : 1 }} />
          <div className={stadium.statAway} style={{ width: missing ? '50%' : `${aPct}%`, opacity: missing ? 0.25 : 1 }} />
        </div>
        {missing && <span className={stadium.statHint}>нет подтверждённых данных</span>}
      </div>
      <span className={stadium.statVal}>{a === null ? '—' : `${a}${suffix}`}</span>
    </div>
  );
}

function preliminaryMultiplierLabel(status: MatchView['status']): string {
  if (status === 'FT') return 'Матч завершён — итоговый множитель будет подтверждён после расчёта.';
  if (status === 'LIVE' || status === 'HT') return 'Live: показатели предварительные. Финальный множитель считается после подтверждения статистики матча.';
  if (status === 'NS') return 'Матч ещё не начался. Множитель появится после подтверждённой статистики.';
  return 'Статистика недоступна или матч не сыгран в обычном режиме.';
}

function levelFromPerformanceMultiplier(multiplier: number | null | undefined): EliteEnergyLevel | null {
  if (multiplier == null || !Number.isFinite(multiplier) || multiplier <= 0) return null;
  if (multiplier >= 1.9) return 'x2';
  if (multiplier >= 1.4) return 'x1_5';
  if (multiplier >= 0.9) return 'x1';
  return null;
}

export function MatchesClient({ matches, gameDate, lineupsByMatch = {}, isAuthenticated = false }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'match' | 'archive'>(initialTab === 'archive' ? 'archive' : 'match');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const leagues = useMemo(() => {
    const map = new Map<string, { code: string; title: string; count: number }>();
    for (const match of matches) {
      const entry = map.get(match.leagueCode);
      if (entry) entry.count += 1;
      else map.set(match.leagueCode, { code: match.leagueCode, title: match.leagueTitle, count: 1 });
    }
    return [...map.values()];
  }, [matches]);

  const [league, setLeague] = useState<string | null>(null);
  const visible = league ? matches.filter((m) => m.leagueCode === league) : matches;
  const selected = visible.find((m) => m.id === selectedId) ?? matches.find((m) => m.id === selectedId) ?? null;
  const selectedLineup = selected ? (lineupsByMatch[selected.id] ?? []) : [];

  // B8.2: подтверждённые события начисления. Множитель берётся из подтверждённого server evaluation (performanceMultiplier), не вычисляется из суммы.
  // Стабильный server-event id используется для дедупликации (F5/повторное открытие/новая вкладка) в overlay.
  const eliteEvents = useMemo<EliteEnergyEvent[]>(() => {
    const out: EliteEnergyEvent[] = [];
    for (const m of matches) {
      const slots = lineupsByMatch[m.id] ?? [];
      for (const slot of slots) {
        if (!slot.bonusAwarded || !slot.bonusEventId) continue;
        const level = levelFromPerformanceMultiplier(slot.performanceMultiplier);
        if (!level) continue;
        out.push({
          key: `ee:${slot.bonusEventId}:${level}`,
          level,
          label: `${slot.card?.playerName ?? slot.slot}`,
          awardedAt: slot.bonusAwardedAt ?? null,
        });
      }
    }
    return out;
  }, [matches, lineupsByMatch]);

  useEffect(() => {
    const now = Date.now();
    const shouldPoll = matches.some((m) => {
      if (m.status === 'LIVE' || m.status === 'HT') return true;
      if (m.status === 'FT' || m.status === 'PST' || m.status === 'CANC' || m.status === 'ABD') return false;
      const kickoff = Date.parse(m.kickoffUtc);
      if (Number.isNaN(kickoff)) return false;
      return kickoff <= now + 15 * 60_000 && kickoff >= now - 6 * 60 * 60_000;
    });
    if (!shouldPoll) return;
    const id = setInterval(() => { router.refresh(); }, 30000);
    return () => clearInterval(id);
  }, [matches, router]);

  const finished = visible.filter((m) => m.status === 'FT');
  const archiveList = (finished.length ? finished : visible).slice(0, 30);

  return (
    <div style={{display:'grid',gap:16}}>
      <EliteEnergyOverlay events={eliteEvents} demoControls={false} />
      <div className="fr74-tabs" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        <button type="button" className="btn btn--sm" aria-pressed={tab==='match'} onClick={() => setTab('match')}>Матч-центр</button>
        <button type="button" className="btn btn--sm" aria-pressed={tab==='archive'} onClick={() => setTab('archive')}>Архив матчей</button>
        <Link href="/predictions" className="btn btn--primary btn--sm" style={{marginLeft:'auto'}}>К прогнозам</Link>
      </div>

      {tab === 'archive' ? (
        <section className="fr-match fr-match--archive" aria-label="Архив матчей">
          <header className="mc-archive-hero" style={{display:'grid',gap:10,padding:'14px 0'}}>
            <p className="fra-kicker">Архив матчей <span>05</span></p>
            <h1 style={{margin:0,fontSize:'clamp(30px,4vw,54px)',lineHeight:.98}}>Прошедшие матчи</h1>
            <p className={stadium.detailNote} style={{maxWidth:760}}>Завершённые матчи и их итоговый статус. Подробности начислений — в истории начислений.</p>
          </header>
          <div className="mc-archive-list" style={{display:'grid',gap:10}}>
            {archiveList.length === 0 ? (
              <div className={stadium.emptyBlock}>Пока нет завершённых матчей в текущем туре.</div>
            ) : archiveList.map((match) => {
              const home = teamDisplay(match.homeName);
              const away = teamDisplay(match.awayName);
              const haveResult = match.homeScore !== null && match.awayScore !== null;
              return (
                <button key={match.id} type="button" className={stadium.row} data-selected={selectedId === match.id} onClick={() => setSelectedId((cur) => cur === match.id ? null : match.id)} aria-expanded={selectedId === match.id} style={{textAlign:'left'}}>
                  <div className={stadium.rowTeams}>
                    <div className={stadium.rowSide}><Crest name={match.homeName} url={match.homeLogo} /><span className={stadium.rowName}>{home.name}</span></div>
                    <div className={stadium.rowScore}>{haveResult ? `${match.homeScore} : ${match.awayScore}` : '— : —'}</div>
                    <div className={stadium.rowSide} data-away><span className={stadium.rowName}>{away.name}</span><Crest name={match.awayName} url={match.awayLogo} /></div>
                  </div>
                  <div className={stadium.rowMeta}>
                    <span className={stadium.state} data-status={match.status}>{STATUS_LABEL[match.status]}</span>
                    <span className={stadium.kickoff}>{kickoffMsk(match.kickoffUtc)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
      <section className="fr-match fr-match--match" aria-label="Матч-центр">
        <header className="mc-hero" style={{display:'grid',gap:10,padding:'4px 0 10px'}}>
          <p className="fra-kicker">Матч-центр <span>04</span></p>
          <h1 style={{margin:0,fontSize:'clamp(30px,4vw,54px)',lineHeight:.98}}>Матчи тура</h1>
          <p className={stadium.detailNote} style={{maxWidth:760}}>Матчи тура, составы и предварительная аналитика. Live-данные предварительные и не используются для реальных начислений.</p>
        </header>
      <section className={stadium.board} aria-label="Матчи тура">
        <div className={stadium.ribbon}>
          <div className={stadium.filters} role="group" aria-label="Фильтр по турниру">
            <button type="button" aria-pressed={league === null} onClick={() => setLeague(null)}>Все <b>{matches.length}</b></button>
            {leagues.map((item) => (
              <button type="button" key={item.code} aria-pressed={league === item.code} onClick={() => setLeague(item.code)}>
                {item.title} <b>{item.count}</b>
              </button>
            ))}
          </div>
          {gameDate && <time dateTime={gameDate} className={stadium.date}>{formatRuDayMonth(gameDate)}</time>}
        </div>

        {visible.length === 0 ? (
          <EmptyState title="Матчей нет" text="Расписание появится здесь, когда будет доступно." />
        ) : (
          <ul className={stadium.matches}>
            {visible.map((match) => {
              const live = match.status === 'LIVE' || match.status === 'HT';
              const home = teamDisplay(match.homeName);
              const away = teamDisplay(match.awayName);
              const haveResult = match.homeScore !== null && match.awayScore !== null;
              const done = match.questionCount > 0 && match.myAnswered === match.questionCount;
              const selectedRow = selectedId === match.id;
              const lineup = lineupsByMatch[match.id] ?? [];
              const myLineupCount = lineup.filter((s) => s.card).length;
              return (
                <li key={match.id}>
                  <button
                    type="button"
                    className={stadium.row}
                    data-live={live}
                    data-selected={selectedRow}
                    onClick={() => setSelectedId((cur) => (cur === match.id ? null : match.id))}
                    aria-expanded={selectedRow}
                    aria-controls={`match-detail-${match.id}`}
                  >
                    <div className={stadium.league}>{match.leagueTitle}</div>
                    <div className={stadium.home}><Crest key={match.homeLogo ?? home.name} name={home.name} url={match.homeLogo} /><span>{home.name}</span></div>
                    <div className={stadium.score}>
                      <strong>{haveResult ? `${match.homeScore} : ${match.awayScore}` : '— : —'}</strong>
                      <span>{match.minute !== null ? `${match.minute}'` : <time dateTime={match.kickoffUtc}>{kickoffMsk(match.kickoffUtc)}</time>}</span>
                    </div>
                    <div className={stadium.away}><Crest key={match.awayLogo ?? away.name} name={away.name} url={match.awayLogo} /><span>{away.name}</span></div>
                    <div className={stadium.status}><b>{STATUS_LABEL[match.status]}</b><span>{myLineupCount > 0 ? `В составе: ${myLineupCount}` : (match.status === 'NS' ? 'Ожидает начала' : 'Матч в обработке')}</span></div>
                    <div className={stadium.answers} aria-label={`Ответы: ${match.myAnswered} из ${match.questionCount}`} data-complete={done}>
                      {done && <span aria-hidden="true">✓ </span>}{match.myAnswered}/{match.questionCount}
                    </div>
                  </button>

                  {selectedRow && selected && (
                    <div id={`match-detail-${match.id}`} className={stadium.detail}>
                      <div className={stadium.detailGrid}>
                        <section className={stadium.detailCard}>
                          <h3 className={stadium.detailTitle}>Статус и счёт</h3>
                          <div className={stadium.detailScore}>
                            <span>{teamDisplay(selected.homeName).name}</span>
                            <strong>{selected.homeScore ?? '—'} : {selected.awayScore ?? '—'}</strong>
                            <span>{teamDisplay(selected.awayName).name}</span>
                          </div>
                          <div className={stadium.detailMeta}>
                            <span className={stadium.pill} data-tone={live ? 'live' : 'neutral'}>{STATUS_LABEL[selected.status]}{selected.minute !== null ? ` · ${selected.minute}'` : ''}</span>
                            <span className={stadium.pill}>Начало: {kickoffMsk(selected.kickoffUtc)} МСК</span>
                          </div>
                          <p className={stadium.detailNote}>{preliminaryMultiplierLabel(selected.status)}</p>
                        </section>

                        <section className={stadium.detailCard}>
                          <h3 className={stadium.detailTitle}>Командная статистика</h3>
                          <div className={stadium.statsList}>
                            <StatBar label="Владение" home={selected.stats.possessionHome} away={selected.stats.possessionAway} suffix="%" />
                            <StatBar label="Удары в створ" home={selected.stats.shotsOnTargetHome} away={selected.stats.shotsOnTargetAway} />
                            <StatBar label="Угловые" home={selected.stats.cornersHome} away={selected.stats.cornersAway} />
                            <StatBar label="Жёлтые" home={selected.stats.yellowCardsHome} away={selected.stats.yellowCardsAway} />
                            <StatBar label="Красные" home={selected.stats.redCardsHome} away={selected.stats.redCardsAway} />
                            <StatBar label="Счёт в перерыве (дом)" home={selected.stats.htHomeScore} away={selected.stats.htAwayScore} />
                          </div>
                          <p className={stadium.detailNote}>Статистика показывается по доступным данным матча. Отсутствие значения означает «нет подтверждённых данных».</p>
                        </section>

                        <section className={stadium.detailCard}>
                          <h3 className={stadium.detailTitle}>События матча</h3>
                          <div className={stadium.emptyBlock}>
                            <strong>Лента событий пока недоступна</strong>
                            <p>В текущем контуре нет подтверждённого источника событий матча. Блок готов к отображению, когда данные появятся в существующем контуре синхронизации.</p>
                          </div>
                        </section>

                        <section className={stadium.detailCard}>
                          <h3 className={stadium.detailTitle}>Ваш состав и предварительные бонусы</h3>
                          {!isAuthenticated && <p className={stadium.detailNote}>Войдите, чтобы увидеть свой состав для матча.</p>}
                          {isAuthenticated && selectedLineup.filter((s) => s.card).length === 0 && (
                            <p className={stadium.detailNote}>На этот матч у вас не выставлен состав. <Link href="/lineups" className={stadium.inlineLink}>Открыть составы</Link></p>
                          )}
                          <div className={stadium.lineupList}>
                            {selectedLineup.map((slot) => (
                              <div key={slot.slot} className={stadium.lineupItem} data-empty={!slot.card}>
                                <div className={stadium.lineupHead}>
                                  <span className={stadium.slotBadge}>{SLOT_LABEL[slot.slot] ?? slot.slot}</span>
                                  {slot.card ? <span className={stadium.playerName}>{slot.card.playerName}</span> : <span className={stadium.muted}>Слот пуст</span>}
                                </div>
                                {slot.card && (
                                  <>
                                    <div className={stadium.lineupMeta}>
                                      <span>{ROLE_LABEL_RU[slot.card.roleGroup] ?? slot.card.roleGroup}</span>
                                      <span>{slot.card.clubName ?? slot.card.nationalTeam}</span>
                                      <span>{RARITY_LABEL_RU[slot.card.rarity] ?? slot.card.rarity}</span>
                                    </div>
                                    <div className={stadium.previewGrid}>
                                      <div><span className={stadium.k}>Множитель выступления</span><strong className={stadium.v}>{slot.bonusAwarded ? (slot.performanceMultiplier != null ? `x${slot.performanceMultiplier}` : 'подтверждён (деталь в истории)') : 'ожидает данных'}</strong></div>
                                      <div><span className={stadium.k}>Коэф. компенсации</span><strong className={stadium.v}>{slot.compensationMultiplier != null ? `x${slot.compensationMultiplier}` : 'нет / не применялся'}</strong></div>
                                      <div><span className={stadium.k}>Бонусные очки</span><strong className={stadium.v}>{slot.bonusAwarded ? `${slot.bonusPoints ?? 0}` : 'ожидает расчёта'}</strong></div>
                                      <div><span className={stadium.k}>Статус</span><strong className={stadium.v}>{slot.bonusAwarded ? (slot.bonusSource === 'unified' ? 'начислено (unified)' : slot.bonusSource === 'mixed' ? 'начислено (legacy+unified)' : 'начислено (история)') : selected.status === 'FT' ? 'ожидает подтверждения' : selected.status === 'LIVE' || selected.status === 'HT' ? 'live (предв.)' : 'ожидание матча'}</strong></div>
                                    </div>
                                    <p className={stadium.detailNote}>
                                      {slot.bonusAwarded
                                        ? `Показан фактический результат начисления. Множитель выступления и компенсация учитываются раздельно. Исторические начисления не пересчитывались.${slot.bonusEventId ? ` ID события: ${slot.bonusEventId.slice(0, 8)}…` : ''}`
                                        : 'Предварительная оценка: фактический множитель определяется только по подтверждённой статистике после завершения/проверки матча. Live-данные не начисляют бонусы.'}
                                    </p>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        </section>

                        <section className={stadium.detailCard}>
                          <h3 className={stadium.detailTitle}>Критерии множителя (performance_v3)</h3>
                          <div className={stadium.criteria}>
                            <p className={stadium.detailNote}><strong>База (x1):</strong> рейтинг ≥ 5.9 или гол, или ассист, или сейвы ≥ 3, или отборы ≥ 2 (при подтверждённых данных).</p>
                            <p className={stadium.detailNote}><strong>x1.5 / x2:</strong> зависят от позиции (вратарь/защитник/полузащитник/нападающий) и подтверждённых показателей. Уровни не суммируются — берётся максимальный доказанный.</p>
                            <p className={stadium.detailNote}><strong>Важно:</strong> отсутствие данных ≠ ноль. Если показатель не подтверждён, уровень по нему не считается доказанным. Финальный расчёт выполняется после подтверждения статистики.</p>
                          </div>
                          <div className={stadium.emptyBlock}>
                            <strong>Индивидуальная статистика футболистов</strong>
                            <p>Показывается при наличии подтверждённого источника статистики. Сейчас отображается состояние ожидания: новые запросы к внешнему API не выполняются до закрытия ограничений B7/O-B2-004.</p>
                          </div>
                        </section>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className={stadium.touchline}>
          <Notice tone="info">Live-статус и показатели предварительные. Реальные бонусы начисляются только подтверждённым контуром после завершения и проверки данных. Прогнозы и существующая логика матчей сохранены.</Notice>
        </div>
      </section>
      </section>
      )}
    </div>
  );
}
