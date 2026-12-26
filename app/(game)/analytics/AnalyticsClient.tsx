'use client';

import { useEffect, useState, useRef, type ReactNode } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Art9TeamOfWeek } from './Art9TeamOfWeek';
import { Panel } from '@/components/ui/Panel';
import type { FootballIntelligencePayload } from '@/lib/bonus2/football-intelligence';
import type { RealScoutingReport } from '@/lib/bonus2/football-intelligence/real-scouting';
import type { TeamOfWeekPayload } from '@/lib/bonus2/team-of-week';
import type { CardBonusReportView, OwnedCardView } from '@/lib/types';
import { BonusCinematic } from '@/components/effects/BonusCinematic';
import styles from './analytics.module.css';
import { ArtForm, ArtHistory, ArtScouting } from './AnalyticsArtViews';
import './analytics-art-runtime.css';

type Tab = 'form' | 'history' | 'reports' | 'scouting' | 'totw';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'form', label: 'Обзор и форма' },
  { key: 'history', label: 'Выступления и очки' },
  { key: 'reports', label: 'Личные отчёты' },
  { key: 'scouting', label: 'Умный скаутинг' },
  { key: 'totw', label: 'Команда недели' },
];

function fmtNum(v: number | null, digits = 2): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return v.toFixed(digits).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function positionLabel(pos: string): string {
  return ({ GK: 'Вратарь', DEF: 'Защитник', MID: 'Полузащитник', FWD: 'Нападающий' } as Record<string, string>)[pos] ?? pos;
}

function ReportSection({title, subtitle, children}:{title:string;subtitle?:string;children:ReactNode}) {
  return <section className="fr74-original-reports"><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}{children}</section>;
}

import { useLiveImpact } from '@/lib/bonus2/use-live-impact';

export function AnalyticsClient({
  fixture,
  realReports,
  meName,
  seasonTitle,
  realScouting,
  teamOfWeek,
  ownedCollection = [],
  demo = false,
  catalogCards = [],
}: {
  demo?: boolean;
  catalogCards?: OwnedCardView[];
  fixture: FootballIntelligencePayload;
  realReports: CardBonusReportView[];
  meName: string | null;
  seasonTitle: string;
  realScouting?: RealScoutingReport | null;
  teamOfWeek?: TeamOfWeekPayload | null;
  ownedCollection?: Array<{ playerName: string; teamName: string; position: string | null; canonicalId: string }>;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawTab = searchParams.get('tab');
  const inputTab: Tab = rawTab === 'scout' ? 'scouting' : rawTab === 'team' ? 'totw' : (rawTab as Tab);
  const tab: Tab = TABS.some(t => t.key === inputTab) ? inputTab : 'form';
  function setTab(t: Tab) { router.push('/analytics?tab=' + t, { scroll: false }); }
  const [showCinematic, setShowCinematic] = useState(false);
  const [shortIntro,setShortIntro] = useState(false);
  const introInitialized = useRef(false);
  useEffect(() => {
    if (introInitialized.current) return;
    introInitialized.current = true;
    try {
      const key = 'fr:b8:analytics-cinema-seen:v1';
      setShortIntro(Boolean(localStorage.getItem(key)));
      localStorage.setItem(key, '1');
    } catch { setShortIntro(false); }
    setShowCinematic(true);
  }, []);
  const live=useLiveImpact(!demo&&Boolean(meName)&&['form','history','scouting'].includes(tab));
  const reports = fixture.reports;

  const screen = tab === 'form' ? 'analytics' : tab === 'scouting' ? 'scout' : tab === 'totw' ? 'team' : tab;
  return (
    <Panel title="Аналитика" subtitle="Подтверждённые и предварительные данные показаны отдельно." size={tab === "history" || tab === "reports" ? "default" : "wide"}
      actions={<button type="button" className="btn btn--sm btn--ghost art9-replay" onClick={() => {setShortIntro(false);setShowCinematic(true);}}>Вступление</button>}>
      <div className="fr74-panel" data-fr74-group="/analytics">
        {showCinematic && <BonusCinematic open onClose={() => setShowCinematic(false)} title="Вступление бонус-сезона" short={shortIntro} />}
        <nav className="fr74-tabs" role="tablist" aria-label="Разделы аналитики">
          {TABS.map(t => <Link key={t.key} role="tab" aria-selected={tab === t.key} href={'/analytics?tab='+t.key} scroll={false}>{t.label}</Link>)}
        </nav>
        <span className="fr74-demo">{demo ? 'Демонстрационные данные · не связаны с игрой' : fixture.sourceLabel}</span>
        <div className="fr74-content" data-art-screen={screen}>
      {tab === 'form' && <ArtForm live={live} fixture={fixture} catalogCards={catalogCards} demo={demo} onHistory={()=>setTab('history')}/>}
      {tab === 'history' && <ArtHistory live={live} catalogCards={catalogCards} realReports={realReports} demo={demo}/>}

{tab === 'reports' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <ReportSection title="Сводка" subtitle={reports.factsLabel}>
            <div className={styles.kv}>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Выступления</span><div className={styles.kvValue}>{reports.lineupEfficiency.finalizedSlots}</div></div>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Базовые очки</span><div className={styles.kvValue}>{!demo && reports.lineupEfficiency.avgMultiplier===null?'—':reports.lineupEfficiency.totalBasePoints}</div></div>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Итоговые очки</span><div className={styles.kvValue}>{reports.lineupEfficiency.totalFinalPoints}</div></div>
              <div className={styles.kvItem}><span className={styles.kvLabel}>Средний множитель</span><div className={styles.kvValue}>{fmtNum(reports.lineupEfficiency.avgMultiplier, 2)}</div></div>
            </div>
            <p className={styles.note} style={{ marginTop: 10 }}>{reports.lineupEfficiency.note}</p>
          </ReportSection>

          <div className={styles.split}>
            <ReportSection title="Лучшие футболисты" subtitle="По итоговым очкам за сезон.">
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
            </ReportSection>

            <ReportSection title="Распределение множителей" subtitle="Только подтверждённые множители.">
              <div className={styles.list}>
                {reports.multiplierDistribution.map((m) => (
                  <div key={m.level} className={styles.metricRow}><span>{m.level}</span><strong>{m.count}</strong></div>
                ))}
                {reports.multiplierDistribution.length === 0 && <div className={styles.empty}>Нет данных.</div>}
              </div>
            </ReportSection>
          </div>

          <ReportSection title="Результативность по позициям" subtitle="Подтверждённые результаты за сезон.">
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
          </ReportSection>
        </div>
      )}

                        {tab === 'scouting' && <ArtScouting live={live} fixture={fixture} catalogCards={catalogCards} demo={demo} realScouting={realScouting} onForm={()=>setTab('form')}/>}

{tab === 'totw' && <Art9TeamOfWeek demo={demo} teamOfWeek={teamOfWeek} ownedCollection={ownedCollection} />}
        </div>
      </div>
    </Panel>
  );
}
