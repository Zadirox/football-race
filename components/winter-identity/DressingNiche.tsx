'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import styles from './dressing-niche.module.css';

export type NichePhase = 'loading' | 'ready' | 'error';

export function useNicheStage(ticket: string) {
  const [status, set] = useState<{ticket:string; phase:Exclude<NichePhase,'loading'>}>();
  const [observed, setObserved] = useState(ticket);
  if (observed !== ticket) {
    setObserved(ticket);
    set(undefined);
  }
  const frames = useRef<number[]>([]);
  const live = useRef<string | null>(null);
  const phase: NichePhase = observed === ticket && status?.ticket === ticket ? status.phase : 'loading';
  const cancel = useCallback(() => {
    frames.current.forEach(cancelAnimationFrame);
    frames.current = [];
  }, []);
  const error = useCallback(() => {
    if (live.current !== ticket) return;
    cancel();
    set({ticket, phase:'error'});
  }, [ticket, cancel]);
  const ready = useCallback(() => {
    if (live.current !== ticket || frames.current.length) return;
    // R3F loaders signal before invalidation. Retain the poster/current layer
    // through the next drawable frame, not just until bytes have parsed.
    const a = requestAnimationFrame(() => {
      const b = requestAnimationFrame(() => {
        frames.current = [];
        if (live.current === ticket) set(old => old?.ticket === ticket && old.phase === 'error' ? old : {ticket,phase:'ready'});
      });
      frames.current = [b];
    });
    frames.current = [a];
  }, [ticket]);
  useEffect(() => {
    live.current = ticket;
    return () => { live.current = null; cancel(); };
  }, [ticket, cancel]);
  useEffect(() => {
    if (phase !== 'loading') return;
    const timer = window.setTimeout(error, 12_000);
    return () => window.clearTimeout(timer);
  }, [phase, error]);
  return {phase, ready, error};
}

export function DressingNiche({label, accent, phase, poster, retry, onFallback, onContextLost, tag, children}: {
  label:string; accent?:string; phase:NichePhase; poster?:string; retry?:()=>void;
  onFallback?:()=>void; onContextLost?:()=>void; tag?:string; children?:ReactNode;
}) {
  const [posterStatus,setPosterStatus] = useState<'waiting'|'loaded'|'error'>('waiting');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    const lost = () => onContextLost?.();
    node?.addEventListener('webglcontextlost',lost,true);
    return () => node?.removeEventListener('webglcontextlost',lost,true);
  }, [onContextLost]);
  useEffect(() => {
    if (phase === 'error' && (!poster || posterStatus !== 'waiting')) onFallback?.();
  }, [phase,poster,posterStatus,onFallback]);
  // Fail closed on a stalled poster request as well: use the same named alcove
  // with no misleading image if both the model and its photograph are absent.
  useEffect(() => {
    if (phase !== 'error' || !poster || posterStatus !== 'waiting') return;
    const timer = window.setTimeout(() => setPosterStatus('error'),3500);
    return () => window.clearTimeout(timer);
  }, [phase,poster,posterStatus]);
  return <div ref={root} className={styles.niche} role="group" aria-label={`Примерка: ${label}`}
    data-dressing-niche={phase} style={{'--niche-accent':accent} as CSSProperties}>
    <div className={styles.depth} aria-hidden="true"><i/><b/><span/></div>
    {tag && <span className={styles.tag}>{tag}</span>}
    {phase !== 'error' && <div className={styles.renderer} data-drawable={phase === 'ready'}>{children}</div>}
    {phase !== 'ready' && <div className={styles.fallback}>
      {poster && posterStatus !== 'error' && <img alt="" src={poster} decoding="async" draggable={false}
        onLoad={()=>setPosterStatus('loaded')} onError={()=>setPosterStatus('error')}/>}
      {(!poster || posterStatus === 'error') && <span className={styles.placeholder} aria-hidden="true">FR</span>}
      <div className={styles.caption}>
        <p role="status">{phase === 'loading' ? 'Готовим примерочную…' : posterStatus === 'loaded' ? '3D недоступно · изображение предмета' : 'Предпросмотр недоступен'}</p>
        {phase === 'error' && retry && <button type="button" onClick={retry}>Повторить загрузку</button>}
      </div>
    </div>}
  </div>;
}
