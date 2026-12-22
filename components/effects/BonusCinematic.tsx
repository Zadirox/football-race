'use client';

import { useEffect, useRef } from 'react';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
};

export function BonusCinematic({ open, onClose, title = 'Вступление бонус-сезона' }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      try { d.showModal(); } catch { /* ignore */ }
      const v = videoRef.current;
      if (v) {
        v.currentTime = 0;
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => { /* autoplay may be blocked */ });
      }
    }
    if (!open && d.open) {
      try { d.close(); } catch { /* ignore */ }
      const v = videoRef.current;
      if (v) { v.pause(); v.currentTime = 0; }
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      style={{
        border: 'none',
        padding: 0,
        margin: 0,
        width: '100vw',
        maxWidth: '100vw',
        height: '100vh',
        maxHeight: '100vh',
        background: 'rgba(0,0,0,.92)',
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.92)', padding: '24px' }}>
        <div style={{ position: 'relative', width: 'min(1280px, 96vw)', maxHeight: '92vh', borderRadius: 16, overflow: 'hidden', background: '#05070d', boxShadow: '0 24px 90px rgba(0,0,0,.6)' }}>
          <video
            ref={videoRef}
            controls
            playsInline
            preload="metadata"
            poster="/assets/art5/cinematic/art51-bonus-intro-poster.webp"
            style={{ width: '100%', height: 'min(72vh, 720px)', maxHeight: '72vh', display: 'block', background: '#000', objectFit: 'contain' }}
          >
            <source src="/assets/art5/cinematic/art51-bonus-intro-1080.mp4" media="(min-width: 1200px)" type="video/mp4" />
            <source src="/assets/art5/cinematic/art51-bonus-intro-720.mp4" media="(min-width: 700px)" type="video/mp4" />
            <source src="/assets/art5/cinematic/art51-bonus-intro-480.mp4" type="video/mp4" />
          </video>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            style={{ position: 'absolute', top: 12, right: 12, width: 44, height: 44, borderRadius: 999, border: '1px solid rgba(255,255,255,.25)', background: 'rgba(0,0,0,.45)', color: '#fff', fontSize: 22, cursor: 'pointer', zIndex: 2 }}
          >×</button>
          <div style={{ padding: '10px 14px', color: 'rgba(255,255,255,.82)', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span>ART-5.1 кинематографическое вступление бонус-сезона.</span>
            <span>{reduced ? 'Reduced motion: autoplay отключён.' : 'Закрыть: кнопка или Escape. Звук/пауза — элементы плеера.'}</span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
