'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useMasterTimerWarning } from './trial-adapters/use-master-timer-warning';
import timerStyles from './trial-adapters/master-trial.module.css';
import { beginSnowmanTrialAction, playSnowmanTrialAction } from '@/lib/actions/winter-trials';
import { SNOWMAN_TRIAL_ART } from './snowman-egg';
import { createSnowmanInput, type SnowmanArena, type SnowmanData, type SnowmanFeedback, type SnowmanLocalShot } from './trial-adapters/snowman-input';

const ACTORS = [1, 2, 3, 4].map((n) => `${SNOWMAN_TRIAL_ART}/snow-sprite-${n}.webp`);
const GROUND = `${SNOWMAN_TRIAL_ART}/snow-arena.webp`;
const LANES = ['Лево', 'Центр', 'Право'];
const LANE_X = [19, 50, 81] as const;
const ARROWS = ['←', '↓', '→'];
const DANGER_LANES = ['слева', 'по центру', 'справа'];
const KEY_LANES: Record<string, number> = { ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, KeyA: 0, KeyS: 1, KeyD: 2 };
const ARENA_POLL_MS = 220;

function Arena({
  view, clock, onMove, onThrow, feedback, shots,
}: {
  view: SnowmanArena; clock: number; feedback: SnowmanFeedback | null; shots: readonly SnowmanLocalShot[];
  onMove: (lane: number) => void; onThrow: (id: number) => void;
}) {
  const left = Math.max(0, view.deadlineAt - clock);
  const lane = feedback?.lane ?? view.lane;
  const ready = clock >= (feedback?.readyAt ?? view.readyAt) && left > 0;
  const root = useRef<HTMLElement>(null);
  // The server exposes a warning only when it has started. Do not cut its
  // original lead time or highlight a fixed lane before a confirmed impact.
  const warning = view.warning && clock < view.warning.impactAt ? view.warning : null;
  const warningLane = warning?.lane;
  const threatProgress = warning ? Math.min(1, Math.max(0, (clock - warning.startsAt) / (warning.impactAt - warning.startsAt))) : 0;
  const threatX = warning ? warning.source + ((LANE_X[warning.lane] ?? 50) - warning.source) * threatProgress : 50;
  const threatY = 24 + 59 * threatProgress - 10 * Math.sin(threatProgress * Math.PI);
  const impact = view.impact && clock - view.impact.at < 700 ? view.impact : null;
  const flashKind = view.flash && clock - view.flash.at < 420 ? view.flash.kind : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || document.hidden ||
        !root.current?.closest('dialog:modal') || (e.target instanceof HTMLElement &&
          (e.target.matches('input,textarea,select') || e.target.isContentEditable))) return;
      const lane = KEY_LANES[e.code] ?? KEY_LANES[e.key];
      if (lane !== undefined) { e.preventDefault(); onMove(lane); return; }
      if (/^[1-4]$/.test(e.key)) {
        const key = Number(e.key);
        const target = view.targets.find((t) => t.key === key);
        if (target) { e.preventDefault(); onThrow(target.id); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onMove, onThrow, view.targets]);

  return (
    <article ref={root} className="sn-shell sn-v67">
      <div className="sn-mark" aria-hidden="true"><span><i></i> СНЕЖНАЯ ДУЭЛЬ</span><strong>РАУНД 01</strong></div>
      <div className={`sn-arena${warning ? ' sn-alert' : ''}`}
        data-flash={flashKind === 'strike' ? `strike${(view.strikes - 1) % 2}` : undefined} tabIndex={0} role="group" aria-label="Снежная арена. Стрелки двигают уклонение; цифры 1-4 бросок.">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sn-landscape" src={GROUND} alt="" draggable={false} />
        <div className="sn-haze" aria-hidden="true" />
        <div className="sn-visor" aria-hidden="true"><i /><i /><i /><i /></div>

        <div className="sn-head">
          <div className="sn-hits"><small>Попадания</small><b data-sn-count>{String(view.hits).padStart(2, '0')} <em>/ {view.required}</em></b></div>
          <span className="sn-play-time" role="timer" data-trial-countdown aria-label="До конца дуэли">
            <small>До конца</small><b>{Math.ceil(left / 1000)} с</b>
          </span>
          <div className="sn-integrity">
            <small>Здоровье</small>
            <span className="sn-health" role="img" aria-label={`Попаданий по тебе: ${view.strikes} из ${view.maxStrikes}`}>
              {Array.from({ length: view.maxStrikes }, (_, i) => (
                <svg key={i} viewBox="0 0 24 24" aria-hidden="true" style={{ opacity: i < (view.maxStrikes - view.strikes) ? 1 : 0.22 }}>
                  <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 5l3 3 3-3m-6 14 3-3 3 3M5 8v4l-3 3m17 1v-4l3-3M5 16v-4L2 9m17-1v4l3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              ))}
            </span>
          </div>
        </div>

        {warning && <>
          <div key={warning.impactAt} className="sn-danger" data-sn-danger data-lane={warningLane}
            style={{ '--sn-warning-ms': `${Math.max(1, warning.impactAt - clock)}ms` } as CSSProperties} aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="sn-thrower" src={ACTORS[1]} alt="" style={{ left: `${warning.source}%` }} />
          <div className="sn-incoming" data-sn-incoming
            style={{ left: `${threatX}%`, top: `${threatY}%` }} aria-hidden="true" />
        </>}
        {shots.map(shot => <div key={`${shot.id}:${shot.at}`} className="sn-flight sn-live-flight"
          data-sn-projectile aria-hidden="true" style={{
            '--sn-from': `${LANE_X[shot.lane] ?? 50}%`, '--sn-to-x': `${shot.x}%`,
            '--sn-to-y': `${shot.y}%`, '--sn-arc-x': `${((LANE_X[shot.lane] ?? 50) + shot.x) / 2}%`,
            '--sn-arc-y': `${(84 + shot.y) / 2 - 12}%`,
          } as CSSProperties} />)}
        {impact && <div key={impact.at} className="sn-fx" data-sn-fx data-flare="1" data-kind="hit" aria-hidden="true"
          style={{ '--shot-x': `${impact.x}%`, '--shot-y': `${impact.y}%` } as CSSProperties}><i /><i /><i /><i /><i /><b>+1</b></div>}
        <div className="sn-roster">
          {view.targets.map((t) => (
            <button
              key={t.id}
              type="button"
              className="sn-target"
              data-sn-target={t.id}
              aria-label={`Попадание ${t.key}`}
              aria-disabled={t.inFlight || !ready || feedback?.targets.includes(t.id) || undefined}
              data-sn-queued={feedback?.targets.includes(t.id) || undefined}
              style={{ left: `${t.x}%`, top: `${t.y}%`, opacity: t.inFlight ? 0.45 : 1 } as React.CSSProperties}
              onClick={() => onThrow(t.id)}
            >
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="sn-sprite" src={ACTORS[t.tone % ACTORS.length]} alt="" draggable={false} />
                <kbd>{t.key}</kbd>
              </div>
            </button>
          ))}
        </div>

        <div className="sn-marker" data-sn-marker aria-hidden="true" style={{ left: `${LANE_X[lane] ?? 50}%` }}><b /><small>ВЫ</small></div>
        <div className="sn-corridor" data-sn-corridor aria-hidden="true">
          {LANES.map((_, i) => <i key={i} data-sn-cell={i} className={i === lane ? 'is-player' : undefined} />)}
        </div>
        <div className="sn-message" data-sn-message hidden={warningLane === undefined}>
          {warningLane !== undefined && <span role="status">{lane === warningLane
            ? `Снежок ${DANGER_LANES[warningLane]}. Сменить полосу!`
            : `Снежок ${DANGER_LANES[warningLane]}. Не возвращайся!`}</span>}
        </div>
      </div>
      <div className="sn-command" role="group" aria-label="Сменить полосу уклонения">
        {LANES.map((name, i) => (
          <button key={i} type="button" className="sn-lane" data-sn-lane={i} aria-pressed={i === lane} onClick={() => onMove(i)}>
            <kbd>{ARROWS[i]}</kbd><span>{name}</span>
          </button>
        ))}
      </div>
      <p className="sn-help"><span>Бросок: снеговик <kbd>1</kbd>-<kbd>4</kbd></span><span>Уклонение: стрелки <kbd>←</kbd> <kbd>↓</kbd> <kbd>→</kbd></span></p>
    </article>
  );
}

function SnowmanReview({ data, onBack }: { data: unknown; onBack: () => void }) {
  const content = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);

  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const host = content.current;
    if (!host) return;
    let active = true;
    let dispose: (() => void) | undefined;
    const moduleURL = '/trials/review-view.js';
    void (import(/* webpackIgnore: true */ moduleURL) as Promise<{
      mountTrialReview: (host: HTMLElement, data: unknown, key: 'snowman', options: { reduced: boolean }) => () => void;
    }>).then(({ mountTrialReview }) => {
      if (!active) return;
      dispose = mountTrialReview(host, data, 'snowman', { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
      setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; dispose?.(); };
  }, [data, retry]);

  return (
    <article className="memory-file memory-v67 memory-interview winter-trial__result">
      <header className="memory-question">
        <span className="memory-kicker">Снежная дуэль</span>
        <h2 tabIndex={-1} ref={title}>Разбор попытки</h2>
      </header>
      {status === 'loading' && <p role="status">Загружаем разбор…</p>}
      {status === 'error' && <p role="status">Не удалось открыть разбор.
        <button className="ft2-secondary" type="button" onClick={() => { setStatus('loading'); setRetry(n => n + 1); }}>Попробовать ещё раз</button></p>}
      <div ref={content} className="r53-content fr691-review-content" />
      <button className="ft2-secondary" type="button" onClick={onBack}>К результату</button>
    </article>
  );
}

export function SnowmanTrial({ onClose, onWon, onRewardUnlocked, muted = false }: { onClose: () => void; onWon: () => void; onRewardUnlocked?: () => void; muted?: boolean }) {
  const [data, setData] = useState<SnowmanData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<SnowmanFeedback | null>(null);
  const [clock, setClock] = useState(0);
  const [shots, setShots] = useState<readonly SnowmanLocalShot[]>([]);
  const [retry, setRetry] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const channel = useRef<ReturnType<typeof createSnowmanInput> | null>(null);
  const sample = useRef<{ time: number; at: number } | null>(null);
  const current = useRef<SnowmanData | null>(null);
  const attemptId = data?.attemptId ?? null;
  const rewardUnlockSeen = useRef(false);
  const unlock = useRef(onRewardUnlocked);
  unlock.current = onRewardUnlocked;
  const serverNow = useCallback(() => {
    if (!sample.current) return 0;
    return sample.current.time + Math.max(0, performance.now() - sample.current.at);
  }, []);
  const apply = useCallback((snapshot: SnowmanData) => {
    const time = Math.max(serverNow(), snapshot.serverTime);
    sample.current = { time, at: performance.now() };
    current.current = snapshot;
    setData(snapshot);
    setClock(time);
    setError(null);
    if (snapshot.secretHunterRewardUnlocked && !rewardUnlockSeen.current) {
      rewardUnlockSeen.current = true;
      unlock.current?.();
    }
  }, [serverNow]);

  useEffect(() => {
    let active = true;
    let loadTimeout = 0;
    setError(null);
    const art = Promise.all([GROUND, ...ACTORS].map(src => {
      const image = new Image();
      image.src = src;
      return image.decode();
    }));
    const boundedArt = Promise.race([art, new Promise<never>((_, reject) => {
      loadTimeout = window.setTimeout(() => reject(Error('assets')), 10_000);
    })]);
    // The attempt clock belongs to the server. Do not start it behind an
    // asset wait or in a hidden tab. No client timer changes server rules.
    const start = () => {
      if (!active || document.hidden) return;
      document.removeEventListener('visibilitychange', start);
      void beginSnowmanTrialAction().then(result => {
        if (!active) return;
        if (!result.ok) {
          setError(result.code === 'FORBIDDEN' ? 'Открытие главы ещё не активно.' : 'Арена не ответила. Попробуй снова.');
          return;
        }
        const state = result.data;
        apply(state);
        if (!('attemptId' in state)) return;
        const id = state.attemptId;
        channel.current = createSnowmanInput({
          initial: state, now: serverNow, apply, show: setFeedback,
          launch: shot => {
            setNotice('');
            setShots(recent => [...recent.filter(item => shot.at - item.at < 280), shot].slice(-2));
          },
          async call(action) {
            const response = await playSnowmanTrialAction({ attemptId: id, action });
            if (!response.ok) throw Error('unavailable');
            return response.data;
          },
          notice(message) {
            setNotice({
              lost: 'Связь прервалась. Проверь состояние арены.',
              recovered: 'Арена сверена. Неподтверждённые действия не повторялись.',
              stale: 'Состояние арены изменилось. Неподтверждённые действия не повторялись.',
              expired: 'Цель уже скрылась или время хода истекло.',
              background: 'После паузы неподтверждённые действия не повторяются.',
            }[message]);
          },
          wait(callback, delay) {
            const timer = window.setTimeout(callback, delay);
            return () => window.clearTimeout(timer);
          },
        });
        if (document.hidden) channel.current.setHidden(true);
      }).catch(() => { if (active) setError('Арена не ответила. Попробуй снова.'); });
    };
    void boundedArt.then(() => {
      if (!active) return;
      if (document.hidden) document.addEventListener('visibilitychange', start);
      else start();
    }).catch(() => {
      if (active) setError('Не удалось загрузить арену. Попытка не запускалась.');
    }).finally(() => window.clearTimeout(loadTimeout));

    const visibility = () => {
      if (document.hidden) setShots([]);
      channel.current?.setHidden(document.hidden);
    };
    let nextPoll = 0;
    const timer = window.setInterval(() => {
      if (document.hidden || !current.current) return;
      const time = serverNow(), phase = current.current.trial;
      setClock(time);
      if (time >= nextPoll && (phase.phase === 'arena' || phase.phase === 'countdown' && time >= phase.playAt)) {
        nextPoll = time + ARENA_POLL_MS;
        channel.current?.refresh();
      }
    }, 50);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(loadTimeout);
      document.removeEventListener('visibilitychange', start);
      document.removeEventListener('visibilitychange', visibility);
      channel.current?.dispose();
      channel.current = null;
    };
  }, [apply, retry, serverNow]);

  const trial = data?.trial;
  const warningLow = useMasterTimerWarning('snowman', attemptId, trial?.phase === 'arena' ? trial.deadlineAt : undefined, clock, muted);
  const onMove = useCallback((lane: number) => { channel.current?.send({ type: 'move', lane }); }, []);
  const onThrow = useCallback((id: number) => { channel.current?.send({ type: 'throw', id }); }, []);

  return (
    <div className={`trial-snowman winter-trial ${warningLow ? timerStyles.trialTimerLow : ''}`}>
      <span className={timerStyles.offscreen} role="status">{warningLow ? 'Осталось не больше 15 секунд' : ''}</span>
      <span className="winter-trial__kicker">СНЕЖНАЯ ДУЭЛЬ</span>
      {error && <p className="winter-trial__error" role="status">{error} <button type="button" className="winter-trial__action" onClick={() => setRetry(n => n + 1)}>Проверить попытку</button></p>}
      {!trial && !error && <p className="winter-trial__loading" role="status">Готовим арену…</p>}
      {trial?.phase === 'countdown' && (
        <div className="winter-trial__countdown" role="status"><span>{Math.max(1, Math.ceil((trial.playAt - clock) / 1000))}</span><p>Дуэль начинается</p></div>
      )}
      {trial?.phase === 'arena' && <Arena view={trial} clock={clock} feedback={feedback} shots={shots} onMove={onMove} onThrow={onThrow} />}
      {trial && ['countdown', 'arena'].includes(trial.phase) && notice && <p className="winter-trial__error" role="status">{notice}
        {notice.startsWith('Связь') && <button type="button" className="winter-trial__action" onClick={() => channel.current?.refresh()}>Сверить арену</button>}</p>}
      {trial?.phase === 'done' && reviewing && trial.review != null && (
        <SnowmanReview data={trial.review} onBack={() => {
          setReviewing(false);
          requestAnimationFrame(() => reviewButton.current?.focus({ preventScroll: true }));
        }} />
      )}
      {trial?.phase === 'done' && (!reviewing || trial.review == null) && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">{trial.result.won ? 'Дуэль выиграна' : 'Дуэль окончена'}</span>
            <h2 tabIndex={-1}>{trial.result.won ? 'Снеговик повержен' : 'Снеговик устоял'}</h2>
            <p>{trial.result.reason}</p>
            <p className="winter-trial__score">Результат: {trial.result.score}</p>
          </div>
          <div className={timerStyles.resultActions}>
            {trial.review != null && <button type="button" className="ft2-secondary" ref={reviewButton}
              onClick={() => setReviewing(true)}>Разобрать попытку</button>}
            {trial.result.won ? <button type="button" className="winter-trial__action" onClick={onWon}>Забрать награду</button> : <button type="button" className="winter-trial__action" onClick={onClose}>Понятно</button>}
          </div>
        </article>
      )}
      {trial?.phase === 'completed' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">Дуэль выиграна</span>
            <h2 tabIndex={-1}>Испытание уже пройдено</h2>
            <p>Пасхалка открыта, награда в коллекции.</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={onClose}>Закрыть</button>
        </article>
      )}
      {trial?.phase === 'cooldown' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">Повторная попытка</span>
            <h2 tabIndex={-1}>Снеговик отряхивается</h2>
            <p>{trial.availableAt > clock
              ? `Новая попытка будет доступна через ${Math.ceil((trial.availableAt - clock) / 60000)} мин.`
              : 'Перезарядка закончилась. Вернись к сценке, чтобы начать новую попытку.'}</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={onClose}>Вернуться на карту</button>
        </article>
      )}
    </div>
  );
}
