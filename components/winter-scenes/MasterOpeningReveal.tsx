'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { EggAudio, type SharedEggAudio } from '../winter-master/easter-eggs/audio';
import { eggMedia, normalizeEggs } from '../winter-master/easter-eggs/config';
import { normalizeKlyk } from '../winter-master/easter-eggs/klyk';
import { winterSceneCues } from '../winter-master/easter-eggs/winter-mix-soundscape';
import type { EggActivation } from '../winter-master/easter-eggs/types';
import source from '@/public/art/map/easter-eggs/config.json';
import klykSource from '@/public/art/map/easter-eggs/grinch/klyk/config.json';
import { cityArtURL, prepareHero } from './ArtAssets';
import { useTrialCooldown } from './TrialCooldown';
import { CityReveal } from './CityReveal';
import { KlykReveal } from './KlykReveal';
import { MasterSnowImpact } from './MasterSnowImpact';
import './map-scene-host.css';
import './master-trial-invite.css';
import { EGG_COPY68 } from './egg-copy68';
import styles from './master-opening.module.css';

const ROOT = '/art/map/easter-eggs/';
const klyk = normalizeKlyk(klykSource);
const defs = normalizeEggs(source);
export type MasterOpeningId = 'grinch' | 'snowman' | 'magic' | 'chimneySanta';
export type MasterCityCue = 'plaza' | 'stadium' | 'fire';
const revealAt = { magic: 2.45, chimneySanta: 4.12 } as const;
const titles: Record<MasterOpeningId, string> = { grinch: 'Украденное Рождество', snowman: 'Снежная дуэль', magic: 'Магическое ядро', chimneySanta: 'Спасательная операция' };

export type MasterOpeningAudioProps = {
  muted?: boolean;
  audioOutput?: () => SharedEggAudio | null;
  onMasterScene?: (scene: EggActivation | null) => void;
  blocked?: boolean;
};

function makeScene(id: MasterOpeningId): EggActivation {
  const definition = defs.find((row) => row.id === id);
  if (!definition) throw Error(`Missing frozen reveal: ${id}`);
  const stamp = performance.now();
  const started = stamp / 1000;
  const production = id === 'grinch' ? klyk : undefined;
  return { definition, stamp, started, endedAt: started + (production?.times.duration ?? definition.duration),
    media: eggMedia(definition), klyk: production };
}

export function MasterOpeningReveal({ id, onClose, onPlay, origin, muted = false, audioOutput, onMasterScene, onSceneActive, onCue }: MasterOpeningAudioProps & {
  id: MasterOpeningId;
  onClose: () => void;
  onPlay: () => void;
  origin: RefObject<HTMLButtonElement | null>;
  onSceneActive?: (active: boolean) => void;
  onCue?: (event: MasterCityCue) => void;
}) {
  const [scene] = useState(() => makeScene(id));
  const [live, setLive] = useState(true);
  const cooldown = useTrialCooldown(id, true);
  const [snowImpact, setSnowImpact] = useState(false);
  const [revealed, setRevealed] = useState(id === 'grinch' || id === 'snowman');
  const [reduced, setReduced] = useState(false);
  const audio = useRef<EggAudio | null>(null);
  const sent = useRef(false);
  const callbacks = useRef({ onMasterScene, onSceneActive, audioOutput, onClose, muted, onCue });
  callbacks.current = { onMasterScene, onSceneActive, audioOutput, onClose, muted, onCue };

  const announce = useCallback((active: boolean) => {
    if (active === sent.current) return;
    sent.current = active;
    const c = callbacks.current;
    if (c.onMasterScene) c.onMasterScene(active ? scene : null);
    else c.onSceneActive?.(active);
  }, [scene]);
  const settle = useCallback(() => {
    announce(false);
    audio.current?.stop();
    setRevealed(true);
    setLive(false);
  }, [announce]);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(media.matches);
    const visibility = () => {
      if (document.hidden) audio.current?.stop();
      if (performance.now() / 1000 >= scene.endedAt) settle();
    };
    sync();
    media.addEventListener('change', sync);
    document.addEventListener('visibilitychange', visibility);
    const c = callbacks.current;
    // Origin is a focusable real map hotspot; retain it during the short impact.
    origin.current?.focus({ preventScroll: true });
    announce(true);
    if (scene.klyk?.portrait) void prepareHero(ROOT + scene.klyk.portrait, true);
    else void prepareHero(cityArtURL(ROOT, scene.definition.animation, scene.media.variantId), true);
    if (!c.muted && c.audioOutput?.()) {
      const timeline = winterSceneCues(scene.definition, scene.media, scene.klyk);
      const volume = scene.definition.volume * (media.matches ? .62 : 1);
      const track = timeline?.map(cue => ({ ...cue, url: ROOT + cue.file, gain: cue.gain * volume }));
      if (track?.length) {
        audio.current = new EggAudio(undefined, () => callbacks.current.audioOutput?.() ?? null);
        audio.current.play(track, scene.started, scene.endedAt - scene.started, !!scene.klyk || id === 'magic');
      }
    }
    const finish = window.setTimeout(settle, Math.max(0, scene.endedAt * 1000 - performance.now()));
    const timeline: number[] = [];
    const after = (seconds: number, fn: () => void) => timeline.push(window.setTimeout(fn, Math.max(0, (scene.started + seconds) * 1000 - performance.now())));
    if (id === 'snowman') after(1.02, () => setSnowImpact(true));
    if (id === 'magic' || id === 'chimneySanta') after(Math.min(scene.definition.duration * (id === 'chimneySanta' ? .95 : .65), revealAt[id]), () => setRevealed(true));
    if (id === 'magic') {
      const cue = (event: MasterCityCue) => { if (!document.hidden) callbacks.current.onCue?.(event); };
      after(2.45, () => cue('plaza'));
      after(4.20, () => cue('stadium'));
      after(7.30, () => { if (!media.matches) cue('fire'); });
    }
    return () => {
      media.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', visibility);
      clearTimeout(finish);
      timeline.forEach(clearTimeout);
      audio.current?.dispose();
      audio.current = null;
      announce(false);
    };
  }, [announce, id, origin, scene, settle]);
  useEffect(() => { if (muted) audio.current?.stop(); }, [muted]);
  useEffect(() => {
    if ((!live || id !== 'snowman') && revealed) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); callbacks.current.onClose(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [id, live, revealed]);

  const offer = !live && <div className="v5-trial-invite" data-testid="trial-invitation" aria-label="Испытание">
    <div>
      <span className="fr68-invite-kicker">СЕКРЕТНОЕ ИСПЫТАНИЕ</span>
      <strong>{titles[id]}</strong>
      {cooldown ? <small className="fr68-invite-cooldown" data-testid="egg-cooldown">
        Следующая попытка через <span role="timer">{cooldown}</span>
      </small> : <small className="fr68-invite-teaser">{EGG_COPY68[id].title}</small>}
    </div>
    <button type="button" className="master-invite-enter" data-testid="trial-enter" onClick={onPlay}>
      {cooldown ? 'Перезарядка' : 'Раскрыть тайну'} <i aria-hidden="true">→</i>
    </button>
  </div>;
  const notice = live && cooldown ? <div className="winter-cd-notice" data-testid="opening-cooldown">
    Следующая попытка через <span role="timer">{cooldown}</span>
  </div> : null;
  if (!revealed) return createPortal(<>
    <span hidden data-winter-opening-reserved />
    {notice}
  </>, document.body);
  const host = id === 'snowman' && live ? <div className="winter-reveal-host">
    <MasterSnowImpact play={scene} origin={origin} reduced={reduced} />
    {snowImpact && <span className={styles.impactCopy} role="status">{scene.media.text || 'Прямое попадание!'}</span>}
  </div> : <div className="winter-reveal-host" role="dialog" aria-modal="false" aria-label={titles[id]}>
    {scene.klyk
      ? <KlykReveal play={scene} config={scene.klyk} base={ROOT} reduced={reduced} live={live}
          onClose={onClose} onSkip={settle} offer={offer} />
      : <CityReveal play={scene} base={ROOT} reduced={reduced} live={id === 'snowman' ? false : live} onClose={onClose} offer={offer} />}
  </div>;
  return createPortal(<>{host}{notice}</>, document.body);
}
