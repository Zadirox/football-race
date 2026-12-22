'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export type EliteEnergyLevel = 'x1' | 'x1_5' | 'x2';

export type EliteEnergyEvent = {
  key: string;          // stable server-event dedupe key
  level: EliteEnergyLevel;
  label?: string;
  awardedAt?: string | null; // informational; not used for replay decision
};

type Props = {
  events: EliteEnergyEvent[];
  /** when true, show manual demo buttons (local stand/demo only) */
  demoControls?: boolean;
};

const SEEN_KEY = 'fr:b8:elite-energy:seen:v2';
const SEEN_INIT_KEY = 'fr:b8:elite-energy:init:v2';

function assetFor(level: EliteEnergyLevel) {
  // B8.2 ART-8 runtime assets. No unapproved SFX.
  switch (level) {
    case 'x2': return { webm: '/assets/art4/elite-energy/ee3-h.webm', mp4: '/assets/art4/elite-energy/ee3-h.mp4', still: '/assets/art4/elite-energy/ee3-still.webp' };
    case 'x1_5': return { webm: '/assets/art4/elite-energy/ee2-h.webm', mp4: '/assets/art4/elite-energy/ee2-h.mp4', still: '/assets/art4/elite-energy/ee2-still.webp' };
    default: return { webm: '/assets/art4/elite-energy/ee1-h.webm', mp4: '/assets/art4/elite-energy/ee1-h.mp4', still: '/assets/art4/elite-energy/ee1-still.webp' };
  }
}

function labelFor(level: EliteEnergyLevel) {
  return level === 'x2' ? '×2' : level === 'x1_5' ? '×1.5' : '×1';
}

function readSeen(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch { return new Set(); }
}
function writeSeen(seen: Set<string>) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-400))); } catch { /* ignore */ }
}
function isSeenInitialized(): boolean {
  if (typeof window === 'undefined') return true;
  try { return localStorage.getItem(SEEN_INIT_KEY) === '1'; } catch { return true; }
}
function markSeenInitialized() {
  try { localStorage.setItem(SEEN_INIT_KEY, '1'); } catch { /* ignore */ }
}

export function EliteEnergyOverlay({ events, demoControls = false }: Props) {
  const [queue, setQueue] = useState<EliteEnergyEvent[]>([]);
  const [active, setActive] = useState<EliteEnergyEvent | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'fallback'>('idle');
  const seenRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => { mounted.current = true; seenRef.current = readSeen(); return () => { mounted.current = false; if (timerRef.current) window.clearTimeout(timerRef.current); }; }, []);

  // Enqueue only genuinely new confirmed events.
  // Dedupe by stable server event id in localStorage (covers F5/reopen/new tab).
  // First initialized load: seed existing ids as seen silently (no historical replay).
  useEffect(() => {
    if (!events.length) return;
    const initialized = isSeenInitialized();
    const fresh: EliteEnergyEvent[] = [];
    let changed = false;
    for (const ev of events) {
      if (!ev.key || seenRef.current.has(ev.key)) continue;
      seenRef.current.add(ev.key);
      changed = true;
      if (initialized) fresh.push(ev); // only after baseline: treat as new
    }
    if (!initialized) {
      // Baseline seed: remember all currently known confirmed events, but do not replay them.
      if (changed) writeSeen(seenRef.current);
      markSeenInitialized();
      return;
    }
    if (fresh.length) {
      writeSeen(seenRef.current);
      setQueue((q) => {
        const existing = new Set(q.map((x) => x.key));
        const merged = [...q];
        for (const ev of fresh) if (!existing.has(ev.key)) merged.push(ev);
        return merged.slice(0, 8);
      });
    } else if (changed) {
      writeSeen(seenRef.current);
    }
  }, [events]);

  // Play next.
  useEffect(() => {
    if (active || queue.length === 0) return;
    const [next, ...rest] = queue;
    if (!next) return;
    setQueue(rest);
    setActive(next);
    setPhase('playing');
  }, [active, queue]);

  useEffect(() => {
    if (!active) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Reduced motion / lightweight fallback: static badge, short.
    const ms = reduced ? 1200 : 2600;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (!mounted.current) return;
      setActive(null);
      setPhase('idle');
    }, ms);
    return () => { if (timerRef.current) window.clearTimeout(timerRef.current); };
  }, [active]);

  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const assets = useMemo(() => (active ? assetFor(active.level) : null), [active]);

  function enqueueDemo(level: EliteEnergyLevel) {
    const ev = { key: `demo:${level}:${Date.now()}:${Math.random().toString(36).slice(2)}`, level, label: 'Демо (локальный стенд)' };
    setQueue((q) => [...q, ev].slice(0, 8));
  }

  return (
    <>
      {active && assets && (
        <div aria-live="polite" aria-label={`Эффект начисления ${labelFor(active.level)}`} style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 1200, display: 'grid', placeItems: 'center' }}>
          <div style={{ position: 'relative', width: 'min(520px, 78vw)', aspectRatio: '1 / 1', filter: 'drop-shadow(0 18px 50px rgba(0,0,0,.45))' }}>
            {!reduced ? (
              <video
                key={active.key}
                autoPlay
                muted
                playsInline
                preload="metadata"
                poster={assets.still}
                onError={() => setPhase('fallback')}
                onEnded={() => { setActive(null); setPhase('idle'); }}
                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
              >
                <source src={assets.webm} type="video/webm" />
                <source src={assets.mp4} type="video/mp4" />
              </video>
            ) : (
              <img src={assets.still} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
            )}
            <div style={{ position: 'absolute', left: '50%', bottom: '8%', transform: 'translateX(-50%)', padding: '8px 14px', borderRadius: 999, background: 'rgba(10,14,24,.72)', color: '#fff', fontWeight: 800, letterSpacing: '.02em', fontSize: 16, border: '1px solid rgba(255,255,255,.18)', backdropFilter: 'blur(6px)' }}>
              ELITE ENERGY {labelFor(active.level)} {active.label ? `· ${active.label}` : ''}
            </div>
          </div>
        </div>
      )}

      {demoControls && (
        <div style={{ position: 'fixed', right: 12, bottom: 12, zIndex: 1300, display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: 320, padding: 10, borderRadius: 12, background: 'rgba(10,14,24,.82)', color: '#fff', border: '1px solid rgba(255,255,255,.14)', boxShadow: '0 8px 24px rgba(0,0,0,.35)' }}>
          <div style={{ width: '100%', fontSize: 12, opacity: .85 }}>B8 демо ELITE ENERGY (локально)</div>
          <button type="button" onClick={() => enqueueDemo('x1')} style={btnStyle}>×1</button>
          <button type="button" onClick={() => enqueueDemo('x1_5')} style={btnStyle}>×1.5</button>
          <button type="button" onClick={() => enqueueDemo('x2')} style={btnStyle}>×2</button>
        </div>
      )}
    </>
  );
}

const btnStyle: React.CSSProperties = { padding: '8px 10px', borderRadius: 10, border: '1px solid rgba(255,255,255,.25)', background: 'rgba(255,255,255,.08)', color: '#fff', cursor: 'pointer', fontWeight: 700 };
