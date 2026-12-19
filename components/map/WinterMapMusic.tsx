'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isMuted, rewardCinematicMusicHold, subscribeMuted, subscribeRewardCinematic } from '@/lib/audio';
import { isPackAudioHeld, subscribePackAudio } from '@/lib/ui/pack-audio-ownership';
import { WINTER_MAP_TRACKS, WINTER_MUSIC_ROOT } from '@/lib/game/winter-music';
import type { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';
import { WinterMixerControls } from '../winter-eggs/WinterMixerControls';
import { normalizeWinterMixer, readWinterMixer, winterMixerEvent } from '../winter-eggs/winter-mixer-levels';
import { DEFAULT_WINTER_MAP_ENABLED, DEFAULT_WINTER_MAP_VOLUME, readWinterMapPlayback } from './winter-map-music-preferences';
import { connectWinterMotionSound, playWinterMapCue } from './winter-motion-sound';
import styles from './winter-map-music.module.css';

const STORAGE_KEY = 'fg.winter-music.v1';
const ENABLED_KEY = 'fg.winter-music.enabled';
const VOLUME_KEY = 'fg.winter-music.volume';
const QUIET_HIDDEN_KEY = 'fg.winter-music.quiet-hidden';
const RESUME_KEY = 'fg.winter-music.resume.v1';
type TrackPosition = { id: string; time: number };

function readPosition(): TrackPosition | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null') as Partial<TrackPosition> | null;
    if (value && typeof value.id === 'string' && typeof value.time === 'number' &&
      Number.isFinite(value.time) && value.time >= 0 && WINTER_MAP_TRACKS.some(track => track.id === value.id)) {
      return { id: value.id, time: value.time };
    }
  } catch { /* The same mount can always resume without session storage. */ }
}

function savePosition(stats: DeckStats) {
  if (!stats.track || stats.error || !Number.isFinite(stats.seconds)) return;
  try { sessionStorage.setItem(RESUME_KEY, JSON.stringify({ id: stats.track, time: stats.seconds })); }
  catch { /* Optional preference. */ }
}
const zone = 'winterCapital';
type DeckStats = { title: string | null; track: string | null; error: string; enabled: boolean; paused: boolean; holds: string[]; seconds: number };
type Deck = {
  stats: () => DeckStats;
  enable: (on: boolean) => Promise<boolean>;
  hold: (reason: string, value: boolean, mode?: 'instant' | 'fade') => void;
  next: () => Promise<boolean>;
  setLevel: (value: number) => void;
  setExcluded: (ids: string[]) => void;
  dispose: () => void;
};
type Engine = Parameters<typeof connectWinterMotionSound>[0] & {
  createMusicDirector: (options: {
    catalog: Promise<{ items: Array<(typeof WINTER_MAP_TRACKS)[number] & { zone: string; enabledInMap: true }>; base: string }>;
    ports: () => ReturnType<CityAudioMixer['getSoundscapePorts']>;
    zone: string;
    firstTrack: string;
    resume?: TrackPosition;
    notify: (stats: DeckStats) => void;
  }) => Deck;
};

function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* Optional preference. */ }
}

function readMuteSnapshot() {
  try { return isMuted(); } catch { return true; }
}

export function WinterMapMusic({ active, mapActive, mixer }: { active: boolean; mapActive: boolean; mixer: CityAudioMixer | null }) {
  const muted = useSyncExternalStore(subscribeMuted, readMuteSnapshot, () => false);
  const deck = useRef<Deck | null>(null);
  const [ready, setReady] = useState(false);
  const [volume, setVolume] = useState(DEFAULT_WINTER_MAP_VOLUME);
  const [enabled, setEnabled] = useState(DEFAULT_WINTER_MAP_ENABLED);
  const [quietHidden, setQuietHidden] = useState(true);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [stats, setStats] = useState<DeckStats | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [work, setWork] = useState<'toggle' | 'next' | null>(null);
  const operation = useRef(0);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const canPlayOnMap = mapActive && preferencesReady && enabled && !muted && volume > 0;
  const routeCanPlay = useRef(canPlayOnMap);
  useLayoutEffect(() => {
    routeCanPlay.current = canPlayOnMap;
    deck.current?.hold('map-unavailable', !canPlayOnMap, 'instant');
  }, [canPlayOnMap]);

  useEffect(() => {
    try {
      const prefs = readWinterMapPlayback(localStorage.getItem(ENABLED_KEY), localStorage.getItem(VOLUME_KEY));
      setEnabled(prefs.enabled);
      setVolume(prefs.volume);
      setQuietHidden(localStorage.getItem(QUIET_HIDDEN_KEY) !== '0');
      const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      if (Array.isArray(raw)) setExcluded(WINTER_MAP_TRACKS.filter(({ id }) => raw.includes(id)).map(({ id }) => id));
    } catch { /* Preferences are optional. */ }
    setPreferencesReady(true);
  }, []);
  useEffect(() => {
    if (!active || !mixer) return;
    setWork(null);
    let cancelled = false;
    let disconnectMotion: (() => void) | undefined;
    let unsubscribePack: (() => void) | undefined;
    let unsubscribeReward: (() => void) | undefined;
    const save = () => { if (deck.current) savePosition(deck.current.stats()); };
    const engine = '/soundscape/engine.js';
    setReady(false);
    setStats(null);
    setError(false);
    void (import(/* webpackIgnore: true */ engine) as Promise<Engine>).then((source) => {
      if (cancelled) return;
      const director = source.createMusicDirector({
        catalog: Promise.resolve({
          items: WINTER_MAP_TRACKS.map((item) => ({ ...item, zone, enabledInMap: true })),
          base: new URL(WINTER_MUSIC_ROOT, location.origin).href,
        }),
        zone,
        firstTrack: 'winter-wish',
        resume: readPosition(),
        ports: () => mixer.getSoundscapePorts(),
        notify: (value) => { if (!cancelled) setStats(value); },
      });
      // Install the guards before preferences or an autoplay-unlock can enable
      // the deck. A remount during a reveal starts paused, even if media is cached.
      const syncPack = (held: boolean) => director.hold('pack-audio', held, 'instant');
      director.hold('map-unavailable', !routeCanPlay.current, 'instant');
      syncPack(isPackAudioHeld());
      unsubscribePack = subscribePackAudio(syncPack);
      const syncReward = () => {
        const mode = rewardCinematicMusicHold();
        director.hold('exclusive-reveal', mode !== null, mode ?? 'fade');
      };
      syncReward();
      unsubscribeReward = subscribeRewardCinematic(syncReward);
      deck.current = director;
      window.addEventListener('pagehide', save);
      disconnectMotion = connectWinterMotionSound(source, mixer);
      setReady(true);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => {
      cancelled = true;
      operation.current++;
      unsubscribePack?.();
      unsubscribeReward?.();
      window.removeEventListener('pagehide', save);
      save();
      disconnectMotion?.();
      deck.current?.dispose();
      deck.current = null;
    };
  }, [active, mixer, retry]);
  useEffect(() => {
    if (!active || !mixer) return;
    mixer.setLevel('music', volume);
    mixer.setMusicMuted(muted);
  }, [active, mixer, volume, muted]);
  useEffect(() => {
    if (!active || !mixer) return;
    mixer.setSoundscapeLevel('ui', readWinterMixer().ui);
    const sync = (event: Event) => mixer.setSoundscapeLevel('ui', normalizeWinterMixer((event as CustomEvent<unknown>).detail).ui);
    window.addEventListener(winterMixerEvent, sync);
    return () => window.removeEventListener(winterMixerEvent, sync);
  }, [active, mixer]);
  useEffect(() => {
    if (!active || !ready) return;
    deck.current?.setExcluded(excluded);
  }, [active, ready, excluded]);
  useEffect(() => {
    if (!active || !ready) return;
    deck.current?.setLevel(.68); // Master deck trim; the slider feeds its mixer bus.
  }, [active, ready]);
  useEffect(() => {
    if (!active || !ready) return;
    const visibility = () => deck.current?.hold('tab-hidden', quietHidden && document.hidden, 'instant');
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [active, ready, quietHidden]);
  useEffect(() => {
    if (!active || !ready) return;
    const selection = () => {
      deck.current?.hold('trial', Boolean(document.querySelector('.winter-egg-dialog[data-stage="trial"],dialog.fr-trial-dialog[open]')));
      deck.current?.hold('scene-score', Boolean(document.querySelector('.cinematic-reveal[data-live="true"]')));
    };
    selection();
    const observer = new MutationObserver(selection);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'data-live', 'data-stage'] });
    return () => observer.disconnect();
  }, [active, ready]);

  useEffect(() => {
    if (!active || !ready) return;
    void deck.current?.enable(enabled && !muted);
    if (!mapActive || !enabled || muted || !mixer || mixer.getSoundscapePorts()) return;
    // The preference survives reload, but a fresh context still requires a genuine gesture.
    let live = true;
    const unlock = () => {
      void mixer.unlock().then((ok) => {
        if (!ok || !live) return;
        abort.abort();
        void deck.current?.enable(true);
      });
    };
    const abort = new AbortController();
    const opts = { capture: true, passive: true, signal: abort.signal };
    window.addEventListener('pointerdown', unlock, opts);
    window.addEventListener('keydown', unlock, opts);
    const autoplay = navigator as Navigator & { getAutoplayPolicy?: (target: 'audiocontext') => string };
    if (autoplay.getAutoplayPolicy?.('audiocontext') === 'allowed') unlock();
    return () => { live = false; abort.abort(); };
  }, [active, enabled, mapActive, mixer, muted, ready]);

  if (!active) return null;
  const count = WINTER_MAP_TRACKS.length - excluded.length;
  const retryable = Boolean(error || stats?.error);
  const playing = Boolean(mapActive && enabled && !muted && volume > 0 && count > 0 && stats?.track && !stats.paused && !retryable);
  const resumeUnexpectedlyPaused = Boolean(enabled && stats?.paused && !stats.holds.length && count && volume > 0);
  async function toggle() {
    if (!mapActive || !mixer || work) return;
    if (enabled && !retryable && !resumeUnexpectedlyPaused) {
      setEnabled(false);
      write(ENABLED_KEY, '0');
      void deck.current?.enable(false);
      return;
    }
    const token = ++operation.current;
    setWork('toggle');
    const unlocked = await mixer.unlock();
    if (operation.current !== token) return;
    setWork(null);
    if (!unlocked) { setError(true); return; }
    setError(false);
    setEnabled(true);
    write(ENABLED_KEY, '1');
    if (!deck.current) setRetry((old) => old + 1);
    else void deck.current.enable(!muted);
  }

  async function next() {
    if (!deck.current || work || !playing || count < 2) return;
    const token = ++operation.current;
    setWork('next');
    try { await deck.current.next(); }
    finally { if (operation.current === token) setWork(null); }
  }

  return <details className="winter-music" onToggle={(event) => {
    if (event.currentTarget.open && !muted) playWinterMapCue(mixer, 'ui.open');
  }} onKeyDown={(event) => {
    if (event.key !== 'Escape' || !event.currentTarget.open) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary')?.focus({ preventScroll: true });
  }}>
    <summary className="icon-btn" aria-label="Музыка Зимней столицы" title="Музыка Зимней столицы">♫</summary>
    <div className="winter-music__panel">
      <h2>Музыка Зимней столицы</h2>
      <label className={styles.volume}><span>Громкость музыки</span><input type="range" min="0" max="1" step=".01" value={volume}
        aria-valuetext={`${Math.round(volume * 100)}%`} onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          setVolume(value); write(VOLUME_KEY, String(value));
        }} /></label>
      <div className={styles.actions}>
        <button type="button" className="btn btn--ghost" disabled={!mixer || muted || !count || Boolean(work)} onClick={() => void toggle()}>
          {enabled && !retryable && !resumeUnexpectedlyPaused ? 'Пауза' : 'Включить музыку'}
        </button>
        <button type="button" className="btn btn--ghost" disabled={!playing || !ready || count < 2 || Boolean(work)} onClick={() => void next()}>
          Следующий трек
        </button>
      </div>
      <p className={styles.state} role="status">{muted ? 'Звук выключен.' : !count ? 'Верни хотя бы одну композицию в плейлист.' :
        retryable ? 'Не удалось запустить музыку. Попробуй включить её ещё раз.' :
        playing ? stats?.title : !ready && enabled ? 'Загружаем музыку…' :
        enabled && !stats?.track ? 'Музыка начнётся после нажатия на карту.' : 'Музыка на паузе.'}</p>
      <label className={styles.checkbox}>
        <input type="checkbox" checked={quietHidden} onChange={(event) => {
          const value = event.currentTarget.checked;
          setQuietHidden(value); write(QUIET_HIDDEN_KEY, value ? '1' : '0');
        }} /><span>Пауза музыки в другой вкладке</span>
      </label>
      <WinterMixerControls />
      <p className={styles.playlistTitle}>Плейлист</p>
      <ul aria-label="Композиции Зимней столицы">{WINTER_MAP_TRACKS.map((track) => <li key={track.id}>
        <label className={styles.checkbox}>
          <input type="checkbox" checked={!excluded.includes(track.id)} onChange={() => {
            const value = excluded.includes(track.id) ? excluded.filter((id) => id !== track.id) : [...excluded, track.id];
            setExcluded(value); write(STORAGE_KEY, JSON.stringify(value));
          }} />
          <span>{track.title}</span>
        </label>
        <small>{track.author}{track.licenseUrl && <> · <a href={track.licenseUrl} target="_blank" rel="noreferrer">CC BY 3.0</a></>}</small>
      </li>)}</ul>
    </div>
  </details>;
}
