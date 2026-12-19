'use client';

import { acquireRewardCinematicAudio, isMuted, isRewardCinematicActive } from '@/lib/audio';
import { DICE_SIDES, DICE_TIER_LABEL, type DiceTier } from '@/lib/game/dice';
import type { PromotionOfferView } from '@/lib/types';
import styles from './racer-reward.module.css';
import { racerSculpture } from './RacerDiceSculpture';

const RACER_TRACK_GAIN = 10 ** (-4 / 20);
const START_BEAT_MS = 2250;
const DICE_BEAT_MS = 3600;
const PARK_BEAT_MS = 6800;

export function listRacerDice(offer: Pick<PromotionOfferView, 'dice'>) {
  return (Object.keys(DICE_SIDES) as DiceTier[]).flatMap((tier) => {
    const count = offer.dice[tier] ?? 0;
    return count > 0 ? [{ tier, count }] : [];
  });
}

/** Standalone DOM lifecycle survives Next's immediate invalidation of the claimed offer. */
export function showRacerRewardScene(dice: ReturnType<typeof listRacerDice>, output?: {
  context: AudioContext;
  destination: GainNode;
} | null, view?: { localExample?: boolean; onDone?: () => void; returnFocus?: HTMLElement | null }) {
  if (!dice.length || isRewardCinematicActive()) return;
  const dialog = document.createElement('dialog');
  dialog.className = styles.scene!;
  dialog.setAttribute('aria-label', view?.localExample ? 'Локальная сцена набора гонщика' : 'Набор гонщика получен');

  const intro = document.createElement('div');
  intro.className = styles.intro!;
  const track = document.createElement('div');
  track.className = styles.track!;
  track.setAttribute('aria-hidden', 'true');
  const grid = document.createElement('i');
  grid.className = styles.grid!;
  const speed = document.createElement('i');
  speed.className = styles.speed!;
  track.append(grid, speed);
  const gantry = document.createElement('div');
  gantry.className = styles.gantry!;
  gantry.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 5; i++) gantry.append(document.createElement('i'));
  const signal = document.createElement('p');
  signal.className = styles.signal!;
  signal.textContent = 'НА СТАРТ';
  signal.setAttribute('aria-hidden', 'true');
  const title = document.createElement('p');
  title.className = styles.trackTitle!;
  title.textContent = 'СТАРТОВАЯ РЕШЁТКА · FOOTBALLRACE';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = styles.skip!;
  skip.textContent = 'Пропустить вступление';
  const callSign = document.createElement('p');
  callSign.className = styles.callSign!;
  callSign.textContent = 'ВЫЕЗД ИЗ БОКСОВ';
  callSign.setAttribute('aria-hidden', 'true');
  const pit = document.createElement('div');
  pit.className = styles.pit!;
  pit.setAttribute('aria-hidden', 'true');
  const podium = document.createElement('i');
  podium.className = styles.podium!;
  pit.append(podium);
  const arrivalSculptures = dice.map(({tier}, index) => {
    const lane = document.createElement('div');
    lane.className = styles.pitLane!;
    lane.dataset.tier = tier;
    lane.style.setProperty('--arrival-delay', `${index * 110}ms`);
    const sculpture = racerSculpture(tier);
    lane.append(sculpture.canvas);
    pit.append(lane);
    return sculpture;
  });
  intro.append(track, gantry, signal, callSign, pit, title, skip);

  const heading = document.createElement('h2');
  heading.textContent = view?.localExample ? 'Набор гонщика' : 'Набор гонщика получен';
  heading.className = styles.heading!;

  const meta = document.createElement('p');
  meta.className = styles.meta!;
  meta.textContent = view?.localExample ? 'Локальный пример · без выдачи' : 'Кубики добавлены в запас';

  const list = document.createElement('ul');
  list.className = styles.dice!;
  for (const { tier, count } of dice) {
    const item = document.createElement('li');
    item.className = styles.item!;
    item.dataset.tier = tier;
    const display = document.createElement('div');
    display.className = styles.display!;
    const icon = racerSculpture(tier);
    icon.draw(-.57, -.53, -.13);
    display.append(icon.canvas);
    const label = document.createElement('span');
    label.className = styles.diceLabel!;
    label.textContent = `${DICE_TIER_LABEL[tier]} кубик D${DICE_SIDES[tier]}`;
    const amount = document.createElement('strong');
    amount.className = styles.amount!;
    amount.textContent = `×${count}`;
    item.append(display, label, amount);
    list.append(item);
  }

  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'btn btn--primary';
  done.textContent = view?.localExample ? 'Готово' : 'На карту';
  done.addEventListener('click', () => dialog.close());

  const receipt = document.createElement('div');
  receipt.className = styles.receipt!;
  receipt.hidden = true;
  const actions = document.createElement('div');
  actions.className = styles.actions!;
  const replay = document.createElement('button');
  replay.type = 'button';
  replay.className = 'btn btn--ghost';
  replay.textContent = 'Повторить показ';
  // This button operates only on the already-issued view. No request or grant is issued on replay.
  replay.addEventListener('click', () => {
    present();
    playScore();
  });
  actions.append(done, replay);
  const garage = document.createElement('p');
  garage.className = styles.garage!;
  garage.textContent = 'FOOTBALLRACE / БОКСЫ';
  receipt.append(garage, heading, meta, list, actions);
  let introTimer: number | undefined;
  let startTimer: number | undefined;
  let diceTimer: number | undefined;
  let sculptFrame = 0;
  function showSculptures() {
    const start = performance.now();
    const frame = (timestamp: number) => {
      let active = false;
      arrivalSculptures.forEach((s, i) => {
        const progress = Math.max(0, Math.min(1, (timestamp-start-i*110)/2050));
        const remain = (1-progress) ** 2.4;
        s.draw(-.57+(8.7+i)*remain, -.53-(9.5+i*.4)*remain, -.13+1.6*remain);
        active ||= progress < 1;
      });
      if (active) sculptFrame = requestAnimationFrame(frame);
    };
    sculptFrame = requestAnimationFrame(frame);
  }
  function clearBeatTimers() {
    window.clearTimeout(introTimer);
    window.clearTimeout(startTimer);
    window.clearTimeout(diceTimer);
    cancelAnimationFrame(sculptFrame);
  }
  function reveal() {
    clearBeatTimers();
    intro.hidden = true;
    sound?.pause();
    receipt.hidden = false;
    dialog.dataset.racerPhase = 'receipt';
    done.focus({ preventScroll: true });
  }
  skip.addEventListener('click', reveal);
  dialog.addEventListener('cancel', (event) => {
    if (!intro.hidden) { event.preventDefault(); reveal(); }
  });

  function present() {
    clearBeatTimers();
    receipt.hidden = true;
    intro.hidden = false;
    dialog.dataset.racerPhase = 'intro';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) reveal();
    else {
      skip.focus({ preventScroll: true });
      signal.textContent = 'НА СТАРТ';
      callSign.textContent = 'ВЫЕЗД ИЗ БОКСОВ';
      startTimer = window.setTimeout(() => {
        signal.textContent = 'МАРШ';
        callSign.textContent = 'СТАРТ РАЗРЕШЁН';
        dialog.dataset.racerPhase = 'launch';
      }, START_BEAT_MS);
      diceTimer = window.setTimeout(() => {
        callSign.textContent = 'КУБИКИ В БОКСАХ';
        dialog.dataset.racerPhase = 'dice';
        showSculptures();
      }, DICE_BEAT_MS);
      introTimer = window.setTimeout(reveal, PARK_BEAT_MS);
    }
  }
  let sound: HTMLAudioElement | undefined;
  let routed: MediaElementAudioSourceNode | undefined;
  let playing = false;
  let releaseMusic: (() => void) | undefined;
  function playScore() {
    if (isMuted() || intro.hidden) return;
    if (!sound) {
      // Owner-approved Master cue is preserved in the studio mix; source file is untouched.
      sound = new Audio('/art/winter-promotions/cinema/racer-pit-score.ogg');
      sound.volume = RACER_TRACK_GAIN;
      if (output?.context.state === 'running') {
        try {
          routed = output.context.createMediaElementSource(sound);
          routed.connect(output.destination);
        } catch {
          routed?.disconnect();
          routed = undefined;
          // A media element already connected to Web Audio cannot fall back
          // to direct output, so recreate it only after an adapter error.
          sound = new Audio('/art/winter-promotions/cinema/racer-pit-score.ogg');
          sound.volume = RACER_TRACK_GAIN;
        }
      }
    }
    sound.currentTime = 0;
    void sound.play().catch(() => { /* An audio permission error never blocks the reward. */ });
  }
  function cleanup() {
    clearBeatTimers();
    window.removeEventListener('pagehide', cleanup);
    sound?.pause();
    routed?.disconnect();
    routed = undefined;
    dialog.remove();
    if (playing) {
      playing = false;
      releaseMusic?.();
      releaseMusic = undefined;
      (view?.returnFocus ?? document.querySelector<HTMLElement>('.map-viewport'))?.focus({ preventScroll: true });
      view?.onDone?.();
    }
  }
  dialog.addEventListener('close', cleanup, { once: true });
  window.addEventListener('pagehide', cleanup, { once: true });
  dialog.append(intro, receipt);
  dialog.dataset.racerPhase = 'intro';
  document.body.append(dialog);

  try {
    dialog.showModal();
    playing = true;
    releaseMusic = acquireRewardCinematicAudio();
    present();
    playScore();
  } catch {
    // The server already recorded the award. A presentation failure must not prompt another claim.
    cleanup();
  }
  return () => { if (dialog.open) dialog.close(); };
}
