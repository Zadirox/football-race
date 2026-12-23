'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './bonus-effects.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Repeat entrances use just the approved still: no video request, <0.7s. */
  short?: boolean;
};

const root = '/assets/art5/cinematic';
const poster = root + '/art51-bonus-intro-poster.webp';

function pickSource() {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (net?.saveData || window.innerWidth < 700) return root + '/art51-bonus-intro-480.mp4';
  if (window.innerWidth < 1600) return root + '/art51-bonus-intro-720.mp4';
  return root + '/art51-bonus-intro-1080.mp4';
}

export function BonusCinematic({ open, onClose, title = 'Аналитический центр', short = false }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [presenting, setPresenting] = useState(false);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const d = dialogRef.current;
    const v = videoRef.current;
    if (!d || !v || !open) return;
    let active = true;
    let frame = false;
    let firstTimeout = 0;
    let hardTimeout = 0;
    let frameCallback = 0;
    const focusBefore = document.activeElement;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const staticOnly = short || motion.matches;
    const close = () => {
      if (!active) return;
      active = false;
      v.pause();
      if (d.open) d.close();
      closeRef.current();
    };
    const seenFrame = () => {
      if (!active || frame) return;
      frame = true;
      window.clearTimeout(firstTimeout);
      setPresenting(true);
    };
    const onPlaying = () => {
      if (v.requestVideoFrameCallback) frameCallback = v.requestVideoFrameCallback(seenFrame);
      else seenFrame();
    };
    const onHidden = () => { if (document.hidden) close(); };
    const onReduce = () => { if (motion.matches) close(); };
    if (document.hidden) { close(); return; }
    try { if (!d.open) d.showModal(); }
    catch { close(); return; }
    d.dataset.short = String(staticOnly);
    document.addEventListener('visibilitychange', onHidden);
    motion.addEventListener('change', onReduce);
    setPresenting(false);
    setMoving(!staticOnly);
    if (staticOnly) {
      // The still is the approved final frame; repeat is an unobtrusive panel dissolve.
      hardTimeout = window.setTimeout(close, motion.matches ? 220 : 440);
    } else {
      v.muted = true; // ART-5.1 audio was not approved for integration.
      v.addEventListener('playing', onPlaying);
      v.addEventListener('ended', close);
      v.addEventListener('error', close);
      v.src = pickSource();
      // No late starts: keep the approved poster, then pass straight to analytics.
      firstTimeout = window.setTimeout(() => { if (!frame) close(); }, 1250);
      hardTimeout = window.setTimeout(close, 3800);
      void v.play().catch(() => { if (active) close(); });
    }
    return () => {
      active = false;
      window.clearTimeout(firstTimeout);
      window.clearTimeout(hardTimeout);
      if (frameCallback && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(frameCallback);
      document.removeEventListener('visibilitychange', onHidden);
      motion.removeEventListener('change', onReduce);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('ended', close);
      v.removeEventListener('error', close);
      v.pause();
      v.removeAttribute('src');
      v.load();
      if (d.open) d.close();
      // Native dialog restores focus, and this covers close on route unmount.
      if (focusBefore instanceof HTMLElement && focusBefore.isConnected && document.activeElement === document.body) focusBefore.focus({ preventScroll: true });
    };
  }, [open, short]);

  function requestClose() {
    // Stop immediately even before the parent commits the new state.
    videoRef.current?.pause();
    if (dialogRef.current?.open) dialogRef.current.close();
    closeRef.current();
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.cinematic}
      data-testid="art9-bonus-cinematic"
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); requestClose(); }}
    >
      <div className={styles.cinemaStage}>
        <img className={styles.cinemaMedia} src={open ? poster : undefined} alt="" draggable={false} />
        <video ref={videoRef} className={styles.cinemaMedia} data-presented={String(moving && presenting)} muted playsInline preload="none" aria-hidden="true" />
        <div className={styles.cinemaWords}>
          <div>FootballRace</div>
          <strong>Аналитический центр</strong>
        </div>
      </div>
      <button type="button" className={styles.cinemaSkip} autoFocus onClick={requestClose}>
        Пропустить <small>Esc</small>
      </button>
    </dialog>
  );
}
