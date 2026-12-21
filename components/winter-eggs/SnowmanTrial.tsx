'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMasterTimerWarning } from './trial-adapters/use-master-timer-warning';
import timerStyles from './trial-adapters/master-trial.module.css';
import { beginSnowmanTrialAction, playSnowmanTrialAction } from '@/lib/actions/winter-trials';
import { SNOWMAN_TRIAL_ART } from './snowman-egg';

type TargetView = { id: number; x: number; y: number; spawnAt: number; expiresAt: number; tone: number };
type EnemyView = { id: number; warnAt: number; throwAt: number; impactAt: number; x: number; y: number; intercepted: boolean; missed: boolean } | null;
type Schedule = {
  targets: TargetView[];
  attacks: Array<{ id: number; warnAt: number; throwAt: number; impactAt: number; x: number; y: number }>;
  hitIds: number[];
  interceptedIds: number[];
  missedAttackIds: number[];
};
type TrialView =
  | { phase: 'countdown'; playAt: number }
  | { phase: 'arena'; deadlineAt: number; hits: number; required: number; strikes: number; maxStrikes: number; targets: TargetView[]; enemy: EnemyView; schedule: Schedule }
  | { phase: 'done'; result: { won: boolean; reason: string; score: string }; review?: unknown }
  | { phase: 'completed' }
  | { phase: 'cooldown'; availableAt: number };

type TrialData = { attemptId?: string; serverTime: number; secretHunterRewardUnlocked?: boolean; trial: TrialView };
type ActionResult = { ok: true; data: TrialData } | { ok: false; code?: string; error?: string | { message?: string } };

const ACTORS = [1, 2, 3, 4].map((n) => `${SNOWMAN_TRIAL_ART}/snow-sprite-${n}.webp`);
const GROUND = `${SNOWMAN_TRIAL_ART}/snow-arena.webp`;
const INTRO_KEY = 'snowman_shootout_intro_v1';

function useNow(active: boolean, ms = 100) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [active, ms]);
  return now;
}

function errMsg(result: ActionResult): string {
  if (result.ok) return '';
  if (result.code === 'FORBIDDEN') return 'Открытие главы ещё не активно.';
  if (result.code === 'UNAUTHORIZED') return 'Нужен вход в аккаунт. Сначала войди на /login, затем открой эту страницу снова.';
  return 'Не удалось получить ход испытания. Попробуй ещё раз.';
}

export function SnowmanTrial({ onClose, onWon, onRewardUnlocked, muted = false }: { onClose: () => void; onWon: () => void; onRewardUnlocked?: () => void; muted?: boolean }) {
  const [data, setData] = useState<TrialData | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === 'undefined') return true;
    try { return window.localStorage.getItem(INTRO_KEY) !== '1'; } catch { return true; }
  });
  const [localHitIds, setLocalHitIds] = useState<number[]>([]);
  const [localInterceptIds, setLocalInterceptIds] = useState<number[]>([]);
  const [fx, setFx] = useState<{ kind: 'hit' | 'intercept' | 'damage'; id: number; at: number } | null>(null);
  const dataRef = useRef<TrialData | null>(null);
  const sending = useRef(0);
  const rewardUnlockSeen = useRef(false);

  const serverNow = () => Date.now() + offset;
  const now = useNow(true, 100);
  const playCue = useCallback((name: 'hit' | 'intercept' | 'damage' | 'warn') => {
    if (muted) return;
    try {
      const map = { hit: '/art/map/easter-eggs/sounds/snowman/impact.mp3', intercept: '/art/map/easter-eggs/sounds/snowman/react.mp3', damage: '/art/map/easter-eggs/sounds/snowman/settle.mp3', warn: '/art/map/easter-eggs/sounds/snowman/windup.mp3' } as const;
      const a = new Audio(map[name]);
      a.volume = name === 'warn' ? 0.35 : 0.45;
      void a.play().catch(() => {});
    } catch {}
  }, [muted]);

  const apply = useCallback((result: ActionResult) => {
    if (!result.ok) {
      setError(errMsg(result));
      return;
    }
    dataRef.current = result.data;
    setData(result.data);
    setOffset(result.data.serverTime - Date.now());
    setError(null);
    // reconcile optimistic overlays with server truth
    const t = result.data.trial;
    if (t.phase === 'arena') {
      setLocalHitIds((prev) => prev.filter((id) => t.schedule.hitIds.includes(id) || t.schedule.targets.some((x) => x.id === id)));
      setLocalInterceptIds((prev) => prev.filter((id) => t.schedule.interceptedIds.includes(id)));
    }
    if (result.data.secretHunterRewardUnlocked && !rewardUnlockSeen.current) {
      rewardUnlockSeen.current = true;
      onRewardUnlocked?.();
    }
  }, [onRewardUnlocked]);

  const begin = useCallback(async () => {
    setError(null);
    try {
      const result = (await beginSnowmanTrialAction()) as ActionResult;
      apply(result);
    } catch {
      setError('Не удалось получить ход испытания. Попробуй ещё раз.');
    }
  }, [apply]);

  const sync = useCallback(async () => {
    const current = dataRef.current;
    if (!current?.attemptId) return;
    try {
      const result = (await playSnowmanTrialAction({ attemptId: current.attemptId })) as ActionResult;
      apply(result);
    } catch {
      // silent: next action/timer will retry
    }
  }, [apply]);

  useEffect(() => { if (!showIntro) void begin(); }, [begin, showIntro]);

  const trial = data?.trial;
  const attemptId = data?.attemptId ?? null;
  const arena = trial?.phase === 'arena' ? trial : null;
  const warningLow = useMasterTimerWarning('snowman', attemptId, arena?.deadlineAt, serverNow(), muted);

  // event-driven wakeups + slow safety sync (no 150ms polling)
  useEffect(() => {
    if (!arena) return;
    const timers: number[] = [];
    const schedule = () => {
      const t = serverNow();
      const points: number[] = [arena.deadlineAt + 50];
      for (const a of arena.schedule.attacks) {
        if (!arena.schedule.interceptedIds.includes(a.id) && !arena.schedule.missedAttackIds.includes(a.id)) {
          points.push(a.warnAt, a.throwAt, a.impactAt + 30);
        }
      }
      for (const p of points) {
        const delay = p - t;
        if (delay > 0 && delay < 60_000) timers.push(window.setTimeout(() => { void sync(); }, delay + 20));
      }
      // slow safety sync fallback
      timers.push(window.setInterval(() => { if (document.visibilityState !== 'hidden') void sync(); }, 2000));
    };
    schedule();
    const onVis = () => { if (document.visibilityState !== 'hidden') void sync(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { timers.forEach((t) => { window.clearTimeout(t); window.clearInterval(t); }); document.removeEventListener('visibilitychange', onVis); };
  }, [arena?.deadlineAt, arena?.schedule.attacks, arena?.schedule.hitIds, arena?.schedule.interceptedIds, arena?.schedule.missedAttackIds, sync, offset]);

  // countdown -> start tick
  useEffect(() => {
    if (trial?.phase !== 'countdown') return;
    const delay = trial.playAt - serverNow();
    const t = window.setTimeout(() => { void sync(); }, Math.max(30, delay + 20));
    return () => window.clearTimeout(t);
  }, [trial?.phase, trial && trial.phase === 'countdown' ? trial.playAt : 0, offset, sync]);

  const sendAction = useCallback(async (action: { type: 'hit'; id: number } | { type: 'intercept'; id: number }) => {
    const current = dataRef.current;
    if (!current?.attemptId || current.trial.phase !== 'arena') return;
    sending.current += 1;
    try {
      const result = (await playSnowmanTrialAction({ attemptId: current.attemptId, action })) as ActionResult;
      apply(result);
    } catch {
      // keep optimistic UI; safety sync will reconcile
    } finally {
      sending.current -= 1;
    }
  }, [apply]);

  const onHitTarget = useCallback((id: number) => {
    const current = dataRef.current;
    if (!current || current.trial.phase !== 'arena') return;
    const t = serverNow();
    const target = current.trial.schedule.targets.find((x) => x.id === id);
    if (!target) return;
    if (t < target.spawnAt || t >= target.expiresAt) return;
    if (current.trial.schedule.hitIds.includes(id) || localHitIds.includes(id)) return;
    setLocalHitIds((prev) => prev.includes(id) ? prev : [...prev, id]);
    setFx({ kind: 'hit', id, at: Date.now() });
    playCue('hit');
    void sendAction({ type: 'hit', id });
  }, [localHitIds, sendAction, offset, playCue]);

  const onIntercept = useCallback((id: number) => {
    const current = dataRef.current;
    if (!current || current.trial.phase !== 'arena') return;
    const t = serverNow();
    const attack = current.trial.schedule.attacks.find((x) => x.id === id);
    if (!attack) return;
    if (t < attack.throwAt || t >= attack.impactAt) return;
    if (current.trial.schedule.interceptedIds.includes(id) || current.trial.schedule.missedAttackIds.includes(id) || localInterceptIds.includes(id)) return;
    setLocalInterceptIds((prev) => prev.includes(id) ? prev : [...prev, id]);
    setFx({ kind: 'intercept', id, at: Date.now() });
    playCue('intercept');
    void sendAction({ type: 'intercept', id });
  }, [localInterceptIds, sendAction, offset, playCue]);

  const sNow = serverNow();
  const visibleTargets = useMemo(() => {
    if (!arena) return [] as TargetView[];
    return arena.schedule.targets.filter((target) => {
      if (arena.schedule.hitIds.includes(target.id) || localHitIds.includes(target.id)) return false;
      return sNow >= target.spawnAt && sNow < target.expiresAt;
    });
  }, [arena, localHitIds, sNow]);

  const activeAttack = useMemo(() => {
    if (!arena) return null;
    return arena.schedule.attacks.find((a) => {
      if (arena.schedule.interceptedIds.includes(a.id) || localInterceptIds.includes(a.id)) return false;
      if (arena.schedule.missedAttackIds.includes(a.id)) return false;
      return sNow >= a.warnAt && sNow < a.impactAt;
    }) ?? null;
  }, [arena, localInterceptIds, sNow]);

  // detect local miss feedback
  const seenMisses = useRef<number[]>([]);
  useEffect(() => {
    if (!arena) return;
    for (const id of arena.schedule.missedAttackIds) {
      if (!seenMisses.current.includes(id)) {
        seenMisses.current.push(id);
        setFx({ kind: 'damage', id, at: Date.now() });
        playCue('damage');
      }
    }
  }, [arena?.schedule.missedAttackIds]);

  useEffect(() => { if (!arena) { setLocalHitIds([]); setLocalInterceptIds([]); seenMisses.current = []; } }, [arena?.deadlineAt]);

  const acceptIntro = () => {
    try { window.localStorage.setItem(INTRO_KEY, '1'); } catch {}
    setShowIntro(false);
  };

  const timeLeft = arena ? Math.max(0, Math.ceil((arena.deadlineAt - sNow) / 1000)) : 0;
  const enemyPhase = activeAttack ? (sNow < activeAttack.throwAt ? 'warn' : 'flight') : null;
  const prevWarnRef = useRef<number | null>(null);
  useEffect(() => {
    if (enemyPhase === 'warn' && activeAttack && prevWarnRef.current !== activeAttack.id) {
      prevWarnRef.current = activeAttack.id;
      playCue('warn');
    }
    if (!activeAttack) prevWarnRef.current = null;
  }, [enemyPhase, activeAttack?.id, playCue]);
  const enemyProgress = activeAttack && enemyPhase === 'flight'
    ? Math.max(0, Math.min(1, (sNow - activeAttack.throwAt) / Math.max(1, activeAttack.impactAt - activeAttack.throwAt)))
    : 0;
  const interceptLeft = activeAttack && enemyPhase === 'flight' ? Math.max(0, (activeAttack.impactAt - sNow) / 1000) : null;

  return (
    <div className={`trial-snowman winter-trial ${warningLow ? timerStyles.trialTimerLow : ''}`}>
      <span className={timerStyles.offscreen} role="status">{warningLow ? 'Осталось мало времени до конца попытки' : ''}</span>
      <span className="winter-trial__kicker">СНЕЖНАЯ ПЕРЕСТРЕЛКА</span>

      {error && <p className="winter-trial__error" role="status">{error}</p>}
      {!trial && !error && <p className="winter-trial__loading" role="status">Готовим арену…</p>}
      {!trial && error && <button type="button" className="winter-trial__action" onClick={() => { setError(null); void begin(); }}>Попробовать ещё раз</button>}

      {showIntro && (!trial || trial.phase === 'countdown' || trial.phase === 'arena') && (
        <article className="winter-trial__result" style={{ marginBottom: 12 }}>
          <div className="memory-question">
            <span className="memory-kicker">Как играть</span>
            <h2 style={{ marginTop: 8 }}>Снежная перестрелка</h2>
            <p>Попадай снежками по мишеням. Когда Снеговик атакует, нажми на летящий снежок, чтобы сбить его!</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={acceptIntro}>Понятно</button>
        </article>
      )}

      {trial?.phase === 'countdown' && !showIntro && (
        <div className="winter-trial__countdown" role="status"><span>{Math.max(1, Math.ceil((trial.playAt - sNow) / 1000))}</span><p>Приготовься</p></div>
      )}

      {arena && !showIntro && (
        <article className="sn-shell sn-v67">
          <div className="sn-mark" aria-hidden="true"><span><i></i> СНЕЖНАЯ ПЕРЕСТРЕЛКА</span><strong>РАУНД 01</strong></div>
          <div className="sn-arena" role="group" aria-label="Арена снежной перестрелки. Нажимай на мишени и сбивай летящий снежок.">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="sn-landscape" src={GROUND} alt="" draggable={false} />
            <div className="sn-haze" aria-hidden="true" />
            <div className="sn-visor" aria-hidden="true"><i /><i /><i /><i /></div>

            <div className="sn-hits"><small>ПОПАДАНИЯ</small><b data-sn-count>{String(arena.hits).padStart(2, '0')} <em>/ {arena.required}</em></b></div>
            <div className="sn-sight" aria-hidden="true"><svg viewBox="0 0 42 42" fill="none" stroke="currentColor"><circle cx="21" cy="21" r="13" /><path d="M21 2v12m0 14v12M2 21h12m14 0h12" /><circle cx="21" cy="21" r="1.5" fill="currentColor" stroke="none" /></svg></div>
            <div className="sn-integrity">
              <small>ЖИЗНИ</small>
              <span className="sn-health" role="img" aria-label={`Жизни: ${arena.maxStrikes - arena.strikes} из ${arena.maxStrikes}`}>
                {Array.from({ length: arena.maxStrikes }, (_, i) => (
                  <svg key={i} viewBox="0 0 24 24" aria-hidden="true" style={{ opacity: i < (arena.maxStrikes - arena.strikes) ? 1 : 0.22 }}>
                    <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 5l3 3 3-3m-6 14 3-3 3 3M5 8v4l-3 3m17 1v-4l3-3M5 16v-4L2 9m17-1v4l3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                ))}
              </span>
            </div>

            {/* Snowman attacker */}
            <div className={`sn-boss ${enemyPhase === 'warn' ? 'is-warn' : ''} ${enemyPhase === 'flight' ? 'is-throw' : ''}`} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ACTORS[1]} alt="" draggable={false} />
              {enemyPhase === 'warn' && <span className="sn-boss__warn">ГОТОВИТСЯ!</span>}
            </div>

            {/* Targets */}
            <div className="sn-roster">
              {visibleTargets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="sn-target"
                  aria-label={`Мишень ${t.id + 1}`}
                  style={{ left: `${t.x}%`, top: `${t.y}%` } as React.CSSProperties}
                  onPointerDown={(e) => { e.preventDefault(); onHitTarget(t.id); }}
                  onClick={(e) => { e.preventDefault(); }}
                >
                  <span className="sn-target__body">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="sn-sprite" src={ACTORS[t.tone % ACTORS.length]} alt="" draggable={false} />
                    <span className="sn-target__ring" />
                  </span>
                </button>
              ))}
            </div>

            {/* Enemy snowball */}
            {activeAttack && enemyPhase === 'flight' && (
              <button
                type="button"
                className="sn-enemy-snowball"
                aria-label="Сбить летящий снежок"
                style={{ left: `${activeAttack.x}%`, top: `${18 + (activeAttack.y - 18) * enemyProgress}%`, transform: `translate(-50%, -50%) scale(${0.8 + enemyProgress * 0.35})` } as React.CSSProperties}
                onPointerDown={(e) => { e.preventDefault(); onIntercept(activeAttack.id); }}
                onClick={(e) => { e.preventDefault(); }}
              >
                <span className="sn-enemy-snowball__core" />
                <span className="sn-enemy-snowball__pulse" aria-hidden="true" />
              </button>
            )}
            {activeAttack && enemyPhase === 'warn' && (
              <div className="sn-danger" data-sn-danger aria-hidden="true" style={{ left: `${activeAttack.x}%`, top: `${activeAttack.y}%` } as React.CSSProperties} />
            )}

            {/* Trajectory / intercept timer */}
            {activeAttack && enemyPhase === 'flight' && (
              <div className="sn-intercept-ui" aria-hidden="true">
                <div className="sn-intercept-ui__line" style={{ left: `${activeAttack.x}%`, top: '20%', height: `${Math.max(10, activeAttack.y - 20)}%` }} />
                <div className="sn-intercept-ui__timer">СБЕЙ! {interceptLeft?.toFixed(1)}с</div>
              </div>
            )}

            <div className="sn-message" data-sn-message role="status" aria-live="polite">
              <span data-trial-countdown>
                {enemyPhase === 'warn' ? 'Снеговик атакует! Приготовься сбить снежок.' :
                 enemyPhase === 'flight' ? 'Нажми на летящий снежок!' :
                 `Время: ${timeLeft} с`}
              </span>
            </div>

            {/* FX */}
            {fx && Date.now() - fx.at < 500 && (
              <div className={`sn-fx-pop sn-fx-pop--${fx.kind}`} aria-hidden="true" key={`${fx.kind}-${fx.id}-${fx.at}`}>
                {fx.kind === 'hit' ? 'СНЕЖОК!' : fx.kind === 'intercept' ? 'СБИТО!' : 'УДАР!'}
              </div>
            )}
          </div>

          <p className="sn-help"><span>Цель: попади по мишеням ({arena.required})</span><span>Защита: нажми на летящий снежок</span><span>Время: {timeLeft} с</span></p>
        </article>
      )}

      {trial?.phase === 'done' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">{trial.result.won ? 'РАУНД ВЫИГРАН' : 'РАУНД ОКОНЧЕН'}</span>
            <h2 tabIndex={-1}>{trial.result.won ? 'Снеговик отступает' : 'Попробуй ещё раз'}</h2>
            <p>{trial.result.reason}</p>
            <p className="winter-trial__score">Результат: {trial.result.score}</p>
          </div>
          {trial.result.won ? <button type="button" className="winter-trial__action" onClick={onWon}>Забрать награду</button> : <button type="button" className="winter-trial__action" onClick={onClose}>Понятно</button>}
        </article>
      )}
      {trial?.phase === 'completed' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">УЖЕ ПРОЙДЕНО</span>
            <h2 tabIndex={-1}>Попытка уже засчитана</h2>
            <p>Испытание пройдено, награда уже в коллекции.</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={onClose}>Закрыть</button>
        </article>
      )}
      {trial?.phase === 'cooldown' && (
        <article className="memory-file memory-v67 memory-interview winter-trial__result">
          <div className="memory-question">
            <span className="memory-kicker">ПЕРЕРЫВ</span>
            <h2 tabIndex={-1}>Снеговик отдыхает</h2>
            <p>{trial.availableAt > sNow
              ? `Новая попытка будет доступна через ${Math.ceil((trial.availableAt - sNow) / 60000)} мин.`
              : 'Перезарядка закончилась. Вернись на карту, чтобы начать новую попытку.'}</p>
          </div>
          <button type="button" className="winter-trial__action" onClick={onClose}>Вернуться на карту</button>
        </article>
      )}
    </div>
  );
}
