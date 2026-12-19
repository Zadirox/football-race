'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isMuted } from '@/lib/audio';
import { TACTICAL_ITEMS, type TacticalItem } from '@/lib/game/tactical-inventory';
import { winterTacticalArt } from '@/lib/game/winter-approved-art';
import type { ConfirmedWinterRewardReceipt } from '@/lib/game/winter-reward-receipt';
import { masterRewardGain } from './reward-assets';
import styles from './tactical-set-cinema.module.css';

const RoomModels = dynamic(() => import('./TacticalRoomModels'), { ssr: false });

const REVEAL_MS = 3860;
const RECEIPT_MS = 9740;
const ITEM_BETWEEN_MS = 1080;

const ItemModel = dynamic(() => import('@/components/map/TacticalItemPreview').then(m => m.TacticalItemPreview), {
  ssr: false,
  loading: () => <p role="status">Готовим витрину…</p>,
});

type TacticalSetView =
  | { source: 'local-preview'; items: readonly TacticalItem[] }
  | ConfirmedWinterRewardReceipt<'tactical'>;
type Phase = 'sealed' | 'unlock' | 'reveal' | 'receipt';

export function TacticalSetCinema({ view, onDone, autoStart = false }: { view: TacticalSetView; onDone?: () => void; autoStart?: boolean }) {
  const local = view.source === 'local-preview';
  const rows = local ? view.items.map(item => ({ item, count: null })) : view.items;
  const [phase, setPhase] = useState<Phase>('sealed');
  const [showcase, setShowcase] = useState(0);
  const [opened, setOpened] = useState(false);
  const [renderedModels, setRenderedModels] = useState(false);
  const [reduced, setReduced] = useState(false);
  const markModels = useCallback(() => setRenderedModels(true), []);
  const [inspected, setInspected] = useState<TacticalItem>();
  const current = useRef<Phase>('sealed');
  const timers = useRef<number[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  const inspectionFocus = useRef<HTMLHeadingElement>(null);
  const receiptFocus = useRef<HTMLHeadingElement>(null);
  const target = useRef<HTMLButtonElement | null>(null);
  const previousFocus = useRef<Element | null>(null);
  const ready = rows.length > 0;
  const exposed = phase === 'reveal' || phase === 'receipt';

  const update = useCallback((next: Phase) => {
    current.current = next;
    setPhase(next);
  }, []);
  const clear = useCallback((pause: boolean) => {
    timers.current.forEach(timer => window.clearTimeout(timer));
    timers.current = [];
    if (pause) audio.current?.pause();
  }, []);
  const showReceipt = useCallback((silent: boolean) => {
    clear(silent);
    update('receipt');
  }, [clear, update]);

  useEffect(() => {
    const player = audio.current;
    const onHide = () => {
      if (document.hidden && (current.current === 'unlock' || current.current === 'reveal')) showReceipt(true);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      clear(false);
      player?.pause();
    };
  }, [clear, showReceipt]);
  useEffect(() => {
    if (phase === 'receipt' && (document.activeElement === previousFocus.current ||
        document.activeElement === document.body)) receiptFocus.current?.focus({ preventScroll: true });
    if (phase === 'unlock') target.current?.focus({ preventScroll: true });
  }, [phase]);
  useEffect(() => { if (inspected) inspectionFocus.current?.focus({ preventScroll: true }); }, [inspected]);

  function start() {
    if (!ready || current.current === 'unlock' || current.current === 'reveal') return;
    clear(true);
    setInspected(undefined);
    setShowcase(0);
    setOpened(true);
    previousFocus.current = document.activeElement;
    const preferStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReduced(preferStill);
    if (preferStill) {
      showReceipt(false);
    } else {
      update('unlock');
      timers.current = [window.setTimeout(() => update('reveal'), REVEAL_MS),
        ...rows.slice(1).map((_, index) => window.setTimeout(() => setShowcase(index + 1), REVEAL_MS + 930 + (index + 1) * ITEM_BETWEEN_MS)),
        window.setTimeout(() => showReceipt(false), RECEIPT_MS)];
    }
    const player = audio.current;
    let muted = true;
    try { muted = isMuted(); } catch { /* Missing storage never blocks or forces playback. */ }
    if (player && !muted) {
      player.volume = masterRewardGain;
      player.currentTime = 0;
      void player.play().catch(() => undefined);
    }
  }

  const begin = useRef(start);
  begin.current = start;
  useEffect(() => {
    if (!autoStart || !ready) return;
    const frame = requestAnimationFrame(() => { if (current.current === 'sealed') begin.current(); });
    return () => cancelAnimationFrame(frame);
  }, [autoStart, ready]);

  return <section className={styles.set} aria-label="Получение Тактического набора" data-tactical-reward-phase={phase}
    data-tactical-reward-source={view.source} onKeyDown={event => {
      if (event.key === 'Escape' && (phase === 'unlock' || phase === 'reveal')) {
        event.preventDefault();
        showReceipt(true);
      }
    }}>
    <audio ref={audio} src="/sounds/winter-rewards/tactical.ogg" preload="none" />
    <header className={styles.header}>
      <p>ЭКИПИРОВОЧНАЯ · FOOTBALLRACE</p>
      <h2>Тактический набор</h2>
      <span>{local ? 'Локальный показ · без выдачи' : 'Подтверждённая награда'}</span>
    </header>
    {!ready ? <p role="status">Состав набора недоступен.</p> : <>
      <div className={styles.room} data-kit-open={exposed} aria-hidden="true">
        <div className={styles.wall} /><div className={styles.light} />
        <div className={styles.rafter}><i /><i /><i /><i /></div>
        <div className={styles.roomSignature}><small>ЗИМНЯЯ СТОЛИЦА</small><span>СЛУЖЕБНОЕ ПОМЕЩЕНИЕ · T01</span></div>
        <div className={styles.bench} />
        <div className={styles.heavyCase}>
          <div className={styles.base}>
            <span className={styles.caution} /><span className={styles.handle} />
            <span className={styles.bolt} /><span className={styles.bolt} />
          </div>
          <div className={styles.bed} />
          <div className={styles.lid}>
            <span className={styles.seam} /><span className={styles.lidMark}>FR</span>
            <div className={styles.plate}>
              <span>FOOTBALLRACE / СЛУЖБА МАТЧА</span><strong>ТАКТИКА</strong>
              <small>КОНТРОЛЬНАЯ ПЛОМБА · T01</small>
            </div>
            <span className={styles.latch} /><span className={styles.latch} />
          </div>
        </div>
        {opened && !inspected && <div className={styles.modelLayer} data-model-exposed={exposed} data-tactical-room-models={renderedModels ? 'ready' : 'loading'}>
          <RoomModels items={rows.map(row => row.item)} motion={!reduced && phase === 'reveal'} spotlight={phase === 'reveal' ? showcase : -1} onReady={markModels} />
        </div>}
        <div className={styles.scan} />
        <div className={styles.timecode}>
          <span>FR / ЭКИПИРОВОЧНАЯ</span>
          <span>{phase === 'sealed' ? 'ПЛОМБА НА МЕСТЕ' : phase === 'unlock' ? 'СНЯТИЕ ПЛОМБЫ' : phase === 'reveal' ? 'ПРЕДМЕТ ' + (showcase + 1) + ' / ' + rows.length : 'КОМПЛЕКТ ГОТОВ'}</span>
        </div>
      </div>
      {phase === 'reveal' && rows[showcase] && <p className={styles.itemCaption} key={showcase} data-tactical-feature={rows[showcase].item}><span>{String(showcase + 1).padStart(2, '0')} / {String(rows.length).padStart(2, '0')}</span> <strong>{TACTICAL_ITEMS[rows[showcase].item].label}</strong></p>}
      {phase === 'receipt' && !renderedModels && !inspected && <p className={styles.previewStatus}>3D-показ недоступен или ещё загружается. Состав набора указан ниже.</p>}
      {phase === 'receipt' && <ul className={styles.tray} aria-label={local ? 'Предметы для просмотра' : 'Подтверждённый состав'}>
        {rows.map(({ item, count }, index) => <li key={item} data-reward-item={item}>
          <button type="button" aria-pressed={inspected === item} onClick={(event) => {
            target.current = event.currentTarget;
            setRenderedModels(false);
            setInspected(item);
          }}>
            <span className={styles.slot}>T{String(index + 1).padStart(2, '0')}</span>
            <img src={winterTacticalArt(item)} alt="" width={58} height={58} decoding="async" />
            <span><strong>{TACTICAL_ITEMS[item].label}</strong>{count != null && <small>×{count}</small>}</span>
          </button>
        </li>)}
      </ul>}
      {(phase === 'sealed' || phase === 'unlock' || phase === 'reveal') && <div className={styles.actions}>
        {phase === 'sealed' ? <>
          <button type="button" className={styles.primary} onClick={start}>Открыть набор</button>
          {onDone && <button type="button" onClick={onDone}>Закрыть</button>}
        </> : <button type="button" ref={target} onClick={() => showReceipt(true)}>Пропустить вступление</button>}
      </div>}
      {phase === 'receipt' && <footer className={styles.receipt} data-tactical-reward-receipt>
        <div role="status">
          <h3 ref={receiptFocus} tabIndex={-1}>{local ? 'Просмотр набора' : 'Состав награды'}</h3>
          <p>{local ? 'Образцы предметов. Ничего не добавлено в инвентарь.' : 'Список получен от игры. Повторный просмотр не изменит инвентарь.'}</p>
        </div>
        <div className={styles.actions}>
          <button type="button" onClick={start}>Повторить показ</button>
          {onDone && <button type="button" className={styles.primary} onClick={onDone}>Готово</button>}
        </div>
      </footer>}
      {inspected && exposed && <div className={styles.inspect}>
        <header><h3 ref={inspectionFocus} tabIndex={-1}>{TACTICAL_ITEMS[inspected].label}</h3>
          <button type="button" onClick={() => {
            setInspected(undefined);
            target.current?.focus({ preventScroll: true });
          }}>Закрыть предмет</button></header>
        <ItemModel item={inspected} />
      </div>}
    </>}
  </section>;
}
