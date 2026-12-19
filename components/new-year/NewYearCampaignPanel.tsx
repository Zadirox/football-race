'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { getMyNewYearCampaignAction, markMyNewYearGreetingSeenAction, getNewYearOrganizerDiagnosticsAction } from '@/lib/actions/new-year-2027';

type Snapshot = {
  campaignId: string;
  enabled: boolean;
  featureEnabled: boolean;
  configEnabled: boolean;
  now: string;
  greeting: { title: string; body: string; signature: string; seenAt: string | null };
  windows: { curfew: { start: string; endInclusive: string; startAt: string; endExclusiveAt: string }; holiday: { start: string; endInclusive: string; startAt: string; endExclusiveAt: string } };
  foundations: {
    secret_hunter: { earned: boolean; earnedAt?: string; chestId?: string | null; details?: any };
    curfew_battle: { earned: boolean; earnedAt?: string; chestId?: string | null; details?: any };
    holiday_week: { earned: boolean; earnedAt?: string; chestId?: string | null; details?: any };
  };
  tasks: Array<{ key: string; count: number; target: number; completed: boolean; lastAt?: string | null; lastMskDate?: string | null }>;
  completedTasks: number;
  totalTasks: number;
  holidayGoalReached?: boolean;
  holidayVisitDays: number;
  firstGift: { claimed: boolean; chestId: string | null; claimedAt: string | null };
};

const TASK_LABELS: Record<string, { title: string; hint: string }> = {
  predictions_10: { title: 'Сделать 10 прогнозов', hint: '10 разных принятых прогнозов в окне каникул' },
  exact_2: { title: 'Угадать 2 точных счёта', hint: '2 подтверждённых точных счёта по разным результатам' },
  steps_20: { title: 'Пройти 20 клеток', hint: '20 фактически пройденных вперёд клеток своими ходами' },
  packs_3: { title: 'Открыть 3 пака', hint: '3 разных реальных открытия (включая сохранённые)' },
  visits_5: { title: 'Зайти в игру 5 дней', hint: '5 разных календарных дат по Москве' },
  tactics_2: { title: 'Использовать 2 тактики', hint: '2 успешных расхода тактик (включая автощит)' },
};

function fmtMsk(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
}

export function NewYearCampaignPanel() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [open, setOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [diag, setDiag] = useState<any | null>(null);
  const [diagErr, setDiagErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Visit is recorded globally by NewYearVisitTracker in (game) layout.
      const res = await getMyNewYearCampaignAction();
      if (cancelled) return;
      if (res.ok && 'data' in res && res.data) {
        setSnap(res.data as Snapshot);
        const shouldShowGreeting = !!res.data.greeting && !res.data.greeting.seenAt && (res.data.foundations.curfew_battle.earned || res.data.enabled);
        // Safe moment: show greeting only after curfew reward is earned and not seen.
        if (shouldShowGreeting && res.data.foundations.curfew_battle.earned) {
          setShowGreeting(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const earnedCount = useMemo(() => {
    if (!snap) return 0;
    return [snap.foundations.secret_hunter.earned, snap.foundations.curfew_battle.earned, snap.foundations.holiday_week.earned].filter(Boolean).length;
  }, [snap]);

  if (!snap || !snap.enabled) return null;

  const greeting = snap.greeting;
  const goalReached = !!snap.holidayGoalReached || snap.completedTasks >= 5;

  return (
    <div className="card" style={{ marginBottom: 16, background: 'linear-gradient(180deg, rgba(24,46,72,.92), rgba(16,30,48,.96))', border: '1px solid rgba(255,215,140,.25)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <div className="card__eyebrow" style={{ color: '#ffd98a' }}>Новогодняя программа 2027</div>
          <h3 className="card__title" style={{ marginTop: 4 }}>Подарки Санты</h3>
          <div className="card__meta" style={{ marginTop: 6 }}>
            Получено оснований: {earnedCount} / 3 · заданий выполнено: {snap.completedTasks} / {snap.totalTasks} (для подарка нужно 5/6)
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--sm" onClick={() => setOpen((v) => !v)}>{open ? 'Скрыть' : 'Открыть прогресс'}</button>
          <Link className="btn btn--sm" href="/new-year-2026">Итоги 2026</Link>
          {snap.foundations.curfew_battle.earned && (
            <button type="button" className="btn btn--sm" onClick={() => setShowGreeting(true)}>Письмо</button>
          )}
          <button type="button" className="btn btn--sm" onClick={() => startTransition(async () => {
            setDiagErr(null);
            const res: any = await getNewYearOrganizerDiagnosticsAction();
            if (!res?.ok) { setDiagErr(res?.message ?? 'Диагностика недоступна.'); setDiag(null); return; }
            setDiag(res.data);
          })}>Диагностика</button>
        </div>
      </div>

      {diagErr && <div style={{ marginTop: 10, fontSize: 12, color: '#ffcf99' }}>{diagErr}</div>}
      {diag && (
        <div style={{ marginTop: 10, padding: 12, borderRadius: 12, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Диагностика организатора (5/6 и 8/8)</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 8 }}>Проверено: {String(diag.now)} · env={String(diag.envEnabled)} · config={String(diag.configEnabled)}</div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Источники 5/6</div>
          <div style={{ display: 'grid', gap: 6 }}>
            {(diag.sources ?? []).map((s: any) => (
              <div key={s.key} style={{ fontSize: 12, opacity: 0.9 }}>
                <strong>{s.key}</strong>: подключённость={s.connected ? 'да' : 'нет'} · флаги/доступность={s.status} · расписание={s.bySchedule ? 'достижимо по окну' : 'окно недостижимо по текущему времени'} · {s.note}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 8, fontSize: 13 }}>
            Доступно источников сейчас: <strong>{diag.availableSourcesCount}</strong>/6. {diag.canCompleteHolidayGoal ? 'Цель 5/6 достижима по текущим условиям.' : <span style={{ color: '#ffcf99' }}>{diag.holidayGoalBlockReason}</span>}
          </div>
          <div style={{ marginTop: 10, fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Испытания 8/8 (Охотник за секретами)</div>
          <div style={{ display: 'grid', gap: 4 }}>
            {(diag.secretHunter?.trials ?? []).map((t: any) => (
              <div key={t.id} style={{ fontSize: 12, opacity: 0.9 }}>
                <strong>{t.id}</strong> — {t.name}: QA={t.qaRoute ? 'да' : 'нет'}, обычная игра={t.inNormalGame ? 'да' : 'не подтверждено'} · {t.note}
              </div>
            ))}
          </div>
          {!diag.secretHunter?.normalGameAvailabilityConfirmed && <div style={{ marginTop: 6, fontSize: 12, color: '#ffcf99' }}>Достижимость 8/8 в обычной игре не подтверждена (маршруты найдены только в QA).</div>}
        </div>
      )}
      {open && (
        <div style={{ marginTop: 14, display: 'grid', gap: 14 }}>
          <div className="grid grid--three" style={{ gap: 10 }}>
            <div className="stat" style={{ minWidth: 0 }}>
              <div className="stat__label">Бой курантов</div>
              <div className="stat__value" style={{ fontSize: 18 }}>{snap.foundations.curfew_battle.earned ? 'Получено' : 'В ожидании'}</div>
              <div className="card__meta">31.12.2026–02.01.2027 (МСК)</div>
            </div>
            <div className="stat" style={{ minWidth: 0 }}>
              <div className="stat__label">Новогодние каникулы</div>
              <div className="stat__value" style={{ fontSize: 18 }}>{goalReached ? '5/5 выполнено' : `${snap.completedTasks} / 5`}</div>
              <div className="card__meta">01.01–10.01.2027 (МСК), нужно 5 заданий из 6</div>
            </div>
            <div className="stat" style={{ minWidth: 0 }}>
              <div className="stat__label">Охотник за секретами</div>
              <div className="stat__value" style={{ fontSize: 18 }}>{snap.foundations.secret_hunter.earned ? 'Получено' : 'Не выполнено'}</div>
              <div className="card__meta">8 подтверждённых побед в 8 разных испытаниях</div>
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>Задания каникул</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {snap.tasks.map((t) => {
                const meta = TASK_LABELS[t.key] ?? { title: t.key, hint: '' };
                const pct = Math.max(0, Math.min(100, Math.round((t.count / t.target) * 100)));
                return (
                  <div key={t.key} style={{ display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14 }}>
                      <span><strong>{meta.title}</strong> <span style={{ opacity: .75 }}>— {meta.hint}</span></span>
                      <span style={{ whiteSpace: 'nowrap' }}>{Math.min(t.count, t.target)} / {t.target}{t.completed ? ' ✓' : ''}</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: t.completed ? 'linear-gradient(90deg,#7fdca2,#ffd98a)' : 'linear-gradient(90deg,#6fb7ff,#9fd7ff)' }} />
                    </div>
                    <div style={{ fontSize: 12, opacity: 0.72 }}>
                      Последний зачёт: {t.lastMskDate ?? '—'} {t.lastAt ? `(МСК: ${fmtMsk(t.lastAt)})` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="card__meta" style={{ marginTop: 10 }}>
              Итог: {snap.completedTasks} / 5 для подарка {goalReached ? '— цель достигнута.' : '— цель пока не достигнута.'} Подарок можно открыть позже в Коллекции.
            </p>
          </div>
        </div>
      )}

      {showGreeting && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Новогоднее поздравление" style={{ zIndex: 80 }}>
          <div className="modal" style={{ maxWidth: 760 }}>
            <div className="modal__eyebrow" style={{ color: '#ffd98a' }}>FootballRace · С Новым годом</div>
            <h2 style={{ marginTop: 6 }}>{greeting.title}</h2>
            <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: 16 }}>{greeting.body}</p>
            <p style={{ opacity: .85, marginTop: 12 }}>— {greeting.signature}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--primary"
                disabled={pending}
                onClick={() => startTransition(async () => {
                  await markMyNewYearGreetingSeenAction().catch(() => null);
                  setShowGreeting(false);
                  setMsg('Поздравление отмечено как прочитанное.');
                })}
              >
                Спасибо!
              </button>
              <button type="button" className="btn" onClick={() => setShowGreeting(false)}>Закрыть</button>
            </div>
            {msg && <p className="card__meta" style={{ marginTop: 10 }}>{msg}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
