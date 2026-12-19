'use client';

import { useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type CSSProperties } from 'react';
import { CONTACT_PHASE_FRAMES, CONTACT_PLANE_PX, contactSprite } from './contact-raster';
import { routeGlideFrames, routePrepareFrames, WINTER_CINEMA, type WinterBeat } from './route-glide';

export function WinterToken({ beat, localContact, children, ...props }: ComponentPropsWithoutRef<'button'> & { beat?: WinterBeat; localContact?: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  const [raster, setRaster] = useState<{ landing: boolean; src: string } | null>(null);
  const contactPhase = beat?.phase === 'prepare' ? 'launch'
    : beat?.phase === 'settle' || beat?.phase === 'finish' ? 'landing' : undefined;
  useLayoutEffect(() => {
    const node = button.current;
    if (!localContact || !contactPhase || !node || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRaster(null);
      return;
    }
    const overlay = node.closest('.map-canvas')?.querySelector('.winter-egg-overlay-layer[data-software="true"]');
    if (!overlay) return;
    const landing = contactPhase === 'landing';
    const src = contactSprite(landing);
    if (src) setRaster({ landing, src });
  }, [contactPhase, localContact]);
  useLayoutEffect(() => {
    const node = button.current;
    if (!beat || (beat.phase !== 'prepare' && beat.phase !== 'ride') || !node?.animate) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;
    const elapsed = beat.startedAt === undefined ? 0 : Math.max(0, performance.now() - beat.startedAt);
    const preparing = beat.phase === 'prepare';
    const frames = preparing ? routePrepareFrames() : routeGlideFrames(beat);
    const duration = preparing ? WINTER_CINEMA.prepare : WINTER_CINEMA.between;
    if (!frames.length || elapsed >= duration) return;
    const animation = node.animate(frames, { duration, easing: 'linear' });
    animation.currentTime = elapsed;
    const cancelReduced = () => { if (media.matches) animation.cancel(); };
    media.addEventListener('change', cancelReduced);
    return () => { animation.cancel(); media.removeEventListener('change', cancelReduced); };
  }, [beat]);
  return <button {...props} style={{ ...props.style, ...(beat && { transition: 'none' }) }} data-winter-beat={beat?.phase} ref={button}>
    {children}
    {raster && contactPhase && <span key={contactPhase} className="winter-contact-raster" data-contact-phase={contactPhase}
      aria-hidden="true" style={{
        '--contact-size': `${CONTACT_PLANE_PX}px`, '--contact-duration': raster.landing ? '460ms' : '390ms',
        '--contact-steps': CONTACT_PHASE_FRAMES - 1, backgroundSize: `${CONTACT_PHASE_FRAMES * 100}% 100%`,
        backgroundImage: `url("${raster.src}")`,
      } as CSSProperties} />}
  </button>;
}
