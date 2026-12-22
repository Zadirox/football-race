'use client';

import { useEffect, useMemo, useState } from 'react';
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
  const [tab, setTab] = useState<Tab>('form');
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
      {showCinematic && <BonusCinematic open={showCinematic} onClose={() => setShowCinematic(false)} title="Вступительная сцена бонусов" />}

      <Panel title="Разделы аналитики" subtitle="Выберите блок. Предварительные и неподтверждённые данные отмечены отдельно.">
        <div className={styles.tabs} role="tablist" aria-label="Разделы аналитики">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
      </Panel>

      {tab === 'form' && (
        <Panel title="Форма футболистов" subtitle="Последние 5 матчей из кэшированной выборки. Отсутствие статистики не считается плохим выступлением.">
          <div style={{ display: 'grid', gap: 12 }}>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Поиск по имени, команде или позиции"
              aria-label="Поиск футболиста"
              style={{ width: '100%', maxWidth: 420, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,.12)', background: 'rgba(255,255,255,.04)', color: '#fff' }}
            />
            <div className={styles.grid}>
              {forms.map((p) => <FormCard key={p.playerKey} p={p} />)}
              {forms.length === 0 && <div className={styles.empty}>Ничего не найдено. Попробуйте другой запрос.</div>}
            </div>
          </div>
        </Panel>
      )}

      {tab === 'history' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Panel title="Фактическая история начислений (текущая система)" subtitle="Реальные записи из текущей системы. Старые начисления не пересчитывались.">
            <RealHistory reports={realReports} />
          </Panel>
          <Panel title="Аналитическая история начислений (кэшированная тестовая выборка)" subtitle="Пример детализации B5: базовая стоимость, множитель, причина, компенсация, итог, статус. Это тестовая фикстура, не live-начисление.">
            <HistoryTable items={history} />
          </Panel>
        </div>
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
        <div style={{ display: 'grid', gap: 16 }}>
          <Panel title="Умный скаутинг (подсказки)" subtitle="Помощник по собственной коллекции. Не выставляет состав автоматически и не гарантирует результат.">
            <div className={styles.disclaimer}>{realScouting?.disclaimer ?? scouting.disclaimer}</div>
            <p className={styles.note} style={{ marginTop: 10 }}>
              {realScouting
                ? `Учтены реальные данные: ваша коллекция (${realScouting.ownedCardsConsidered} карточек) и ближайшие матчи календаря (${realScouting.upcomingMatchesConsidered}). Рекомендованы только карточки, доступные для предстоящих составов.`
                : 'Предстоящие матчи: в кэшированной выборке нет подтверждённого расписания, поэтому показаны рекомендации по форме и объяснимости данных.'}
            </p>
            <div className={styles.grid} style={{ marginTop: 12 }}>
              {(['GK', 'OF1', 'OF2'] as const).map((slot) => {
                const items = realScouting ? realScouting.bySlot[slot] : scouting.bySlot[slot];
                return (
                <section key={slot} className={styles.card}>
                  <h3 className={styles.cardTitle}>{slotLabel(slot)}</h3>
                  <p className={styles.muted}>Кандидаты с объяснением. Автоматический выбор не выполняется.</p>
                  <div className={styles.list}>
                    {items.map((r: any) => (
                      <div key={r.playerKey} className={styles.scoutCard}>
                        <div className={styles.scoutTop}>
                          <div>
                            <div className={styles.scoutName}>{r.playerName}</div>
                            <div className={styles.small}>{positionLabel(r.position)}{r.teamName ? ` · ${r.teamName}` : ''}</div>
                          </div>
                          <span className={styles.pill} data-status={r.hasConfirmedData ? 'confirmed' : 'missing'}>{r.confidence === 'high' ? 'высокая уверенность' : r.confidence === 'medium' ? 'средняя уверенность' : 'низкая уверенность'}</span>
                        </div>
                        <div className={styles.metricRow}><span className={styles.muted}>Средний множитель</span><strong>{fmtNum(r.avgMultiplier, 2)}</strong></div>
                        <div className={styles.metricRow}><span className={styles.muted}>Динамика</span><span>{trendLabel(r.formTrend)}</span></div>
                        {r.nextMatchLabel && <div className={styles.metricRow}><span className={styles.muted}>Ближайший матч</span><span>{r.nextMatchLabel}</span></div>}
                        {typeof r.availableMatchCount === 'number' && <div className={styles.metricRow}><span className={styles.muted}>Доступно матчей</span><span>{r.availableMatchCount}</span></div>}
                        <p className={styles.small}>{r.reason}</p>
                      </div>
                    ))}
                    {items.length === 0 && <div className={styles.empty}>{realScouting ? 'Нет подходящих карточек из вашей коллекции для предстоящих матчей этого слота.' : 'Нет кандидатов в кэшированной выборке.'}</div>}
                  </div>
                </section>
              );})}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'totw' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Panel title="Команда недели (информационный блок)" subtitle="Только подтверждённые выступления. Без наград, без влияния на экономику, без бонусных начислений.">
            <div className={styles.badges} style={{ marginBottom: 10 }}>
              <span className={styles.badge} data-tone="warn">Критерии отбора: предложены, ожидают согласования владельцем</span>
              <span className={styles.badge}>Схема 4-3-3</span>
              <span className={styles.badge}>Обновление: еженедельно (предложение: понедельник 09:00 МСК)</span>
              <span className={styles.badge} data-tone="ok">Только подтверждённые данные</span>
            </div>
            <p className={styles.note}>{teamOfWeek?.sourceLabel ?? 'Нет данных.'}</p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <label className={styles.muted} htmlFor="totw-week">Архив недель:</label>
              <select
                id="totw-week"
                value={selectedTotwWeek?.weekKey ?? ''}
                onChange={(e) => setTotwWeekKey(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,.12)', background: 'rgba(255,255,255,.04)', color: '#fff', minWidth: 280 }}
              >
                {totwWeeks.map((w) => (
                  <option key={w.weekKey} value={w.weekKey} style={{ color: '#111' }}>
                    {w.label}{w.status === 'insufficient_data' ? ' — недостаточно данных' : ''}
                  </option>
                ))}
                {totwWeeks.length === 0 && <option value="" style={{ color: '#111' }}>Нет доступных недель</option>}
              </select>
            </div>

            {selectedTotwWeek && (
              <div style={{ marginTop: 14, display: 'grid', gap: 14 }}>
                <div className={styles.matchTop}>
                  <div>
                    <div className={styles.cardTitle} style={{ marginBottom: 4 }}>{selectedTotwWeek.label}</div>
                    <div className={styles.muted}>Период: {selectedTotwWeek.periodStartMsk} — {selectedTotwWeek.periodEndMsk}. Предлагаемая публикация: {selectedTotwWeek.proposedPublicationMsk}.</div>
                  </div>
                  <span className={styles.pill} data-status={selectedTotwWeek.status === 'final' ? 'confirmed' : 'missing'}>
                    {selectedTotwWeek.status === 'final' ? 'Полная команда (пример на кэш-выборке)' : 'Недостаточно данных'}
                  </span>
                </div>
                <p className={styles.small}>{selectedTotwWeek.note}</p>
                <p className={styles.small}><strong>Покрытие недели:</strong> {selectedTotwWeek.coverageStatus === 'confirmed_complete' ? 'подтверждено' : selectedTotwWeek.coverageStatus === 'incomplete' ? 'не подтверждено (частичная выборка)' : 'неизвестно'}. {selectedTotwWeek.coverageNote}</p>

                {selectedTotwWeek.status === 'insufficient_data' ? (
                  <div className={styles.empty}>Недостаточно подтверждённых кандидатов для полной схемы 4-3-3. Позиции не заполняются недостоверными игроками.</div>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {(['FWD', 'MID', 'DEF', 'GK'] as const).map((line) => (
                      <div key={line}>
                        <div className={styles.muted} style={{ marginBottom: 8 }}>{positionLabel(line)}</div>
                        <div className={styles.grid}>
                          {selectedTotwWeek.slots.filter((s) => s.position === line).map((slot) => {
                            const p = slot.player;
                            const owned = p ? ownedCanonicalSet.has(p.canonicalPlayerId) : false;
                            return (
                              <article key={slot.slot} className={styles.card} style={{ borderColor: owned ? 'rgba(125, 211, 154, 0.65)' : undefined, boxShadow: owned ? '0 0 0 1px rgba(125,211,154,0.25)' : undefined }}>
                                <div className={styles.matchTop}>
                                  <div>
                                    <div className={styles.cardTitle}>{p?.playerName ?? '—'}</div>
                                    <div className={styles.muted}>{slot.label}{p?.teamName ? ` · ${p.teamName}` : ''}</div>
                                  </div>
                                  <div style={{ display: 'grid', gap: 6, justifyItems: 'end' }}>
                                    <span className={styles.pill} data-status="confirmed">Score {p ? fmtNum(p.score, 2) : '—'}</span>
                                    {owned && <span className={styles.pill} data-status="final">В вашей коллекции</span>}
                                  </div>
                                </div>
                                {p ? (
                                  <>
                                    <div className={styles.kv}>
                                      <div className={styles.kvItem}><span className={styles.kvLabel}>Подтв. матчи</span><div className={styles.kvValue} style={{ fontSize: 18 }}>{p.confirmedMatches}</div></div>
                                      <div className={styles.kvItem}><span className={styles.kvLabel}>Минуты</span><div className={styles.kvValue} style={{ fontSize: 18 }}>{p.totalMinutes}</div></div>
                                      <div className={styles.kvItem}><span className={styles.kvLabel}>Ср. множитель</span><div className={styles.kvValue} style={{ fontSize: 18 }}>x{fmtNum(p.avgPerformanceMultiplier, 2)}</div></div>
                                    </div>
                                    <div className={styles.metricRow}><span className={styles.muted}>Вклад: качество</span><span>{fmtNum(p.scoreBreakdown.performance, 2)}</span></div>
                                    <div className={styles.metricRow}><span className={styles.muted}>Вклад: минуты</span><span>{fmtNum(p.scoreBreakdown.minutes, 2)}</span></div>
                                    <div className={styles.metricRow}><span className={styles.muted}>Вклад: матчи</span><span>{fmtNum(p.scoreBreakdown.matches, 2)}</span></div>
                                    <p className={styles.small}>Матчи: {p.matchLabels.join('; ') || '—'}</p>
                                  </>
                                ) : <div className={styles.empty}>Нет подтверждённого кандидата.</div>}
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Panel>

          <Panel title="Объяснение отбора (предложение)" subtitle="Объективные критерии для согласования владельцем. Не влияют на экономику и не являются наградой.">
            <div className={styles.list}>
              <div className={styles.card}>
                <div className={styles.cardTitle}>Формула (предложение)</div>
                <p className={styles.small} style={{ wordBreak: 'break-word' }}>{teamOfWeek?.criteriaFormula}</p>
                <p className={styles.small}>Статус: {teamOfWeek?.criteriaStatus === 'proposed_pending_owner_approval' ? 'предложено, ожидает согласования владельцем' : teamOfWeek?.criteriaStatus}</p>
              </div>
              <div className={styles.card}>
                <div className={styles.cardTitle}>Критерии</div>
                <div className={styles.list}>
                  {(teamOfWeek?.criteriaSummary ?? []).map((line, i) => (
                    <div key={i} className={styles.metricRow}><span className={styles.muted} style={{ maxWidth: 920 }}>{i + 1}. {line}</span></div>
                  ))}
                </div>
              </div>
              <div className={styles.disclaimer}>
                Команда недели — информационный аналитический блок. Она не даёт наград, достижений, специальных карточек, дополнительных очков или множителей. Отбор независим от редкости карточки, владельца, компенсационных коэффициентов и количества начисленных игровых очков.
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
