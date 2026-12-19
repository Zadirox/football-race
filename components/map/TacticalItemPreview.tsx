'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { winterTacticalArt } from '@/lib/game/winter-approved-art';
import type { TacticalItem } from '@/lib/game/tactical-inventory';
import type Studio from '@/components/winter-cosmetics/ModelStage';
import type { Pose } from '@/components/winter-cosmetics/ModelStage';
import { createTacticalModelCache, tacticalModelUrl } from './tactical-model-cache';
import styles from './tactical-inventory.module.css';

const INK: Record<TacticalItem, string> = { shield: '#8ac8f3', 'second-chance': '#ecc58c', cleanse: '#9fddc2', trip: '#cda8f6' };
const POSES = [['studio', 'Витрина'], ['front', 'Спереди'], ['top', 'Сверху']] as const;
const LOAD_NOTICE_MS = 1400;
const LOAD_DEADLINE_MS = 12000;
export type TacticalModelCache = ReturnType<typeof createTacticalModelCache>;
type Ticket = Readonly<{ item: TacticalItem; revision: number }>;
type Result = Readonly<{ ticket: Ticket; status: 'ready' | 'error' }>;

export function TacticalItemPreview({ item, modelCache: sharedCache }: { item: TacticalItem; modelCache?: TacticalModelCache }) {
  // The inventory shares bytes with pointer/focus intent; incidental preview
  // consumers (such as the reward result) get a private cache.
  const [privateCache] = useState(createTacticalModelCache);
  const modelCache = sharedCache ?? privateCache;
  useEffect(() => () => privateCache.clear(), [privateCache]);
  const [revision, setRevision] = useState(0);
  const [studio, setStudio] = useState<typeof Studio>();
  const [result, setResult] = useState<Result>();
  const [slowTicket, setSlowTicket] = useState<Ticket>();
  const [view, setView] = useState<{ ticket: Ticket; pose: Pose; stamp: number }>();
  const ticket = useMemo(() => ({ item, revision }), [item, revision]);
  const active = useRef<Ticket | null>(null);
  const [posterFailed, setPosterFailed] = useState<Ticket>();
  useLayoutEffect(() => {
    active.current = ticket;
    return () => { if (active.current === ticket) active.current = null; };
  }, [ticket]);
  const status = result?.ticket === ticket ? result.status : 'loading';
  const finish = useCallback((state: Result['status']) => {
    if (active.current === ticket) setResult({ ticket, status: state });
  }, [ticket]);
  const onReady = useCallback(() => finish('ready'), [finish]);
  const onError = useCallback(() => finish('error'), [finish]);
  useEffect(() => {
    if (studio || status !== 'loading') return;
    let live = true;
    void import('@/components/winter-cosmetics/ModelStage').then(
      module => { if (live) setStudio(() => module.default); },
      () => { if (live) onError(); },
    );
    return () => { live = false; };
  }, [studio, status, onError]);
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = window.setTimeout(() => setSlowTicket(ticket), LOAD_NOTICE_MS);
    const deadline = window.setTimeout(onError, LOAD_DEADLINE_MS);
    return () => { window.clearTimeout(timer); window.clearTimeout(deadline); };
  }, [ticket, status, onError]);
  const ModelStage = studio;
  const pose = view?.ticket === ticket ? view.pose : 'studio';
  const stamp = view?.ticket === ticket ? view.stamp : 0;
  const retry = () => {
    modelCache.invalidate(tacticalModelUrl(item));
    setRevision(number => number + 1);
  };
  return <div className={styles.preview} data-tactical-model-status={status} data-tactical-preview-item={item}
    style={{'--preview-ink': INK[item]} as React.CSSProperties}>
    <img key={item} className={posterFailed === ticket ? styles.iconFallback : styles.cutout}
      src={posterFailed === ticket ? winterTacticalArt(item) : `/art/reward/tactical-niche/${item}.webp`}
      alt="" aria-hidden="true" draggable={false} onError={() => { if (active.current === ticket) setPosterFailed(ticket); }} />
    <div className={styles.canvasSeat} aria-hidden="true">
      {ModelStage && status!=='error' && <ModelStage key={revision} url={tacticalModelUrl(item)} ink={INK[item]} request={revision}
        pose={pose} stamp={stamp} onReady={onReady} onError={onError} trophyFinish={false} niche
        waitForPaint loadModelBytes={modelCache.read} />}
    </div>
    <div className={styles.previewMessage} role="status">
      {status === 'error' ? <><span>3D-модель недоступна</span><button type="button" onClick={retry}>Повторить</button></> :
       status === 'loading' && slowTicket === ticket ? <span>Модель ещё готовится</span> : null}
    </div>
    <div role="group" aria-label="Ракурс" className={styles.lenses}>
      {POSES.map(([lens, label]) => <button key={lens} type="button" aria-pressed={pose === lens} disabled={status !== 'ready'}
        onClick={() => setView({ticket, pose: lens, stamp: stamp + 1})}>{label}</button>)}
    </div>
  </div>;
}
