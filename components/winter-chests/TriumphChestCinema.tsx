'use client';

import { useEffect, useRef, useState } from 'react';

type Tier = 'professional' | 'master' | 'elite' | 'legend' | 'santa';

type Props = {
  baseLevel: number | null | undefined;
  finalLevel: number | null | undefined;
  sourceKind: string | null | undefined;
  mode?: 'normal' | 'replay';
  onDone: () => void;
  onClose: () => void;
};

type SceneHandle = {
  open: () => boolean;
  skip: () => boolean;
  close: () => boolean;
  dispose: () => void;
  setMuted: (v: boolean) => void;
  setVolume: (v: number) => void;
  unlockAudio: () => unknown;
  state: () => { phase?: string; audio?: { state?: string } };
};

function tierFor(level: number | null | undefined, sourceKind: string | null | undefined): Tier {
  if (sourceKind === 'santa_gift') return 'santa';
  if (level === 2) return 'master';
  if (level === 3) return 'elite';
  if (level === 4) return 'legend';
  return 'professional';
}

export function TriumphChestCinema({ baseLevel, finalLevel, sourceKind, mode = 'normal', onDone, onClose }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SceneHandle | null>(null);
  const doneRef = useRef(false);
  const [status, setStatus] = useState<string>('Готовим сцену…');
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let scene: SceneHandle | null = null;
    const mount = mountRef.current;
    if (!mount) return;

    async function boot() {
      try {
        const url = '/triumph-cinema/cinema/index.app.js';
        const mod: any = await import(/* webpackIgnore: true */ url);
        if (cancelled || !mount) return;
        const createTriumphScene = mod.createTriumphScene;
        if (typeof createTriumphScene !== 'function') throw new Error('C2 module unavailable');

        const baseTier = tierFor(baseLevel, sourceKind);
        const finalTier = tierFor(finalLevel ?? baseLevel, sourceKind);
        scene = createTriumphScene({
          mount,
          baseTier,
          finalTier,
          kind: finalTier === 'santa' ? 'santa' : 'triumph',
          mode,
          motion: 'auto',
          quality: 'auto',
          muted,
          volume,
          onEvent: (e: any) => {
            if (cancelled) return;
            const t = e?.type;
            if (t === 'scene-ready') {
              setReady(true);
              setStatus(mode === 'replay' ? 'Можно посмотреть сцену ещё раз.' : 'Можно открыть сундук.');
            } else if (t === 'finished' || t === 'skipped' || t === 'choice-ready' || t === 'history-return') {
              if (!doneRef.current) {
                doneRef.current = true;
                onDone();
              }
            } else if (t === 'close-request') {
              // handled by explicit close action
            } else if (t === 'error') {
              // C2 errors are recoverable/fallback-capable; keep UI usable.
              setStatus('Сцена открыта в запасном режиме.');
            }
          },
          onUpdate: (s: any) => {
            if (cancelled) return;
            if (s?.phase === 'loading') setStatus('Готовим сцену…');
            if (s?.phase === 'ready' && s?.fallback) setStatus('Сцена в запасном режиме.');
            if (s?.audio?.state === 'blocked' && !muted && (s?.phase === 'opening' || s?.phase === 'upgrade')) {
              setStatus('Нажми «Звук», чтобы включить его.');
            }
          },
        });
        sceneRef.current = scene;
      } catch (err) {
        console.error('[TriumphChestCinema] failed to load C2', err);
        if (!cancelled) {
          setFailed(true);
          setStatus('Не удалось загрузить сцену. Можно продолжить без неё.');
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
      try { sceneRef.current?.dispose(); } catch { /* noop */ }
      sceneRef.current = null;
    };
    // mount once per open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleOpen() {
    const s = sceneRef.current;
    if (!s) return;
    try { s.unlockAudio(); } catch { /* noop */ }
    setStarted(true);
    s.open();
    setStatus('');
  }
  function handleSkip() {
    const s = sceneRef.current;
    if (!s) { onDone(); return; }
    s.skip();
  }
  function handleClose() {
    if (doneRef.current) return;
    doneRef.current = true;
    const s = sceneRef.current;
    try { s?.close(); } catch { /* noop */ }
    onClose();
  }
  function handleMute() {
    const next = !muted;
    setMuted(next);
    try {
      const s = sceneRef.current;
      if (!next) s?.unlockAudio();
      s?.setMuted(next);
    } catch { /* noop */ }
  }

  const finalTier = tierFor(finalLevel ?? baseLevel, sourceKind);
  const baseTier = tierFor(baseLevel, sourceKind);
  // Не раскрываем повышение заранее в обычном режиме.
  const showFinal = mode === 'replay' || started;
  const titleTier = showFinal ? finalTier : baseTier;
  const title = titleTier === 'santa'
    ? 'Подарок Деда Мороза'
    : titleTier === 'legend'
      ? 'Сундук легенды'
      : titleTier === 'elite'
        ? 'Элитный сундук'
        : titleTier === 'master'
          ? 'Сундук мастера'
          : 'Профессиональный сундук';

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); handleClose(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(8,10,14,0.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width: 'min(1100px, 96vw)', maxHeight: '94vh', display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', color: '#f4f0e8' }}>
          <div>
            <div style={{ fontSize: 12, opacity: 0.72, letterSpacing: 0.4 }}>Триумфальное открытие</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{title}</div>
          </div>
          <button type="button" className="btn btn--sm btn--ghost" onClick={handleClose} aria-label="Закрыть сцену и сохранить право" title="Закрыть сцену и сохранить право">×</button>
        </div>

        <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', minHeight: 320, borderRadius: 18, overflow: 'hidden', background: '#11161d', border: '1px solid rgba(255,255,255,0.12)' }}>
          <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', color: '#f4f0e8' }}>
          <div style={{ minHeight: 20 }}>
            <div style={{ fontSize: 13, opacity: 0.85 }}>{status}</div>
            {!failed && mode === 'normal' && <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4 }}>Крестик — закрыть сцену и сохранить право. «Пропустить» — перейти к выбору награды.</div>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12, opacity: 0.8, display: 'flex', alignItems: 'center', gap: 6 }}>
              Громкость
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => { const v = Number(e.target.value); setVolume(v); sceneRef.current?.setVolume(v); }} />
            </label>
            <button type="button" className="btn btn--sm btn--ghost" onClick={handleMute}>{muted ? 'Включить звук' : 'Выключить звук'}</button>
            {!failed && <button type="button" className="btn btn--sm btn--ghost" onClick={handleSkip}>Пропустить</button>}
            {!failed && <button type="button" className="btn btn--sm btn--primary" onClick={handleOpen} disabled={!ready}>{mode === 'replay' ? 'Посмотреть ещё раз' : 'Открыть сундук'}</button>}
            {failed && <button type="button" className="btn btn--sm btn--primary" onClick={() => { doneRef.current = true; onDone(); }}>Продолжить</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
