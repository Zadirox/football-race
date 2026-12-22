'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Panel } from '@/components/ui/Panel';
import type { FootballIntelligencePayload, PlayerFormSummary, CardAccrualHistoryItem } from '@/lib/bonus2/football-intelligence';
import type { RealScoutingReport } from '@/lib/bonus2/football-intelligence/real-scouting';
import type { TeamOfWeekPayload } from '@/lib/bonus2/team-of-week';
import type { CardBonusReportView } from '@/lib/types';
import { BonusCinematic } from '@/components/effects/BonusCinematic';
import styles from './analytics.module.css';

type Tab = 'form' | 'history' | 'reports' | 'scouting' | 'totw';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'form', label: 'Форма' },
  { key: 'history', label: 'История начислений' },
  { key: 'reports', label: 'Личные отчёты' },
  { key: 'scouting', label: 'Умный скаутинг' },
  { key: 'totw', label: 'Команда недели' },
];

function fmtDate(iso: string | null): string {
  if (!iso) return 'Дата не зафиксирована';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Дата не зафиксирована';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow' });
}

function fmtPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(1).replace(/\.0$/, '')}%`;
}
function fmtNum(v: number | null, digits = 2): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return v.toFixed(digits).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    confirmed: 'Подтверждено', final: 'Финальное', preliminary: 'Предварительное',
    pending_unknown: 'Неизвестно', missing: 'Нет данных', not_participated: 'Не участвовал',
    manual_review: 'На проверке', correction: 'Корректировка',
  };
  return map[status] ?? status;
}

function trendLabel(t: PlayerFormSummary['trend']): string {
  if (t === 'up') return '↑ Рост';
  if (t === 'down') return '↓ Спад';
  if (t === 'stable') return '→ Стабильно';
  return 'Нет данных';
}

function positionLabel(pos: string): string {
  return ({ GK: 'Вратарь', DEF: 'Защитник', MID: 'Полузащитник', FWD: 'Нападающий' } as Record<string, string>)[pos] ?? pos;
}

function slotLabel(slot: string | null): string {
  if (slot === 'GK') return 'Вратарь';
  if (slot === 'OF1') return 'Полевой 1';
  if (slot === 'OF2') return 'Полевой 2';
  return 'Позиция не определена';
}

function FormCard({ p }: { p: PlayerFormSummary }) {
  return (
    <article className={styles.card}>
      <div className={styles.matchTop}>
        <div>
          <h3 className={styles.cardTitle}>{p.playerName}</h3>
          <p className={styles.muted}>{positionLabel(p.position)}{p.teamName ? ` · ${p.teamName}` : ''}</p>
        </div>
        <span className={styles.pill} data-status={p.dataStatus === 'ok' ? 'confirmed' : p.dataStatus === 'partial' ? 'preliminary' : 'missing'}>
          {p.dataStatus === 'ok' ? 'данные есть' : p.dataStatus === 'partial' ? 'частично' : 'нет подтверждений'}
        </span>
      </div>
      <div className={styles.kv}>
        <div className={styles.kvItem}><span className={styles.kvLabel}>Средний рейтинг</span><div className={styles.kvValue}>{p.averageRating === null ? '—' : fmtNum(p.averageRating, 2)}</div></div>
        <div className={styles.kvItem}><span className={styles.kvLabel}>Динамика</span><div className={styles.kvValue} style={{ fontSize: 16 }}>{trendLabel(p.trend)}</div></div>
        <div className={styles.kvItem}><span className={styles.kvLabel}>Подтв. матчей</span><div className={styles.kvValue}>{p.lastMatches.filter((m) => m.status === 'confirmed').length} / 5</div></div>
      </div>
      <p className={styles.small}>{p.trendLabel}. {p.dataNotice}</p>

      <div>
        <div className={styles.metricRow}><span className={styles.muted}>История множителей (последние 5)</span></div>
        <div className={styles.inlineList}>
          {p.multipliersHistory.length === 0 && <span className={styles.muted}>Нет данных</span>}
          {p.multipliersHistory.map((m, i) => (
            <span key={i} className={styles.pill} data-status={m.status}>
              {m.multiplier === null ? '—' : `x${fmtNum(m.multiplier, 2)}`}{m.provisional ? ' (предв.)' : ''}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.list}>
        {p.lastMatches.map((m, i) => (
          <div key={i} className={styles.matchRow}>
            <div className={styles.matchTop}>
              <div>
                <div className={styles.matchName}>{m.matchLabel}</div>
                <div className={styles.matchMeta}>{fmtDate(m.playedAt)}{m.minutesPlayed !== null ? ` · ${m.minutesPlayed} мин` : ''}{m.rating !== null ? ` · рейтинг ${fmtNum(m.rating, 2)}` : ' · рейтинг: нет данных'}</div>
              </div>
              <span className={styles.pill} data-status={m.status}>{statusLabel(m.status)}</span>
            </div>
            <div className={styles.metricRow}>
              <span className={styles.muted}>Множитель</span>
              <strong>{m.performanceMultiplier === null ? '—' : `x${fmtNum(m.performanceMultiplier, 2)}`}{m.provisional ? ' (предв.)' : ''}</strong>
            </div>
            {m.note && <p className={styles.small}>{m.note}</p>}
          </div>
        ))}
        {p.lastMatches.length === 0 && <div className={styles.empty}>Нет подтверждённых матчей в кэшированной выборке.</div>}
      </div>

      <div>
        <p className={styles.muted} style={{ marginBottom: 8 }}>Показатели по позиции (только подтверждённые данные)</p>
        <div className={styles.list}>
          {p.positionIndicators.map((ind) => (
            <div key={ind.key} className={styles.metricRow}>
              <span className={styles.muted}>{ind.label}</span>
              <strong>{ind.value === null ? 'нет данных' : `${ind.value}${ind.unit ? ` ${ind.unit}` : ''}`}</strong>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}

function HistoryTable({ items }: { items: CardAccrualHistoryItem[] }) {
  if (!items.length) return <div className={styles.empty}>Нет записей в кэшированной выборке.</div>;
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Футболист</th>
            <th>Матч / дата</th>
            <th>База</th>
            <th>Множитель выступления</th>
            <th>Причина</th>
            <th>Компенсация</th>
            <th>Итог</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          {items.map((h) => (
            <tr key={h.id}>
              <td><strong>{h.playerName}</strong><div className={styles.small}>{positionLabel(h.position)}{h.teamName ? ` · ${h.teamName}` : ''}</div></td>
              <td>{h.matchLabel}<div className={styles.small}>{fmtDate(h.playedAt)}</div></td>
              <td>{h.basePoints}</td>
              <td>{h.performanceMultiplier === null ? '—' : `x${fmtNum(h.performanceMultiplier, 2)}`}</td>
              <td className={styles.small}>{h.performanceReason}{h.correctionNote ? <div>⚠ {h.correctionNote}</div> : null}</td>
              <td>{h.compensationMultiplier === null ? '—' : `x${fmtNum(h.compensationMultiplier, 2)}`}</td>
              <td><strong>{h.finalPoints === null ? '—' : h.finalPoints}</strong></td>
              <td><span className={styles.pill} data-status={h.status}>{statusLabel(h.status)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RealHistory({ reports }: { reports: CardBonusReportView[] }) {
  const items = reports.flatMap((r) => r.items);
  if (!items.length) return <div className={styles.empty}>В текущей системе для этого профиля пока нет фактических записей начислений по карточкам.</div>;
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead><tr><th>Карточка</th><th>Матч</th><th>Дата</th><th>Очки</th><th>Источник</th></tr></thead>
        <tbody>
          {items.slice(0, 50).map((it) => (
            <tr key={`${it.reportId}-${it.lineupSlotId}`}>
              <td><strong>{it.cardName}</strong><div className={styles.small}>{positionLabel(it.roleGroup)} · {slotLabel(it.slot)}</div></td>
              <td>{it.homeTeamName} — {it.awayTeamName}</td>
              <td>{fmtDate(it.kickoffAt)}</td>
              <td><strong>{it.points}</strong></td>
              <td><span className={styles.pill} data-status="final">{it.source === 'historical' ? 'историческая запись' : 'фактическое начисление'}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function normalizeName(v: string | null | undefined): string {
  return (v ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function AnalyticsClient({
  fixture,
  realReports,
  meName,
  seasonTitle,
  realScouting,
  teamOfWeek,
  ownedCollection = [],
}: {
  fixture: FootballIntelligencePayload;
  realReports: CardBonusReportView[];
  meName: string | null;
  seasonTitle: string;
  realScouting?: RealScoutingReport | null;
  teamOfWeek?: TeamOfWeekPayload | null;
  ownedCollection?: Array<{ playerName: string; teamName: string; position: string | null; canonicalId: string }>;
}) {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as Tab | null);
  const [tab, setTab] = useState<Tab>(initialTab && ['form','history','reports','scouting','totw'].includes(initialTab) ? initialTab : 'form');
  const [showCinematic, setShowCinematic] = useState(false);

  useEffect(() => {
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const key = 'fr:b8:analytics-cinema-seen:v1';
      if (!localStorage.getItem(key)) {
        setShowCinematic(true);
        localStorage.setItem(key, '1');
      }
    } catch { /* no-op */ }
  }, []);
  const [q, setQ] = useState('');
  const [totwWeekKey, setTotwWeekKey] = useState<string>('');
  const [totwSlot, setTotwSlot] = useState<string>('');

  const forms = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return fixture.forms.slice(0, 24);
    return fixture.forms.filter((f) => f.playerName.toLowerCase().includes(query) || (f.teamName ?? '').toLowerCase().includes(query) || positionLabel(f.position).toLowerCase().includes(query)).slice(0, 40);
  }, [fixture.forms, q]);

  const history = useMemo(() => fixture.accrualHistory.slice(0, 60), [fixture.accrualHistory]);
  const reports = fixture.reports;
  const scouting = fixture.scouting;

  const ownedCanonicalSet = useMemo(() => new Set(ownedCollection.map((c) => c.canonicalId).filter(Boolean)), [ownedCollection]);
  const totwWeeks = teamOfWeek?.weeks ?? [];
  const selectedTotwWeek = useMemo(() => {
    if (!totwWeeks.length) return null;
    return totwWeeks.find((w) => w.weekKey === totwWeekKey) ?? totwWeeks[0];
  }, [totwWeeks, totwWeekKey]);

  return (
    <div className={`${styles.page} art75-root fr74-content`}>
      <section className={styles.hero}>
        <div className={styles.kicker}>Competitive Balance 2.0</div>
        <h1 className={styles.title}>Футбольная аналитика</h1>
        <p className={styles.sub}>Форма, история выступлений и начислений, умный скаутинг и команда недели. {meName ? `Профиль: ${meName}. ` : ''}Сезон: {seasonTitle}.</p>
        <div className={styles.badges}>
          <span className={styles.badge} data-tone="warn">Тестовая кэшированная выборка</span>
          <span className={styles.badge}>Без запросов к внешнему API</span>
          <span className={styles.badge}>Реальные начисления не изменяются</span>
          <span className={styles.badge} data-tone="ok">performance_v3 / формулы сохранены</span>
        </div>
        <p className={styles.note}>{fixture.sourceLabel}</p>
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => setShowCinematic(true)}>
            Смотреть вступительную сцену бонусов
          </button>
        </div>
      </section>
      {showCinematic && <BonusCinematic open={showCinematic} onClose={() => setShowCinematic(false)} title="Вступление бонус-сезона" />}

      <nav className={styles.tabs} role="tablist" aria-label="Разделы аналитики" style={{display:'flex',gap:8,flexWrap:'wrap',margin:'8px 0 16px'}}>
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab===t.key ? styles.tabActive : styles.tabBtn} onClick={() => setTab(t.key)} style={{padding:'10px 14px',borderRadius:10,border:'1px solid rgba(255,255,255,.14)',background: tab===t.key ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.18)',color:'#fff',cursor:'pointer'}}>{t.label}</button>
        ))}
      </nav>

      {tab === 'form' && (
        <section className="fr-analysis fra-analysis">
          <div className="fra-heading">
            <div>
              <p className="fra-kicker">Футбольная разведка <span>01</span></p>
              <h1>Пульс игры</h1>
              <p>Форма футболиста, вклад в матч и подтверждённые очки.</p>
            </div>
            <label className="fra-select">Поиск
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя, команда, позиция" aria-label="Поиск футболиста" style={{minWidth:220,padding:'10px 12px',borderRadius:8,border:'1px solid rgba(255,255,255,.14)',background:'rgba(0,0,0,.18)',color:'#fff'}} />
            </label>
          </div>

          <div className={styles.grid}>
            {forms.map((p) => {
              const last5 = p.lastMatches.slice(0, 5);
              const avg = p.averageRating;
              const last = last5[0];
              return (
                <article key={p.playerKey} className="fra-stage" style={{display:'grid',gridTemplateColumns:'1fr',gap:12,padding:14,border:'1px solid rgba(255,255,255,.08)',borderRadius:14,background:'rgba(0,0,0,.14)'}}>
                  <div className="fra-athlete" style={{display:'grid',gap:10}}>
                    <div className="fra-athlete-id">
                      <span>{p.teamName || positionLabel(p.position)}</span>
                      <h2 style={{margin:'2px 0 0',fontSize:24,lineHeight:1.05}}>{p.playerName}</h2>
                      <div className={styles.muted}>{positionLabel(p.position)}</div>
                    </div>
                    <div className="fra-statline" style={{display:'flex',gap:14,flexWrap:'wrap'}}>
                      <div className="fra-value"><span>Средняя оценка</span><strong style={{display:'block',fontSize:28,lineHeight:1}}>{avg === null ? '—' : fmtNum(avg, 2)}</strong></div>
                      <div className="fra-value"><span>Матчей</span><strong style={{display:'block',fontSize:24,lineHeight:1}}>{p.ratingMatchesCount}</strong></div>
                      <div className="fra-value"><span>Тренд</span><strong style={{display:'block',fontSize:18,lineHeight:1.2}}>{p.trendLabel}</strong></div>
                    </div>
                  </div>

                  <div className="fra-form">
                    <header className="fra-form-head" style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',flexWrap:'wrap'}}>
                      <div className="fra-form-caption">
                        <p className="fra-kicker">Журнал выступлений</p>
                        <h2 style={{margin:0,fontSize:22}}>Последние матчи</h2>
                        <p className={styles.muted} style={{margin:'4px 0 0'}}>Последние 5 матчей. Отсутствие статистики не считается плохим выступлением.</p>
                      </div>
                    </header>
                    <div className="fra-chart-own" aria-label="История выступлений">
                      <div className="fra-plot fra-plot--interactive" style={{display:'grid',gap:8}}>
                        <div style={{display:'flex',gap:8,alignItems:'flex-end',minHeight:88,flexWrap:'wrap'}}>
                          {last5.length === 0 && <span className={styles.muted}>Нет данных</span>}
                          {last5.map((m, i) => {
                            const r = m.rating;
                            const h = r === null ? 18 : Math.max(18, Math.min(80, (r / 10) * 80));
                            return (
                              <div key={i} title={`${fmtDate(m.playedAt)} · ${m.rating ?? '—'}`} style={{display:'grid',gap:4,justifyItems:'center',minWidth:46}}>
                                <span style={{fontSize:12,color:'rgba(255,255,255,.86)'}}>{r === null ? '—' : fmtNum(r,1)}</span>
                                <div style={{width:30,height:h,borderRadius:6,background:m.status==='confirmed'?'linear-gradient(180deg,rgba(154,225,170,.95),rgba(74,150,110,.75))':'rgba(255,255,255,.18)',border:'1px solid rgba(255,255,255,.12)'}} />
                                <span style={{fontSize:10,color:'rgba(255,255,255,.55)'}}>{(m.playedAt||'').slice(5,10) || '—'}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                    {last && (
                      <div data-point-detail="" aria-live="polite" style={{display:'grid',gap:10,marginTop:10}}>
                        <section className="fra-match-brief" style={{display:'grid',gap:10,padding:'10px 0',borderTop:'1px solid rgba(255,255,255,.08)'}}>
                          <div className="fra-match-ident">
                            <span>{fmtDate(last.playedAt)} · Последнее выступление</span>
                            <strong>{last.matchLabel}</strong>
                          </div>
                          <div className="fra-match-numbers" style={{display:'flex',gap:16,flexWrap:'wrap'}}>
                            <div className="fra-value"><span>Оценка</span><strong>{last.rating === null ? '—' : fmtNum(last.rating,1)}</strong></div>
                            <div className="fra-value"><span>Минуты</span><strong>{last.minutesPlayed ?? '—'}</strong></div>
                            <div className="fra-value"><span>Множитель</span><strong>{last.performanceMultiplier === null ? '—' : `x${fmtNum(last.performanceMultiplier,2)}`}</strong></div>
                            <div className="fra-value"><span>Статус</span><strong>{statusLabel(last.status)}</strong></div>
                          </div>
                        </section>
                        <section className={`fra-reward ${last.status === 'confirmed' ? 'confirmed' : ''}`} style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',padding:'10px 12px',border:'1px solid rgba(255,255,255,.08)',borderRadius:10,background:'rgba(255,255,255,.03)'}}>
                          <div>
                            <span className={`fra-tag ${last.status === 'confirmed' ? 'confirmed' : ''}`}><i aria-hidden="true"></i>{statusLabel(last.status)}</span>
                            <p style={{margin:'6px 0 0'}}>{last.note || p.trendLabel || 'Ожидаем подтверждения данных.'}</p>
                          </div>
                          <div className="fra-reward-figure" style={{textAlign:'right'}}>
                            <strong style={{fontSize:24}}>{last.performanceMultiplier === null ? '—' : `x${fmtNum(last.performanceMultiplier,2)}`}</strong>
                            <small style={{display:'block'}}>множитель</small>
                          </div>
                        </section>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
            {forms.length === 0 && <div className={styles.empty}>Ничего не найдено. Попробуйте другой запрос.</div>}
          </div>
        </section>
      )}

            {tab === 'history' && (
        <section className="fr-match fr-match--history" aria-label="История выступлений и начислений">
          <header className="mc-ledger-hero">
            <p className="fra-kicker">Журнал подтверждений <span>02</span></p>
            <h1 style={{margin:'6px 0 8px',fontSize:'clamp(30px,4vw,54px)',lineHeight:.98}}>История начислений</h1>
            <p className={styles.muted}>Только подтверждённые данные. Неподтверждённые матчи не считаются ошибкой и не превращаются в начисления.</p>
            <div style={{display:'flex',gap:16,flexWrap:'wrap',marginTop:14}}>
              <div className="fra-value"><span>Записей</span><strong style={{fontSize:28}}>{history.length}</strong></div>
              <div className="fra-value"><span>Источник</span><strong style={{fontSize:18}}>{fixture.sourceLabel}</strong></div>
              <div className="fra-value"><span>Сформировано</span><strong style={{fontSize:18}}>{fmtDate(fixture.generatedAt)}</strong></div>
            </div>
          </header>

          <div className="mc-ledger-layout" style={{display:'grid',gap:16,marginTop:16}}>
            <div className="mc-ledger-table">
              <div className="mc-ledger-meta" style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap',marginBottom:10}}>
                <div>
                  <p className="fra-kicker">Реестр</p>
                  <h2 style={{margin:'4px 0 0'}}>Начисления по матчам</h2>
                </div>
                <span className={styles.muted}>{history.length} записей</span>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead><tr><th>Дата</th><th>Футболист</th><th>Матч</th><th>Множитель</th><th>Компенсация</th><th>Очки</th><th>Статус</th></tr></thead>
                  <tbody>
                    {history.map((r) => (
                      <tr key={r.id}>
                        <td>{fmtDate(r.playedAt)}</td>
                        <td><strong>{r.playerName}</strong><div className={styles.small}>{positionLabel(r.position)}</div></td>
                        <td>{r.matchLabel}<div className={styles.small}>{r.performanceReason || '—'}</div></td>
                        <td>{r.performanceMultiplier === null ? '—' : `x${fmtNum(r.performanceMultiplier, 2)}`}</td>
                        <td>{r.compensationMultiplier === null ? '—' : `x${fmtNum(r.compensationMultiplier, 2)}`}</td>
                        <td><strong>{r.finalPoints ?? '—'}</strong></td>
                        <td><span className={styles.pill} data-status={r.status}>{statusLabel(r.status)}</span></td>
                      </tr>
                    ))}
                    {history.length === 0 && <tr><td colSpan={7} className={styles.small}>Пока нет записей о начислениях.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className={styles.note} style={{marginTop:10}}>Учитываются только подтверждённые данные. Ожидающие подтверждения матчи не начисляют очки.</p>
            </div>
          </div>
        </section>
      )}

{tab === 'reports' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Panel title="Сводка" subtitle={reports.factsLabel}>
            <div className={styles.kv}>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Финальных слотов</span><div className={styles.kvValue}>{reports.lineupEfficiency.finalizedSlots}</div></div>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Базовые очки</span><div className={styles.kvValue}>{reports.lineupEfficiency.totalBasePoints}</div></div>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Итоговые очки</span><div className={styles.kvValue}>{reports.lineupEfficiency.totalFinalPoints}</div></div>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Средний множитель</span><div className={styles.kvValue}>{fmtNum(reports.lineupEfficiency.avgMultiplier, 2)}</div></div>
            </div>
            <p className={styles.note} style={{ marginTop: 10 }}>{reports.lineupEfficiency.note}</p>
          </Panel>

          <div className={styles.split}>
            <Panel title="Лучшие футболисты выборки" subtitle="По итоговым очкам в подтверждённых записях кэшированной выборки.">
              <div className={styles.list}>
                {reports.bestPlayers.map((p) => (
                  <div key={p.playerKey} className={styles.matchRow}>
                    <div className={styles.matchTop}>
                      <div><div className={styles.matchName}>{p.playerName}</div><div className={styles.matchMeta}>{positionLabel(p.position)} · подтверждённых матчей: {p.confirmedMatches}</div></div>
                      <strong>{p.totalFinalPoints} оч.</strong>
                    </div>
                    <div className={styles.metricRow}><span className={styles.muted}>Средний множитель</span><span>{fmtNum(p.avgMultiplier, 2)}</span></div>
                  </div>
                ))}
                {reports.bestPlayers.length === 0 && <div className={styles.empty}>Недостаточно подтверждённых данных.</div>}
              </div>
            </Panel>

            <Panel title="Распределение множителей" subtitle="Как часто встречаются уровни выступлений в выборке.">
              <div className={styles.list}>
                {reports.multiplierDistribution.map((m) => (
                  <div key={m.level} className={styles.metricRow}><span>{m.level}</span><strong>{m.count}</strong></div>
                ))}
                {reports.multiplierDistribution.length === 0 && <div className={styles.empty}>Нет данных.</div>}
              </div>
            </Panel>
          </div>

          <Panel title="Результативность по позициям" subtitle="Фактические подтверждённые записи выборки.">
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>Позиция</th><th>Матчей</th><th>Средний множитель</th><th>Итоговые очки</th></tr></thead>
                <tbody>
                  {reports.positionHistory.map((r) => (
                    <tr key={r.position}><td>{positionLabel(r.position)}</td><td>{r.matches}</td><td>{fmtNum(r.avgMultiplier, 2)}</td><td>{r.totalPoints}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

                        {tab === 'scouting' && (
        <section className="fr-analysis fra-scout" aria-label="Умный скаутинг">
          <div className="fra-heading">
            <div>
              <p className="fra-kicker">Умный скаутинг <span>03</span></p>
              <h1>Поиск усиления</h1>
              <p>Сравнение кандидатов по доступным данным. Это рекомендательный слой, а не автоматическая покупка.</p>
            </div>
          </div>

          {!scouting && <div className={styles.empty}>Пока недостаточно данных для скаутинга. Покупайте паки и отслеживайте статистику игроков.</div>}
          {scouting && (
            <div style={{display:'grid',gap:16}}>
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
                <div className="fra-stage" style={{padding:14,border:'1px solid rgba(255,255,255,.08)',borderRadius:12,background:'rgba(0,0,0,.14)'}}>
                  <p className="fra-kicker">Охват</p>
                  <h2 style={{margin:'4px 0 6px',fontSize:22}}>Данные для анализа</h2>
                  <div className={styles.muted}>Статус данных: <strong style={{color:'#fff'}}>{scouting.dataStatus}</strong></div>
                  <div className={styles.muted} style={{marginTop:6}}>Кандидатов (upcoming): <strong style={{color:'#fff'}}>{scouting.upcoming.length}</strong></div>
                </div>
                <div className="fra-stage" style={{padding:14,border:'1px solid rgba(255,255,255,.08)',borderRadius:12,background:'rgba(0,0,0,.14)'}}>
                  <p className="fra-kicker">Примечание</p>
                  <h2 style={{margin:'4px 0 6px',fontSize:22}}>Как читать</h2>
                  <p className={styles.small} style={{marginTop:0}}>{scouting.disclaimer}</p>
                </div>
              </div>

              {(['GK','OF1','OF2'] as const).map((slot) => {
                const list = scouting.bySlot[slot] || [];
                const slotLabel = slot === 'GK' ? 'Вратарь' : slot === 'OF1' ? 'Полевой слот 1' : 'Полевой слот 2';
                return (
                  <div key={slot} className="fra-stage" style={{padding:14,border:'1px solid rgba(255,255,255,.08)',borderRadius:12,background:'rgba(0,0,0,.14)'}}>
                    <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start',flexWrap:'wrap',marginBottom:10}}>
                      <div>
                        <p className="fra-kicker">Слот</p>
                        <h2 style={{margin:'4px 0 0',fontSize:24}}>{slotLabel}</h2>
                      </div>
                      <span className={styles.badge} data-tone="warn">рекомендательный слой</span>
                    </div>
                    <div className={styles.list}>
                      {list.map((r) => (
                        <div key={r.playerKey + ':' + slot} className={styles.listRow}>
                          <div>
                            <div className={styles.cardTitle}>{r.playerName} <span className={styles.muted}>· {positionLabel(r.position)}</span></div>
                            <div className={styles.small}>{r.teamName || 'Команда не указана'}{r.upcomingMatch ? ` · Следующий матч: ${r.upcomingMatch.label}` : ''}</div>
                            <p className={styles.note} style={{marginTop:6}}>{r.reason}</p>
                          </div>
                          <div className={styles.badges}>
                            <span className={styles.badge} data-tone="ok">уверенность {r.confidence}</span>
                            <span className={styles.badge}>форма {r.formTrend}</span>
                            {r.avgMultiplier !== null && <span className={styles.badge}>x{fmtNum(r.avgMultiplier, 2)}</span>}
                            {!r.hasConfirmedData && <span className={styles.badge} data-tone="warn">нет подтверждённых данных</span>}
                          </div>
                        </div>
                      ))}
                      {list.length === 0 && <div className={styles.empty}>Нет рекомендаций для этого слота.</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

{tab === 'totw' && (
        <section className="fr-team" aria-label="Команда недели">
          <header className="t-head">
            <div className="t-title">
              <span className="t-eyebrow">Футбольная аналитика / Сборная тура</span>
              <h1>Команда недели</h1>
              <p>Одиннадцать игроков. Разбор каждого выступления.</p>
            </div>
            <div className="t-week">
              <label>
                <span>Неделя</span>
                <select data-team-week="" aria-label="Выбрать неделю" value={selectedTotwWeek?.weekKey ?? ''} onChange={(e) => { setTotwWeekKey(e.target.value); setTotwSlot(''); }}>
                  {totwWeeks.map((w) => (
                    <option key={w.weekKey} value={w.weekKey}>{w.label}{w.status === 'insufficient_data' ? ' — недостаточно данных' : ''}</option>
                  ))}
                  {totwWeeks.length === 0 && <option value="">Нет доступных недель</option>}
                </select>
              </label>
            </div>
          </header>
          <div className="t-strip">
            <div className="t-status" data-status={selectedTotwWeek?.status === 'final' ? 'final' : 'pending'}>
              <i aria-hidden="true"></i>{selectedTotwWeek?.status === 'final' ? 'Подтверждённая подборка' : 'Недостаточно данных'}
            </div>
            <span className="t-coverage">11/11 позиций · {selectedTotwWeek?.periodStartMsk ?? '—'} — {selectedTotwWeek?.periodEndMsk ?? '—'}</span>
          </div>

          {!selectedTotwWeek || selectedTotwWeek.status === 'insufficient_data' ? (
            <div className={styles.empty}>Недостаточно подтверждённых кандидатов для полной схемы 4-3-3. Позиции не заполняются недостоверными игроками.</div>
          ) : (() => {
            const slots = selectedTotwWeek.slots;
            const byLine = {
              FWD: slots.filter((sl) => sl.position === 'FWD'),
              MID: slots.filter((sl) => sl.position === 'MID'),
              DEF: slots.filter((sl) => sl.position === 'DEF'),
              GK: slots.filter((sl) => sl.position === 'GK'),
            };
            const active = slots.find((sl) => sl.slot === totwSlot) ?? slots.find((sl) => sl.player) ?? slots[0];
            const ap = active?.player;
            const owned = ap ? ownedCanonicalSet.has(ap.canonicalPlayerId) : false;
            const shortName = (name: string | undefined) => {
              if (!name) return '—';
              const parts = name.trim().split(/\s+/);
              return parts.length > 1 ? parts[parts.length - 1] : name;
            };
            const roleLabel = (pos: string) => pos === 'GK' ? 'Вратарь' : pos === 'DEF' ? 'Защитник' : pos === 'MID' ? 'Полузащитник' : 'Нападающий';
            const slotMark = (slot: string) => ({LW:'ЛВ',ST:'ЦН',RW:'ПВ',LCM:'ЛЦП',CDM:'ЦП',RCM:'ПЦП',LB:'ЛЗ',LCB:'ЛЦЗ',RCB:'ПЦЗ',RB:'ПЗ',GK:'ВРТ'} as Record<string,string>)[slot] || slot;
            return (
              <div className="t-grid">
                <section className="t-pitch" aria-label="Расстановка 4-3-3">
                  <div className="t-pitchbrand"><svg aria-hidden="true" focusable="false" viewBox="0 0 36 36"><circle cx="18" cy="18" r="13" fill="none" stroke="currentColor" strokeWidth="1.2"/><circle cx="18" cy="18" r="4" fill="none" stroke="currentColor" strokeWidth="1"/></svg><strong>4–3–3</strong><span>СТАРТОВЫЙ<br/>СОСТАВ</span></div>
                  <svg className="t-markings" viewBox="0 0 560 440" preserveAspectRatio="none" focusable="false" aria-hidden="true"><rect x="20" y="20" width="520" height="400" fill="none" stroke="currentColor" strokeWidth="1"/><line x1="20" y1="220" x2="540" y2="220" stroke="currentColor" strokeWidth="1"/><circle cx="280" cy="220" r="54" fill="none" stroke="currentColor" strokeWidth="1"/><circle cx="280" cy="220" r="2" fill="currentColor"/><rect x="170" y="20" width="220" height="86" fill="none" stroke="currentColor" strokeWidth="1"/><rect x="170" y="334" width="220" height="86" fill="none" stroke="currentColor" strokeWidth="1"/></svg>
                  {([['FWD',0,'Нападение'],['MID',1,'Полузащита'],['DEF',2,'Защита'],['GK',3,'Вратарь']] as const).map(([line, idx, label]) => (
                    <div className="t-formation" data-team-line={String(idx)} role="group" aria-label={label} key={line}>
                      {(byLine[line] ?? []).map((sl) => (
                        <button key={sl.slot} className="t-slot" type="button" aria-pressed={active?.slot === sl.slot} aria-label={`${sl.player?.playerName ?? sl.label}, ${sl.player?.teamName ?? ''}, ${roleLabel(sl.position)}`} onClick={() => setTotwSlot(sl.slot)}>
                          <span className="t-slotpos">{slotMark(sl.slot)}</span>
                          <span className="t-slotname">{shortName(sl.player?.playerName)}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </section>

                <aside className="t-detail" aria-label="Разбор футболиста" aria-live="polite">
                  <div className="t-spot">
                    <div className="t-spotbg" aria-hidden="true">{active ? slotMark(active.slot) : '—'}</div>
                    <div className="t-spotid">
                      <span className="t-eyebrow">{active ? roleLabel(active.position) : 'Позиция'}</span>
                      <h3>{ap?.playerName ?? 'Нет подтверждённого кандидата'}</h3>
                      <span className="t-club">{ap?.teamName ?? selectedTotwWeek.label}</span>
                      {owned && <span className={styles.pill} data-status="final" style={{marginTop:8, display:'inline-flex'}}>В вашей коллекции</span>}
                    </div>
                  </div>
                  <div className="t-breakdown">
                    <h4>Выступление</h4>
                    {ap ? (
                      <dl>
                        <div><dt>Score</dt><dd>{fmtNum(ap.score, 2)}</dd></div>
                        <div><dt>Подтв. матчи</dt><dd>{ap.confirmedMatches}</dd></div>
                        <div><dt>Минуты</dt><dd>{ap.totalMinutes}</dd></div>
                        <div><dt>Ср. множитель</dt><dd>x{fmtNum(ap.avgPerformanceMultiplier, 2)}</dd></div>
                        <div><dt>Качество</dt><dd>{fmtNum(ap.scoreBreakdown.performance, 2)}</dd></div>
                        <div><dt>Минуты (вклад)</dt><dd>{fmtNum(ap.scoreBreakdown.minutes, 2)}</dd></div>
                        <div><dt>Матчи (вклад)</dt><dd>{fmtNum(ap.scoreBreakdown.matches, 2)}</dd></div>
                      </dl>
                    ) : <p className={styles.small}>Нет подтверждённых данных по этой позиции.</p>}
                    <h4>Почему в составе</h4>
                    <p>{ap ? `Матчи: ${ap.matchLabels.join('; ') || '—'}.` : 'Позиция не заполняется недостоверными данными.'}</p>
                    <small>{selectedTotwWeek.coverageNote || 'Информационный блок. Без наград и влияния на экономику.'}</small>
                  </div>
                </aside>
              </div>
            );
          })()}

          <footer className="t-note">Информационный состав. Карточки не выдаются и не добавляются в коллекцию. {teamOfWeek?.sourceLabel ?? ''}</footer>
        </section>
      )}    </div>
  );
}
