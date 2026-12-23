'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { durations, energyAssets, freshAfterMount, labelFor, strongestEnergy, observeEnergyEvents, claimEnergyIds, type EliteEnergyEvent, type EliteEnergyLevel } from './elite-energy-policy';
import styles from './bonus-effects.module.css';

export type { EliteEnergyEvent, EliteEnergyLevel } from './elite-energy-policy';

type Props = {
  events: EliteEnergyEvent[];
  /** Local QA route only; never inferred from event key or query string. */
  demoMode?: boolean;
  demoControls?: boolean;
};

const key = 'fr:b8:elite-energy:seen:v2';
const lockName = 'footballrace:elite-energy:claim';
const prioritySelector = '[data-pack-opening="true"],[data-testid="resident-dialogue"],[data-testid="trial-overlay"][open],dialog[open],[role="dialog"][aria-modal="true"],[data-christmas-cinema="true"]';

function priorityActive(): boolean {
  return document.hidden || Boolean(document.querySelector(prioritySelector));
}

/** Claims are serialized across tabs where the Web Locks API is supported.
 * No writable storage / no cross-tab locking => no automatic VFX. */
async function claimEvents(events: EliteEnergyEvent[]): Promise<EliteEnergyEvent[]> {
  if (!navigator.locks || !events.length) return [];
  try {
    return await navigator.locks.request(lockName, () => {
      const { fresh, next } = claimEnergyIds(localStorage.getItem(key), events);
      localStorage.setItem(key, next);
      return fresh;
    });
  } catch { return []; }
}

function lightweight(): boolean {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return window.matchMedia('(max-width: 700px)').matches || net?.saveData === true;
}

type Active = { event: EliteEnergyEvent; low: boolean; reduced: boolean };

const rankText: Record<EliteEnergyLevel, string> = { x1: 'Успешное выступление', x1_5: 'Сильное выступление', x2: 'Выдающееся выступление' };

export function EliteEnergyOverlay({ events, demoMode = false, demoControls = false }: Props) {
  const [active, setActive] = useState<Active | null>(null);
  const known = useRef<Set<string> | null>(null);
  const enteredAt = useRef(0);
  const pendingRef = useRef<EliteEnergyEvent[]>([]);
  const pendingTimer = useRef<number | null>(null);
  const activeRef = useRef<Active | null>(null);
  const alive = useRef(false);

  function finish() { activeRef.current = null; setActive(null); }

  function schedule(fresh: EliteEnergyEvent[]) {
    if (!fresh.length || priorityActive()) return;
    pendingRef.current.push(...fresh);
    if (pendingTimer.current !== null) return;
    pendingTimer.current = window.setTimeout(() => {
      pendingTimer.current = null;
      const best = strongestEnergy(pendingRef.current);
      pendingRef.current = [];
      if (!alive.current || !best || priorityActive()) return;
      // Coalesce a burst into one accent; never postpone other rewards until
      // after a dialog or a tab transition.
      if (activeRef.current) {
        const strongest = strongestEnergy([activeRef.current.event, best]);
        if (strongest !== best) return;
      }
      const next = { event: best, low: lightweight(), reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
      activeRef.current = next;
      setActive(next);
    }, 45);
  }

  useEffect(() => {
    alive.current = true;
    const stopIfPriority = () => {
      if (!priorityActive()) return;
      if (pendingTimer.current !== null) window.clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
      pendingRef.current = [];
      if (activeRef.current) finish();
    };
    document.addEventListener('visibilitychange', stopIfPriority);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', stopIfPriority);
      if (pendingTimer.current !== null) window.clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
      pendingRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const stopIfPriority = () => { if (priorityActive()) finish(); };
    stopIfPriority();
    // Only monitor the short active effect, never poll the otherwise idle UI.
    const observer = new MutationObserver(stopIfPriority);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'data-pack-opening', 'data-christmas-cinema', 'data-testid'] });
    return () => observer.disconnect();
  }, [active]);

  useEffect(() => {
    const observation = observeEnergyEvents(known.current, events);
    known.current = observation.known;
    if (observation.baseline) {
      // The first observation on *each* entry (including F5 or navigation) is
      // historical. A persisted 'initialized' boolean is never enough.
      enteredAt.current = Date.now();
      if (!demoMode) void claimEvents(observation.valid);
      return;
    }
    const now = Date.now();
    const added = observation.fresh;
    if (!added.length) return;
    if (demoMode) {
      schedule(added);
      return;
    }
    // Claim even suppressed/historical events so they cannot replay after another
    // refresh. Only the newly issued IDs inside this mounted route may animate.
    const allowedAtReceipt = !priorityActive();
    void claimEvents(added).then((claimed) => {
      if (!alive.current || !allowedAtReceipt) return;
      schedule(claimed.filter((event) => freshAfterMount(event, enteredAt.current, now) && freshAfterMount(event, enteredAt.current, Date.now())));
    });
  // Callbacks work on refs, no changing state dependencies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, demoMode]);

  function enqueueDemo(level: EliteEnergyLevel) {
    schedule([{ key: 'preview:' + level + ':' + Date.now(), level, label: 'Демонстрация' }]);
  }

  return <>
    {active && <EnergyPresentation key={active.event.key} active={active} onFinish={finish} />}
    {demoControls && demoMode && <div style={{ position:'fixed', right:12,bottom:12,zIndex:1300,padding:12,background:'#071019', color:'#fff' }}>
      <span>Демо: </span>
      {(['x1','x1_5','x2'] as const).map((level) => <button key={level} type="button" onClick={() => enqueueDemo(level)}>{labelFor(level)}</button>)}
    </div>}
  </>;
}

function EnergyPresentation({ active, onFinish }: { active: Active; onFinish: () => void }) {
  const { event, low, reduced } = active;
  const assets = energyAssets(event.level, low);
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef(onFinish);
  closeRef.current = onFinish;
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    let cancelled = false;
    let timer = 0;
    let firstTimeout = 0;
    let frameId = 0;
    let didPresent = false;
    let attempt = 0;
    let fallback = false;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      video?.pause();
      closeRef.current();
    };
    const staticFallback = () => {
      if (cancelled || fallback) return;
      fallback = true;
      // Avoid any later start or decode. Leave the live text + approved still
      // readable for the short fallback interval.
      window.clearTimeout(firstTimeout);
      window.clearTimeout(timer);
      if (video) {
        didPresent = true;
        if (frameId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameId);
        video.pause();
        video.removeEventListener('playing', playing);
        video.removeEventListener('error', onError);
        video.removeAttribute('src');
        video.load();
      }
      setMoving(false);
      timer = window.setTimeout(stop, 900);
    };
    const onReduced = () => { if (mediaQuery.matches) staticFallback(); };
    const presented = () => {
      if (cancelled || didPresent) return;
      didPresent = true;
      window.clearTimeout(firstTimeout);
      setMoving(true);
    };
    const playing = () => {
      if (!video) return;
      if (video.requestVideoFrameCallback) frameId = video.requestVideoFrameCallback(presented);
      else presented();
    };
    let primary = '';
    let secondary = '';
    const playSource = (src: string) => {
      if (!video || cancelled || fallback) return;
      const generation = ++attempt;
      video.src = src;
      void video.play().catch(() => { if (!cancelled && !fallback && generation === attempt) onError(); });
    };
    const onError = () => {
      if (cancelled || fallback || !video) return;
      if (!didPresent && attempt === 1) playSource(secondary);
      else staticFallback();
    };
    if (reduced || !video || mediaQuery.matches) {
      timer = window.setTimeout(stop, 1200);
    } else {
      const mp4 = Boolean(video.canPlayType('video/mp4; codecs="avc1.4D401F"'));
      primary = mp4 ? assets.mp4 : assets.webm;
      secondary = mp4 ? assets.webm : assets.mp4;
      video.muted = true;
      video.addEventListener('playing', playing);
      video.addEventListener('ended', stop);
      video.addEventListener('error', onError);
      mediaQuery.addEventListener('change', onReduced);
      firstTimeout = window.setTimeout(() => { if (!didPresent) staticFallback(); }, 750);
      timer = window.setTimeout(stop, durations[event.level] + 1050);
      playSource(primary);
    }
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(firstTimeout);
      mediaQuery.removeEventListener('change', onReduced);
      if (video) {
        if (frameId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameId);
        video.removeEventListener('playing', playing);
        video.removeEventListener('ended', stop);
        video.removeEventListener('error', onError);
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [assets.mp4, assets.webm, event.level, reduced]);

  const number = labelFor(event.level).substring(1);
  const animationDuration = event.level === 'x2' ? 440 : event.level === 'x1_5' ? 270 : 180;
  return createPortal(
    <div className={styles.energyLayer} aria-live="polite" role="status" aria-label={'Выступление подтверждено: множитель ' + labelFor(event.level)}>
      <div className={styles.energy} data-testid="art9-elite-energy" data-level={event.level} data-quality={low ? 'low' : 'high'}
        data-moving={String(moving)} style={{ '--duration': animationDuration + 'ms' } as CSSProperties}>
        <img className={styles.energyMedia} src={assets.still} alt="" draggable={false} />
        {!reduced && <video ref={videoRef} className={styles.energyMedia} data-presented={String(moving)} muted playsInline preload="none" aria-hidden="true" />}
        <div className={styles.energyWords}>
          <div className={styles.energyKicker}>Выступление подтверждено</div>
          <strong className={styles.energyDigit}><small>×</small>{number}</strong>
          <div className={styles.energyRank}>{rankText[event.level]}</div>
        </div>
        {event.label && <span className={styles.energyName}>{event.label}</span>}
        <span className={styles.energyBrand}>ELITE ENERGY</span>
      </div>
    </div>, document.body);
}
