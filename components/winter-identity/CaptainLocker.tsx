'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DiceSoundSample } from '@/components/winter-cosmetics/DiceSoundSample';
import { isMuted } from '@/lib/audio';
import type { Pose } from '@/components/winter-cosmetics/ModelStage';
import { findLockerItem, type LockerItem } from './catalog';
import { lockerPoster } from './posters';
import { DressingNiche, useNicheStage } from './DressingNiche';
import styles from './captain-locker.module.css';
import { LOCKER_CATEGORIES, LOCKER_TIMING, LOCKER_STRIDE, lockerCategoryStrip, lockerRollPosition } from './locker-direction';

const ModelStage = dynamic(() => import('@/components/winter-cosmetics/ModelStage'), { ssr: false });
const EffectStage = dynamic(() => import('@/components/winter-cosmetics/EffectStage'), { ssr: false });
const POSES = [['studio', 'Под углом'], ['front', 'Спереди'], ['top', 'Сверху']] as const;

export type CaptainLockerProps = {
  /** A known ID already selected by the authoritative caller; a visual receipt only. */
  confirmedCosmeticId?: string;
  backHref?: string;
  /** In QA, label fake external approval as a demonstration. */
  localExample?: boolean;
  onSceneCue?: (event: CaptainLockerSceneCue) => void;
  autoStart?: boolean;
  onBack?: () => void;
  resultActions?: ReactNode;
  displayName?: string;
};

export function LockerPreview({ item, muted = false }: { item: LockerItem; muted?: boolean }) {
  const [pose, setPose] = useState<Pose>('studio');
  const [stamp, setStamp] = useState(0);
  const [signal, setSignal] = useState(0);
  const [moving, setMoving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const {phase, ready, error} = useNicheStage(`${item.id}:${attempt}`);
  return <>
    <div className={styles.viewport} data-locker-preview={phase}>
      <DressingNiche label={item.label} phase={phase} accent={item.ink} poster={lockerPoster(item.id)}
        retry={()=>setAttempt(n=>n+1)} onContextLost={error}>
        {item.kind === 'model'
          ? <ModelStage key={attempt} url={item.url} ink={item.ink} request={attempt} pose={pose} stamp={stamp} onReady={ready} onError={error} niche />
          : <EffectStage key={attempt} family={item.family} id={item.effect} auraCloseUp moving={moving} rareSignal={signal}
            onReady={ready} onError={error} niche />}
      </DressingNiche>
    </div>
    <div className={styles.previewTools} role="group" aria-label={item.kind === 'model' ? 'Ракурс' : 'Движение фишки'}>
      {item.kind === 'model' ? POSES.map(([value, name]) => <button key={value} type="button" aria-pressed={pose === value} disabled={phase !== 'ready'}
        onClick={() => { setPose(value); setStamp(n => n + 1); }}>{name}</button>) : <>
        <button type="button" aria-pressed={moving} disabled={phase !== 'ready'} onClick={() => setMoving(v => !v)}>{moving ? 'Остановить фишку' : 'Запустить фишку'}</button>
        {item.effect === 'christmas-thief' && <button type="button" disabled={phase !== 'ready'} onClick={() => setSignal(n => n + 1)}>Особый эффект</button>}
      </>}
      {item.kind === 'model' && item.dice && <DiceSoundSample entry={item.dice} muted={muted} />}
    </div>
  </>;
}

const phases = ['closed', 'approach', 'unlock', 'roulette', 'reveal', 'received'] as const;
type Phase = typeof phases[number];
export type CaptainLockerSceneCue = { id: Exclude<Phase, 'closed'>; atMs: number };
const STEP = [0, LOCKER_TIMING.approach, LOCKER_TIMING.unlocking, LOCKER_TIMING.roulette, LOCKER_TIMING.reveal];
const CATEGORIES = { tokens: ['Фишка','♜'], dice: ['Кубик','⚄'], trails: ['Трейл','≋'], auras: ['Аура','⊙'] } as const;
const LABEL = {
  closed: '', approach: 'Подходим к ячейке', unlock: 'Замок разблокирован',
  roulette: 'Награда на подходе', reveal: 'Капсула раскрывается', received: 'Награда раскрыта',
};

export function CaptainLocker({ confirmedCosmeticId, backHref = '/winter-master-qa', localExample = false, onSceneCue, autoStart, onBack, resultActions, displayName }: CaptainLockerProps) {
  const item = confirmedCosmeticId === 'christmas-thief' ? undefined : findLockerItem(confirmedCosmeticId);
  if (!item) return <p role="status">Подтверждённая награда недоступна.</p>;
  return <LockerScene key={item.id} item={displayName ? {...item,label:displayName} : item} backHref={backHref} localExample={localExample} onSceneCue={onSceneCue} autoStart={autoStart} onBack={onBack} resultActions={resultActions} />;
}

function LockerScene({ item, backHref, localExample, onSceneCue, autoStart, onBack, resultActions }: Required<Pick<CaptainLockerProps, 'backHref' | 'localExample'>> & Pick<CaptainLockerProps, 'onSceneCue' | 'autoStart' | 'onBack' | 'resultActions'> & { item: LockerItem }) {
  const [phase, setPhase] = useState<Phase>('closed');
  const current = useRef<Phase>('closed');
  const [take, setTake] = useState(0);
  const timers = useRef<number[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  const reel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const skipFocus = useRef<HTMLButtonElement>(null);
  const cue = useRef(onSceneCue);
  cue.current = onSceneCue;
  const strip = lockerCategoryStrip(item.family);
  const [category] = CATEGORIES[item.family];
  const running = phase !== 'closed' && phase !== 'received';
  const clear = useCallback((silent: boolean) => {
    timers.current.forEach(timer => window.clearTimeout(timer));
    timers.current = [];
    if (silent) audio.current?.pause();
  }, []);
  const stage = useCallback((next: Exclude<Phase, 'closed'>, atMs: number) => {
    current.current = next;
    setPhase(next);
    cue.current?.({ id: next, atMs });
  }, []);
  const skip = useCallback(() => {
    if (current.current === 'closed' || current.current === 'received') return;
    clear(true);
    stage('received', STEP.reduce((a,b) => a+b, 0));
  }, [clear, stage]);
  useEffect(() => {
    const hide = () => { if (document.hidden) skip(); };
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => { if (motion.matches) skip(); };
    const sound = audio.current;
    document.addEventListener('visibilitychange', hide);
    motion.addEventListener('change', onMotion);
    return () => {
      clear(false);
      sound?.pause();
      document.removeEventListener('visibilitychange', hide);
      motion.removeEventListener('change', onMotion);
    };
  }, [clear, skip]);
  useEffect(() => {
    if (phase === 'approach') skipFocus.current?.focus({ preventScroll: true });
    if (phase === 'received') heading.current?.focus({ preventScroll: true });
  }, [phase]);
  useEffect(() => {
    if (phase !== 'roulette') return;
    const node = reel.current;
    if (!node) return;
    const start = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / LOCKER_TIMING.roulette);
      node.style.setProperty('--reel-index', String(lockerRollPosition(t)));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [phase, take]);
  const start = () => {
    if (current.current !== 'closed' && current.current !== 'received') return;
    clear(true);
    setTake(t => t + 1);
    stage('approach', 0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { skip(); return; }
    let at = 0;
    timers.current = phases.slice(2).map((next, index) => {
      at += STEP[index + 1]!;
      const ms = at;
      return window.setTimeout(() => stage(next as Exclude<Phase, 'closed'>, ms), ms);
    });
    let muted = true;
    try { muted = isMuted(); } catch { /* Do not force audio if preference is unavailable. */ }
    if (!muted && audio.current) { audio.current.currentTime = 0; audio.current.volume = .27; void audio.current.play().catch(() => undefined); }
  };
  const begin = useRef(start);
  begin.current = start;
  useEffect(() => {
    if (!autoStart) return;
    const frame = requestAnimationFrame(() => { if (current.current === 'closed') begin.current(); });
    return () => cancelAnimationFrame(frame);
  }, [autoStart]);
  return <section lang="ru" className={styles.locker} data-captain-locker data-locker-phase={phase}
    data-locker-beat={running ? phase : undefined} aria-label="Шкафчик капитана"
    onKeyDown={event => { if (event.key === 'Escape' && running) { event.preventDefault(); event.stopPropagation(); skip(); } }}>
    <header className={styles.masthead}>
      {onBack ? <button className={styles.backAction} type="button" onClick={onBack}>‹ К наградам</button> : <a href={backHref}>‹ Назад</a>}<span>ФУТБОЛЬНЫЙ КЛУБ / ЗИМНЯЯ СТОЛИЦА</span>
      <span className={styles.fittingTag}>{localExample ? 'ЛОКАЛЬНЫЙ ПОКАЗ · БЕЗ ВЫДАЧИ' : 'ПОДТВЕРЖДЁННАЯ НАГРАДА'}</span>
    </header>
    <div className={styles.layout}>
      <div className={styles.cabinet} key={take}>
        <div className={styles.cabinetHeader} aria-hidden="true"><i /><span>ЛИЧНАЯ ЯЧЕЙКА</span><strong>10</strong><i /></div>
        <div className={styles.cabinetBody}>
          {phase === 'received' ? <LockerPreview key={item.id} item={item} /> : <>
            <div className={styles.lining}>
              <div aria-hidden="true" className={styles.recessWall} /><div aria-hidden="true" className={styles.sceneRiser} />
              {(phase === 'roulette' || phase === 'reveal') && <div className={styles.reel} data-locker-roulette aria-hidden="true">
                <div className={styles.reelWindow}>
                  <div className={styles.reelStrip} ref={reel} style={{'--reel-index': phase === 'reveal' ? LOCKER_STRIDE : 0} as CSSProperties}>
                    {strip.map((entry, i) => <div key={i} className={styles.reelCapsule} data-locker-category={entry}>
                      <i>{CATEGORIES[entry][1]}</i><span>{CATEGORIES[entry][0]}</span>
                    </div>)}
                  </div>
                </div>
              </div>}
            </div>
            <div className={styles.lightSweep} aria-hidden="true" />
            <div className={styles.door} aria-hidden="true">
              <div className={styles.doorPlate}><small>ФУТБОЛЬНЫЙ КЛУБ</small><span>10</span><small>КАПИТАН</small></div>
              <div className={styles.vents} /><div className={styles.latch}><i /></div>
            </div>
          </>}
        </div>
        <div className={styles.footplate}><span>РАЗДЕВАЛКА</span><span>{phase === 'received' ? 'ПЬЕДЕСТАЛ' : 'ЯЧЕЙКА № 10'}</span></div>
      </div>
      <div className={styles.details}>
        <p className={styles.kicker}>НАБОР ИНДИВИДУАЛЬНОСТИ</p>
        <h1>Шкафчик<br className={styles.titleBreak} /> капитана</h1>
        {phase === 'received' ? <>
          <aside className={styles.confirmed} data-locker-confirmed={item.id}>
            <strong>{localExample ? 'Подтверждённый результат демонстрации' : 'Предмет получен'} · {category}</strong>
            <h2 tabIndex={-1} ref={heading}>{item.label}</h2>
          </aside>
          <div className={styles.controls}>
            {resultActions ?? (!localExample ? <a className={styles.primary} href="/personalization">В персонализацию</a> : null)}
            {localExample && resultActions == null && <button type="button" onClick={start}>Повторить показ</button>}
          </div>
        </> : <>
          <p>Одна ячейка. Один предмет для твоей коллекции.</p>
          <div className={styles.controls}>
            {phase === 'closed' ? <button type="button" className={styles.primary} onClick={start}>Открыть шкафчик</button>
              : <button type="button" className={styles.primary} ref={skipFocus} onClick={skip}>Пропустить постановку</button>}
          </div>
          {running && <div className={styles.beatReadout}><span aria-hidden="true">{phases.slice(1).map(entry => <i key={entry} data-lit={phases.indexOf(entry) <= phases.indexOf(phase)} />)}</span><p role="status">{LABEL[phase]}</p></div>}
        </>}
      </div>
    </div>
    <audio ref={audio} preload="none" src="/sounds/winter-rewards/locker.ogg" />
  </section>;
}
