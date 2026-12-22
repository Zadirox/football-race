'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Panel, EmptyState, Notice } from '@/components/ui/Panel';
import stadium from './stadium-board.module.css'; // legacy module css kept loaded; DOM uses ART-7.5 mc-* classes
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
    <img className="mc-crest" src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className="mc-crest mc-crest--sm" aria-hidden="true">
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
    <div className="mc-stat-row">
      <span className="mc-stat-val">{h === null ? '—' : `${h}${suffix}`}</span>
      <div className="mc-stat-mid">
        <span className="mc-stat-key">{label}</span>
        <div className="mc-stat-track" aria-hidden="true">
          <div className="mc-stat-home" style={{ width: missing ? '50%' : `${hPct}%`, opacity: missing ? 0.25 : 1 }} />
          <div className="mc-stat-away" style={{ width: missing ? '50%' : `${aPct}%`, opacity: missing ? 0.25 : 1 }} />
        </div>
        {missing && <span className="mc-dim">нет подтверждённых данных</span>}
      </div>
      <span className="mc-stat-val">{a === null ? '—' : `${a}${suffix}`}</span>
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
          <header className="mc-ledger-hero">
            <p className="fra-kicker">Архив матчей <span>05</span></p>
            <h1>Прошедшие матчи</h1>
            <p className="mc-lead">Завершённые матчи и их итоговый статус. Подробности начислений — в истории начислений.</p>
          </header>
          <div className="mc-ledger-list" style={{display:'grid',gap:10}}>
            {archiveList.length === 0 ? (
              <div className="mc-empty"><div className="mc-empty-symbol">◌</div><p>Пока нет завершённых матчей в текущем туре.</p></div>
            ) : archiveList.map((match) => {
              const home = teamDisplay(match.homeName);
              const away = teamDisplay(match.awayName);
              const haveResult = match.homeScore !== null && match.awayScore !== null;
              const selectedRow = selectedId === match.id;
              return (
                <article key={match.id} className="mc-fixture" data-selected={selectedRow}>
                  <button type="button" className="mc-fixture-teams" style={{width:'100%',textAlign:'left',background:'none',border:0,color:'inherit',cursor:'pointer'}} onClick={() => setSelectedId((cur) => cur === match.id ? null : match.id)} aria-expanded={selectedRow}>
                    <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr)',gap:12,alignItems:'center'}}>
                      <div className="mc-club"><Crest name={match.homeName} url={match.homeLogo} /><strong>{home.name}</strong></div>
                      <div className="mc-mini-score">{haveResult ? `${match.homeScore} : ${match.awayScore}` : '— : —'}</div>
                      <div className="mc-club" style={{justifyContent:'flex-end'}}><strong style={{textAlign:'right'}}>{away.name}</strong><Crest name={match.awayName} url={match.awayLogo} /></div>
                    </div>
                    <div className="mc-archive-meta">
                      <span className="mc-badge mc-badge--confirmed">{STATUS_LABEL[match.status]}</span>
                      <span className="mc-dim">{kickoffMsk(match.kickoffUtc)}</span>
                      <span className="mc-dim">{match.leagueTitle}</span>
                    </div>
                  </button>
                  {selectedRow && selected && selected.id === match.id && (
                    <div className="mc-ledger-detail" style={{marginTop:10}}>
                      <div className="mc-stat-list">
                        <StatBar label="Владение" home={selected.stats.possessionHome} away={selected.stats.possessionAway} suffix="%" />
                        <StatBar label="Удары в створ" home={selected.stats.shotsOnTargetHome} away={selected.stats.shotsOnTargetAway} />
                        <StatBar label="Угловые" home={selected.stats.cornersHome} away={selected.stats.cornersAway} />
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="fr-match fr-match--match" aria-label="Матч-центр">
          <header className="mc-heading">
            <p className="fra-kicker">Матч-центр <span>04</span></p>
            <h1>Матчи тура</h1>
            <p className="mc-lead">Матчи тура, составы и предварительная аналитика. Live-данные предварительные и не используются для реальных начислений.</p>
          </header>

          <div className="mc-match-select">
            <div className="mc-filter-row" role="group" aria-label="Фильтр по турниру">
              <button type="button" className="mc-pill" aria-pressed={league === null} onClick={() => setLeague(null)}>Все <b>{matches.length}</b></button>
              {leagues.map((item) => (
                <button type="button" key={item.code} className="mc-pill" aria-pressed={league === item.code} onClick={() => setLeague(item.code)}>
                  {item.title} <b>{item.count}</b>
                </button>
              ))}
            </div>
            {gameDate && <time dateTime={gameDate} className="mc-dim">{formatRuDayMonth(gameDate)}</time>}
          </div>

          {visible.length === 0 ? (
            <div className="mc-empty"><div className="mc-empty-symbol">◌</div><p>Расписание появится здесь, когда будет доступно.</p></div>
          ) : (
            <div className="mc-fixture-list" style={{display:'grid',gap:10}}>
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
                  <article key={match.id} className="mc-fixture" data-live={live} data-selected={selectedRow}>
                    <button type="button" style={{width:'100%',textAlign:'left',background:'none',border:0,color:'inherit',cursor:'pointer',padding:0}} onClick={() => setSelectedId((cur) => (cur === match.id ? null : match.id))} aria-expanded={selectedRow} aria-controls={`match-detail-${match.id}`}>
                      <div className="mc-archive-meta" style={{marginBottom:8}}>
                        <span className="mc-badge">{match.leagueTitle}</span>
                        <span className={live ? 'mc-badge mc-badge--confirmed' : 'mc-badge'}>{STATUS_LABEL[match.status]}</span>
                        {match.minute !== null && <span className="mc-dim">{match.minute}'</span>}
                      </div>
                      <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr)',gap:12,alignItems:'center'}}>
                        <div className="mc-club"><Crest name={match.homeName} url={match.homeLogo} /><strong>{home.name}</strong></div>
                        <div className="mc-scoreblock" style={{textAlign:'center'}}>
                          <div className={haveResult ? 'mc-score' : 'mc-score mc-score--kickoff'}>{haveResult ? `${match.homeScore} : ${match.awayScore}` : '— : —'}</div>
                          <div className="mc-scoremeta"><time dateTime={match.kickoffUtc}>{kickoffMsk(match.kickoffUtc)}</time></div>
                        </div>
                        <div className="mc-club" style={{justifyContent:'flex-end'}}><strong style={{textAlign:'right'}}>{away.name}</strong><Crest name={match.awayName} url={match.awayLogo} /></div>
                      </div>
                      <div className="mc-scorefooter" style={{marginTop:10}}>
                        <span className="mc-dim">{myLineupCount > 0 ? `В составе: ${myLineupCount}` : (match.status === 'NS' ? 'Ожидает начала' : 'Матч в обработке')}</span>
                        <span className="mc-credit" data-complete={done}>{done ? '✓ ' : ''}{match.myAnswered}/{match.questionCount}</span>
                      </div>
                    </button>

                    {selectedRow && selected && (
                      <div id={`match-detail-${match.id}`} className="mc-pane" style={{marginTop:14}}>
                        <div className="mc-split">
                          <section className="mc-scoreboard" aria-label="Счёт и статус">
                            <div className="mc-scoremeta">
                              <span className="mc-badge">{STATUS_LABEL[selected.status]}{selected.minute !== null ? ` · ${selected.minute}'` : ''}</span>
                              <span className="mc-dim">Начало: {kickoffMsk(selected.kickoffUtc)} МСК</span>
                            </div>
                            <div className="mc-versus">
                              <div className="mc-club"><Crest name={selected.homeName} url={selected.homeLogo} /><strong>{teamDisplay(selected.homeName).name}</strong></div>
                              <div className="mc-score">{selected.homeScore ?? '—'} : {selected.awayScore ?? '—'}</div>
                              <div className="mc-club" style={{justifyContent:'flex-end'}}><strong style={{textAlign:'right'}}>{teamDisplay(selected.awayName).name}</strong><Crest name={selected.awayName} url={selected.awayLogo} /></div>
                            </div>
                            <p className="mc-dim" style={{margin:0}}>{preliminaryMultiplierLabel(selected.status)}</p>
                          </section>

                          <section className="mc-contribution">
                            <h3 className="mc-pane-title">Командная статистика</h3>
                            <div className="mc-stat-list">
                              <StatBar label="Владение" home={selected.stats.possessionHome} away={selected.stats.possessionAway} suffix="%" />
                              <StatBar label="Удары в створ" home={selected.stats.shotsOnTargetHome} away={selected.stats.shotsOnTargetAway} />
                              <StatBar label="Угловые" home={selected.stats.cornersHome} away={selected.stats.cornersAway} />
                              <StatBar label="Жёлтые" home={selected.stats.yellowCardsHome} away={selected.stats.yellowCardsAway} />
                              <StatBar label="Красные" home={selected.stats.redCardsHome} away={selected.stats.redCardsAway} />
                            </div>
                            <p className="mc-dim" style={{marginTop:8}}>Отсутствие значения означает «нет подтверждённых данных».</p>
                          </section>
                        </div>

                        <div className="mc-split" style={{marginTop:14}}>
                          <section className="mc-player-card">
                            <h3 className="mc-pane-title">Ваш состав и предварительные бонусы</h3>
                            {!isAuthenticated && <p className="mc-dim">Войдите, чтобы увидеть свой состав для матча.</p>}
                            {isAuthenticated && selectedLineup.filter((s) => s.card).length === 0 && (
                              <p className="mc-dim">На этот матч у вас не выставлен состав. <Link href="/lineups" className="mc-text-button">Открыть составы</Link></p>
                            )}
                            <div className="mc-slots" style={{display:'grid',gap:10}}>
                              {selectedLineup.map((slot) => (
                                <div key={slot.slot} className="mc-contrib-row" data-empty={!slot.card} style={{display:'grid',gap:6,padding:'10px 0',borderTop:'1px solid rgba(255,255,255,.08)'}}>
                                  <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}>
                                    <span className="mc-badge">{SLOT_LABEL[slot.slot] ?? slot.slot}</span>
                                    {slot.card ? <strong>{slot.card.playerName}</strong> : <span className="mc-dim">Слот пуст</span>}
                                  </div>
                                  {slot.card && (
                                    <>
                                      <div className="mc-dim" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                                        <span>{ROLE_LABEL_RU[slot.card.roleGroup] ?? slot.card.roleGroup}</span>
                                        <span>{slot.card.clubName ?? slot.card.nationalTeam}</span>
                                        <span>{RARITY_LABEL_RU[slot.card.rarity] ?? slot.card.rarity}</span>
                                      </div>
                                      <div className="mc-pstats">
                                        <div className="mc-pstat"><span className="mc-stat-key">Множитель выступления</span><strong>{slot.bonusAwarded ? (slot.performanceMultiplier != null ? `x${slot.performanceMultiplier}` : 'подтверждён') : 'ожидает данных'}</strong></div>
                                        <div className="mc-pstat"><span className="mc-stat-key">Коэф. компенсации</span><strong>{slot.compensationMultiplier != null ? `x${slot.compensationMultiplier}` : 'нет / не применялся'}</strong></div>
                                        <div className="mc-pstat"><span className="mc-stat-key">Бонусные очки</span><strong>{slot.bonusAwarded ? `${slot.bonusPoints ?? 0}` : 'ожидает расчёта'}</strong></div>
                                        <div className="mc-pstat"><span className="mc-stat-key">Статус</span><strong>{slot.bonusAwarded ? (slot.bonusSource === 'unified' ? 'начислено (unified)' : slot.bonusSource === 'mixed' ? 'начислено (legacy+unified)' : 'начислено (история)') : selected.status === 'FT' ? 'ожидает подтверждения' : selected.status === 'LIVE' || selected.status === 'HT' ? 'live (предв.)' : 'ожидание матча'}</strong></div>
                                      </div>
                                      <p className="mc-dim" style={{margin:0}}>
                                        {slot.bonusAwarded
                                          ? `Показан фактический результат начисления.${slot.bonusEventId ? ` ID события: ${slot.bonusEventId.slice(0, 8)}…` : ''}`
                                          : 'Предварительная оценка: фактический множитель определяется только по подтверждённой статистике после завершения/проверки матча.'}
                                      </p>
                                    </>
                                  )}
                                </div>
                              ))}
                            </div>
                          </section>

                          <section className="mc-contribution">
                            <h3 className="mc-pane-title">Критерии множителя (performance_v3)</h3>
                            <p className="mc-dim"><strong>База (x1):</strong> рейтинг ≥ 5.9 или гол, или ассист, или сейвы ≥ 3, или отборы ≥ 2 (при подтверждённых данных).</p>
                            <p className="mc-dim"><strong>x1.5 / x2:</strong> зависят от позиции и подтверждённых показателей. Берётся максимальный доказанный уровень.</p>
                            <p className="mc-dim"><strong>Важно:</strong> отсутствие данных ≠ ноль. Финальный расчёт — после подтверждения статистики.</p>
                            <div className="mc-empty" style={{marginTop:10}}>
                              <div className="mc-empty-symbol">◌</div>
                              <p>Индивидуальная статистика футболистов появится при наличии подтверждённого источника. Новые запросы к внешнему API не выполняются до закрытия ограничений B7/O-B2-004.</p>
                            </div>
                          </section>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div style={{marginTop:14}}>
            <Notice tone="info">Live-статус и показатели предварительные. Реальные бонусы начисляются только подтверждённым контуром после завершения и проверки данных. Прогнозы и существующая логика матчей сохранены.</Notice>
          </div>
        </section>
      )}
    </div>
  );
}
