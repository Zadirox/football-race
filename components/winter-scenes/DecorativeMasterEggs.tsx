'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isDeferredWinterTrial } from '@/lib/game/winter-presentation-scope';
import { discoverWinterTrialAction } from '@/lib/actions/winter-trials';
import { EggAudio, type SharedEggAudio } from '../winter-master/easter-eggs/audio';
import { canActivate, eggMedia, normalizeEggs } from '../winter-master/easter-eggs/config';
import { GIFT_TIMING } from '../winter-master/easter-eggs/gift-timing';
import { ULTRA_SPEECH_AT, winterSceneCues } from '../winter-master/easter-eggs/winter-mix-soundscape';
import type { EggActivation, EggDefinition } from '../winter-master/easter-eggs/types';
import source from '@/public/art/map/easter-eggs/config.json';
import { winterSecretHitPercent } from '../winter-master/easter-eggs/concealment';
import { cityArtURL, prepareHero } from './ArtAssets';
import { CityReveal } from './CityReveal';
import './map-scene-host.css';
import './qa-trial-offer.css';

const ROOT = '/art/map/easter-eggs/';
const IDS = ['gift', 'fan', 'passenger', 'manholeUltra'] as const;
const available = normalizeEggs(source).filter((d) => (IDS as readonly string[]).includes(d.id));
const REVEAL: Record<string, number> = { gift: GIFT_TIMING.reveal, fan: 3.40, passenger: 3.35, manholeUltra: ULTRA_SPEECH_AT };

export function DecorativeMasterEggs({ discoveries, muted, moving, busy, onScene, onHover, onStadium, audioOutput, onDiscovered, onPresentation, onGiftVariant, visualTrialQA = false, onStartTrial }: {
  discoveries: readonly string[];
  visualTrialQA?: boolean;
  muted: boolean;
  moving: boolean;
  busy: boolean;
  onScene: (scene: EggActivation | null) => void;
  onHover: (id: EggDefinition['animation'] | null) => void;
  onStadium: () => void;
  onDiscovered?: (id: string) => void;
  onPresentation?: (open: boolean) => void;
  onGiftVariant?: (id: string) => void;
  audioOutput: () => SharedEggAudio | null;
  onStartTrial?: (id: (typeof IDS)[number]) => void;
}) {
  const opening = useRef(false);
  const sceneRef = useRef<EggActivation | null>(null);
  const focus = useRef<HTMLButtonElement | null>(null);
  const timers = useRef<number[]>([]);
  const cooldown = useRef(new Map<string, number>());
  const variants = useRef(new Map<string, number>());
  const [discovered, setDiscovered] = useState<readonly string[]>(discoveries);
  const [sheet, setSheet] = useState<EggActivation | null>(null);
  const [notice, setNotice] = useState('');
  const [live, setLive] = useState(false);
  const presenting = live || !!sheet;
  useEffect(() => { if (presenting) { onPresentation?.(true); return () => onPresentation?.(false); } }, [onPresentation, presenting]);
  const [reduced, setReduced] = useState(false);
  const audio = useRef<EggAudio | null>(null);
  const mounted = useRef(false);
  useEffect(() => { setDiscovered((old) => [...new Set([...old, ...discoveries])]); }, [discoveries]);
  useEffect(() => {
    mounted.current = true;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(media.matches);
    const hide = () => { if (document.hidden) audio.current?.stop(); };
    sync();
    media.addEventListener('change', sync);
    document.addEventListener('visibilitychange', hide);
    return () => {
      mounted.current = false;
      media.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', hide);
      timers.current.forEach(clearTimeout);
      audio.current?.dispose();
      audio.current = null;
    };
  }, []);
  useEffect(() => { if (muted) audio.current?.stop(); }, [muted]);
  const settle = useCallback((dismiss: boolean) => {
    if (sceneRef.current) {
      cooldown.current.set(sceneRef.current.definition.id, performance.now() / 1000 + sceneRef.current.definition.cooldown);
    }
    sceneRef.current = null;
    onScene(null);
    setLive(false);
    timers.current.forEach(clearTimeout);
    timers.current = [];
    audio.current?.stop();
    if (dismiss) { setSheet(null); focus.current?.focus({ preventScroll: true }); }
  }, [onScene]);
  async function begin(def: EggDefinition, button: HTMLButtonElement) {
    if (opening.current || sceneRef.current || busy || sheet) return;
    const now = performance.now() / 1000;
    const replay = discovered.includes(def.id);
    if (!canActivate(replay ? { ...def, condition: 'always' } : def, {
      enabled: true, active: false, until: cooldown.current.get(def.id) ?? 0, now, isMoving: moving, found: discovered.length,
    })) return;
    opening.current = true;
    setNotice('');
    focus.current = button;
    try {
      if (!replay) {
        const result = await discoverWinterTrialAction({ trialId: def.id }).catch(() => ({ ok: false as const, error: { message: 'Не удалось открыть находку. Попробуй ещё раз.' } }));
        if (!mounted.current) return;
        if (!result.ok) { setNotice((result as any).error?.message || 'Находка пока недоступна.'); return; }
        setDiscovered((old) => old.includes(def.id) ? old : [...old, def.id]);
        onDiscovered?.(def.id);
      }

      const previous = variants.current.get(def.id) ?? -1;
      const count = def.media?.length ?? 0;
      const excluding = count > 1 && previous >= 0;
      let variant = count > 0 ? Math.floor(Math.random() * (count - Number(excluding))) : 0;
      if (excluding && variant >= previous) variant++;
      variants.current.set(def.id, variant);
      const media = eggMedia(def, variant);
      const started = performance.now() / 1000;
      const scene: EggActivation = { definition: def, started, stamp: performance.now(), endedAt: started + def.duration, media, variant };
      void prepareHero(cityArtURL(ROOT, def.animation, media.variantId), true);
      sceneRef.current = scene;
      setLive(true);
      onScene(scene);
      const after = (seconds: number, fn: () => void) => {
        timers.current.push(window.setTimeout(() => { if (sceneRef.current === scene) fn(); }, seconds * 1000));
      };
      const revealAt = Math.min(def.duration * (def.id === 'manholeUltra' ? .95 : .65), REVEAL[def.id] ?? .6);
      if (def.id === 'passenger') after(def.duration, () => { setSheet(scene); settle(false); });
      else {
        after(revealAt, () => {
          if (def.id === 'gift' && media.variantId) onGiftVariant?.(media.variantId);
          setSheet(scene);
        });
        after(def.duration, () => settle(false));
      }
      if (def.id === 'fan') after(2.4, onStadium);
      if (!muted && audioOutput()) {
        const track = (winterSceneCues(def, media, undefined) ?? media.cues ?? []).map((cue) => ({ ...cue, url: ROOT + cue.file, gain: cue.gain * def.volume * (reduced ? .62 : 1) }));
        if (track.length) {
          const player = audio.current ?? (audio.current = new EggAudio(undefined, audioOutput));
          player.play(track, started, def.duration, def.id === 'fan');
        }
      }
    } catch { if (mounted.current) setNotice('Не удалось открыть находку. Попробуй ещё раз.'); }
    finally { opening.current = false; }
  }
  return <>
    {available.map((def) => <button
      key={def.id}
      type="button"
      data-map-hotspot
      data-secret-trigger={discovered.includes(def.id) ? def.id : undefined}
      className="winter-scene-hit"
      aria-label={discovered.includes(def.id) ? def.name : 'Секрет города'}
      style={{ ...winterSecretHitPercent(def.animation), width: `${def.hit * 10}%`, height: `${def.hit * 20}%` }}
      onPointerEnter={(event) => { if (event.pointerType !== 'touch') onHover(def.animation); }}
      onPointerLeave={() => onHover(null)}
      onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) onHover(def.animation); }}
      onBlur={() => onHover(null)}
      onClick={(event) => void begin(def, event.currentTarget)}
    />)}
    {notice && <span className="winter-scene-notice" role="status">{notice}</span>}
    {sheet && createPortal(<div className="winter-reveal-host">
      <CityReveal play={sheet} base={ROOT} reduced={reduced} live={live} onClose={() => settle(true)}
        offer={!live ? (
          visualTrialQA && isDeferredWinterTrial(sheet.definition.id) ? (
            <aside className="winter-scene-qa-offer" aria-label="Визуальная проверка">
              <strong>Тренировка без сохранения</strong>
              <small>Только для проверки. Игровая попытка и награда ещё не подключены.</small>
              <a className="btn btn--ghost" href={`/winter-master-qa?trial=${sheet.definition.id}`}>Открыть испытание в QA</a>
            </aside>
          ) : onStartTrial && (IDS as readonly string[]).includes(sheet.definition.id) ? (
            <aside className="winter-scene-qa-offer" aria-label="Испытание">
              <strong>Секрет найден</strong>
              <small>Можно потренироваться или начать настоящую попытку.</small>
              <button type="button" className="btn btn--ghost" onClick={() => { const id = sheet.definition.id as (typeof IDS)[number]; settle(true); onStartTrial(id); }}>Открыть испытание</button>
            </aside>
          ) : undefined
        ) : undefined} />
    </div>, document.body)}
  </>;
}
