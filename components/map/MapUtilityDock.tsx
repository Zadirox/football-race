'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import styles from './map-utility-dock.module.css';

export function MapUtilityDock({ children }: { children: ReactNode }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    return () => document.removeEventListener('pointerdown', dismiss, true);
  }, [open]);
  return <div ref={root} className={styles.wrap} onKeyDown={event => {
    if (event.key === 'Escape' && open && !event.defaultPrevented) {
      event.stopPropagation(); setOpen(false); trigger.current?.focus();
    }
  }}>
    <button ref={trigger} className="icon-btn" type="button" aria-label="Снаряжение" title="Снаряжение"
      aria-controls={id} aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.5 8h15l1.5 3v8H3v-8l1.5-3ZM8 8V5h8v3M3 12h18m-11 0v3h4v-3" />
      </svg>
    </button>
    <div id={id} className={styles.dock} role="group" aria-label="Персонализация и тактика" hidden={!open}>{children}</div>
  </div>;
}

export function MapDockIcon({ kind }: { kind: 'wardrobe' | 'tactics' }) {
  return <svg className={styles.icon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'wardrobe'
      ? <path d="M5 4h14v16H5zM12 4v16M9.3 11v2m5.4-2v2M5 20v1m14-1v1"/>
      : <><path d="M5 7h14l2 3v9H3v-9l2-3Zm4 0V4h6v3m-12 5h18"/><path d="M10 11h4v3h-4z"/></>}
  </svg>;
}

export function MapUnavailableAction({ kind, label, reason }: { kind: 'wardrobe' | 'tactics'; label: string; reason: string }) {
  const hint = useId();
  const [explaining, setExplaining] = useState(false);
  return <span className={styles.disabledWrap}>
    <button type="button" className={styles.action} aria-disabled="true" aria-describedby={hint} title={reason}
      onClick={() => setExplaining(value => !value)} onBlur={() => setExplaining(false)}
      onKeyDown={event => {
        if (event.key === 'Escape' && explaining) { event.stopPropagation(); setExplaining(false); }
      }}>
      <MapDockIcon kind={kind}/><span>{label}</span>
    </button>
    <span id={hint} className={explaining ? styles.hint : styles.invisibleHint} role={explaining ? 'status' : undefined}>{reason}</span>
  </span>;
}
