'use client';

import { useEffect, useState } from 'react';

export type TacticalFxEvent =
  | { type: 'shield_spent'; profileId: string }
  | { type: 'effect_cleansed'; profileId: string; effectCode?: string }
  | { type: 'trip_penalty'; targetProfileId: string };

type FxItem = { id: number; kind: TacticalFxEvent['type']; profileId: string; label?: string; born: number; x: number; y: number };

declare global {
  interface WindowEventMap {
    'footballrace:tactical-fx': CustomEvent<TacticalFxEvent>;
  }
}

export function dispatchTacticalFx(detail: TacticalFxEvent) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<TacticalFxEvent>('footballrace:tactical-fx', { detail }));
}

function anchorForProfile(profileId: string): { x: number; y: number } | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(`[data-map-token="${CSS.escape(profileId)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function TacticalFxLayer({ reducedMotion }: { reducedMotion?: boolean }) {
  const [items, setItems] = useState<FxItem[]>([]);

  useEffect(() => {
    let seq = 0;
    const timers = new Set<number>();
    const onFx = (e: WindowEventMap['footballrace:tactical-fx']) => {
      const d = e.detail;
      if (!d || typeof d !== 'object') return;
      const kind = d.type;
      const profileId = kind === 'trip_penalty' ? d.targetProfileId : d.profileId;
      if (!profileId) return;
      const anchor = anchorForProfile(profileId) ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const id = ++seq;
      const item: FxItem = { id, kind, profileId, label: kind === 'trip_penalty' ? '-1' : undefined, born: Date.now(), x: anchor.x, y: anchor.y };
      setItems((prev) => [...prev.filter((x) => Date.now() - x.born < 2500), item]);
      const t = window.setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== id));
        timers.delete(t);
      }, reducedMotion ? 250 : 1400);
      timers.add(t);
    };
    window.addEventListener('footballrace:tactical-fx', onFx as EventListener);
    return () => {
      window.removeEventListener('footballrace:tactical-fx', onFx as EventListener);
      for (const t of timers) window.clearTimeout(t);
    };
  }, [reducedMotion]);

  if (items.length === 0) return null;

  return (
    <div className="tactical-fx-layer" aria-hidden="true">
      {items.map((item) => (
        <div key={item.id} className={`tactical-fx tactical-fx--${item.kind}${reducedMotion ? ' tactical-fx--reduced' : ''}`} style={{ left: item.x, top: item.y }}>
          {item.kind === 'shield_spent' && <span className="tactical-fx__shield">🛡️</span>}
          {item.kind === 'effect_cleansed' && <span className="tactical-fx__cleanse" />}
          {item.kind === 'trip_penalty' && <span className="tactical-fx__minus1">-1</span>}
        </div>
      ))}
    </div>
  );
}
