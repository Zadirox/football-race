'use client';

/* eslint-disable @next/next/no-img-element -- Cinematic layers are explicitly preloaded and transform together. */

import { useEffect, useRef, useState } from 'react';
import { winterDivisionArt } from '@/lib/game/winter-approved-art';
import { createWinterImmersionAudio } from '@/lib/winter-capital/immersion-audio';
import {
  WINTER_ARRIVAL_ART_WAIT_MS,
  WINTER_ARRIVAL_MS,
  WINTER_ARRIVAL_REDUCED_MS,
  WINTER_ARRIVAL_SHOTS,
  paintWinterArrival,
  winterArrivalBeat,
  type WinterArrivalBeat,
  type WinterArrivalEnd,
} from './arrival-direction';
import styles from './arrival-scene.module.css';

type ArrivalProps = {
  /** Mount a fresh scene only once the destination map is mounted and game is idle. */
  onEnd: (reason: WinterArrivalEnd) => void;
};

const crest = winterDivisionArt('professional');
const dust = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 181 + 67) % 1200,
  y: (i * 109 + 91) % 690,
  radius: 0.48 + ((i * 13 + 19) % 29) / 18,
  opacity: 0.26 + ((i * 53 + 47) % 19) / 30,
}));

/** Do not block returning to the board on a cold network or damaged image. */
function waitForShot(url: string) {
  const texture = new Image();
  texture.src = url;
  return texture.decode().then(() => true, () => false);
}

export function ArrivalScene({ onEnd }: ArrivalProps) {
  const stage = useRef<HTMLDialogElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const quit = useRef<(reason: WinterArrivalEnd) => void>(() => {});
  const end = useRef(onEnd);
  end.current = onEnd;
  const [beat, setBeat] = useState<WinterArrivalBeat>('anticipation');
  const [renderShots, setRenderShots] = useState(false);

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const previouslyFocused = document.activeElement;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    skip.current?.focus();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? WINTER_ARRIVAL_REDUCED_MS : WINTER_ARRIVAL_MS;
    let active = true;
    let started = false;
    let frame = 0;
    let preloadTimer: number | undefined;
    let elapsed = 0;
    let last: number | undefined;
    let currentBeat: WinterArrivalBeat = 'anticipation';
    const audio = createWinterImmersionAudio();
    node.dataset.motion = reduced ? 'reduced' : 'full';

    function stop() {
      if (!active) return false;
      active = false;
      window.clearTimeout(preloadTimer);
      window.cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', visibility);
      audio.dispose();
      if (typeof node?.close === 'function' && node.open) node.close();
      else node?.removeAttribute('open');
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
      return true;
    }

    quit.current = (reason) => {
      if (stop()) end.current(reason);
    };

    function cue(nextBeat: WinterArrivalBeat) {
      if (reduced) return;
      if (nextBeat === 'arrival') {
        audio.cue('arrival-bells');
      } else if (nextBeat === 'district') {
        audio.stopLoop('winter-bed');
        audio.loop('city-night');
      } else if (nextBeat === 'title') {
        audio.cue('chapter-bell');
      } else if (nextBeat === 'handoff') {
        audio.stopLoop('city-night');
      }
    }

    function visibility() {
      last = undefined;
      if (!started || reduced) return;
      if (document.hidden) {
        audio.stopLoop('winter-bed');
        audio.stopLoop('city-night');
      } else if (currentBeat === 'arrival' || currentBeat === 'anticipation') {
        audio.loop('winter-bed');
      } else if (currentBeat === 'district' || currentBeat === 'title') {
        audio.loop('city-night');
      }
    }

    function draw(now: number) {
      if (!active || !node) return;
      if (!document.hidden) {
        // Cap a stalled render rather than allowing all of the beats to catch up at once.
        if (last !== undefined) elapsed += Math.min(Math.max(0, now - last), 110);
        last = now;
        const nextBeat = reduced ? 'title' : winterArrivalBeat(elapsed);
        if (nextBeat !== currentBeat) {
          currentBeat = nextBeat;
          setBeat(nextBeat);
          cue(nextBeat);
        }
        const shot = paintWinterArrival(elapsed, reduced);
        for (const [key, value] of Object.entries(shot)) {
          node.style.setProperty(`--arrival-${key}`, value.toFixed(5));
        }
        if (elapsed >= duration) {
          quit.current(reduced ? 'reduced-motion' : 'completed');
          return;
        }
      } else {
        last = undefined;
      }
      frame = window.requestAnimationFrame(draw);
    }

    function start() {
      if (!active || started) return;
      started = true;
      window.clearTimeout(preloadTimer);
      if (!reduced && !document.hidden) audio.loop('winter-bed');
      frame = window.requestAnimationFrame(draw);
    }

    document.addEventListener('visibilitychange', visibility);
    if (reduced) start();
    else {
      setRenderShots(true);
      preloadTimer = window.setTimeout(() => quit.current('art-unavailable'), WINTER_ARRIVAL_ART_WAIT_MS);
      void Promise.all(Object.values(WINTER_ARRIVAL_SHOTS).map(waitForShot)).then((ready) => {
        if (ready.every(Boolean)) start();
        else quit.current('art-unavailable');
      });
    }
    return () => { stop(); };
  }, []);

  return (
    <dialog
      className={styles.scene}
      ref={stage}
      data-arrival-scene=""
      data-beat={beat}
      aria-label="Первое посещение: Зимняя столица"
      onCancel={(event) => {
        event.preventDefault();
        quit.current('skipped');
      }}
    >
      <div className={styles.backdrop} aria-hidden="true" />
      {renderShots && <div className={styles.images} aria-hidden="true">
        <div className={styles.bridge}>
          <img alt="" src={WINTER_ARRIVAL_SHOTS.bridge} decoding="async" draggable={false} />
          <div className={styles.bridgeLight} />
        </div>
        <div className={styles.street}>
          <img alt="" src={WINTER_ARRIVAL_SHOTS.street} decoding="async" draggable={false} />
          <div className={styles.streetLight} />
        </div>
        <div className={styles.chart} />
        <div className={styles.mist} />
        <svg className={styles.farSnow} aria-hidden="true" viewBox="0 0 1200 690" preserveAspectRatio="xMidYMid slice">
          {dust.slice(0, 27).map(({ x, y, radius, opacity }) => (
            <circle key={x} cx={x} cy={y} r={radius * 0.65} opacity={opacity * 0.55} />
          ))}
        </svg>
        <svg className={styles.nearSnow} aria-hidden="true" viewBox="0 0 1200 690" preserveAspectRatio="xMidYMid slice">
          {dust.slice(27).map(({ x, y, radius, opacity }) => (
            <circle key={x} cx={x} cy={y} r={radius * 1.37} opacity={opacity * 0.66} />
          ))}
        </svg>
        <div className={styles.lens} />
      </div>}

      <div className={styles.title}>
        <img alt="" src={crest} className={styles.crest} width={110} height={110} />
        <div className={styles.chapter}><span />Глава II<span /></div>
        <h1>Зимняя столица</h1>
        <span className={styles.titleRule} aria-hidden="true" />
      </div>
      <div className={styles.filmEdge} aria-hidden="true" />
      <button ref={skip} type="button" className={styles.skip} onClick={() => quit.current('skipped')}>
        Пропустить <span aria-hidden="true">››</span>
      </button>
    </dialog>
  );
}
