'use client';

import { useEffect, useRef } from 'react';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
};

export function BonusCinematic({ open, onClose, title = 'ELITE ENERGY' }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      try { d.showModal(); } catch { /* ignore */ }
      // Do not autoplay with sound by default; play muted visual intro.
      const v = videoRef.current;
      if (v) { v.currentTime = 0; void v.play().catch(() => { /* user gesture may be required */ }); }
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

  return (
    <dialog ref={dialogRef} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      style={{ border: 'none', padding: 0, background: 'transparent', maxWidth: 'min(1100px, 96vw)', width: '100%' }}>
      <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', background: '#05070d', boxShadow: '0 24px 90px rgba(0,0,0,.6)' }}>
        <video ref={videoRef} controls playsInline preload="metadata" poster="/assets/art5/cinematic/art51-bonus-intro-poster.webp"
          style={{ width: '100%', maxHeight: '82vh', display: 'block', background: '#000' }}>
          <source src="/assets/art5/cinematic/art51-bonus-intro-1080.mp4" media="(min-width: 1200px)" type="video/mp4" />
          <source src="/assets/art5/cinematic/art51-bonus-intro-720.mp4" media="(min-width: 700px)" type="video/mp4" />
          <source src="/assets/art5/cinematic/art51-bonus-intro-480.mp4" type="video/mp4" />
        </video>
        <button type="button" onClick={onClose} aria-label="Закрыть"
          style={{ position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: 999, border: '1px solid rgba(255,255,255,.25)', background: 'rgba(0,0,0,.45)', color: '#fff', fontSize: 22, cursor: 'pointer' }}>×</button>
        <div style={{ padding: '10px 14px', color: 'rgba(255,255,255,.82)', fontSize: 13 }}>
          ART-5.1 кинематографическая сцена (демо). Закрытие: кнопка или Escape. Звук/пауза — элементы плеера.
        </div>
      </div>
    </dialog>
  );
}
